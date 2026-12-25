// The same catalogue powers log matching, incident explanations and the runbook.
export const rules = [
  [
    'Flink',
    '任务反压持续升高',
    '严重',
    /back[ _-]?pressur|outPoolUsage\s*[=:]\s*1\b/i,
    '下游算子处理速度可能低于上游输入速度。热点分区、外部写入变慢或频繁 GC 都可能引起反压。',
    '在 Flink UI 沿数据流向下找第一个忙碌但不反压的算子。|对比各子任务的 recordsIn、busyTime 和 Sink 写入延迟，定位慢分区。|先在小流量下验证批量写入或调整并行度，观察积压是否收敛。',
  ],
  [
    'Kafka',
    '消费组消息积压',
    '严重',
    /consumer[ _-]?lag|records-lag-max|offset lag|lag is growing/i,
    '消费速率可能持续低于生产速率，也可能是个别分区负载集中。',
    '用 consumer-groups 的 describe 结果比较各分区的 Lag 和已提交位点。|核对 Rebalance 频次、慢请求和分区分配，确认是否卡在下游。|在分区数允许时逐步增加消费者，检查 Lag 斜率是否转负。',
  ],
  [
    'Spark',
    'Executor 堆内存不足',
    '警告',
    /Java heap space|GC overhead limit|executor.*outofmemory/i,
    '单个分区过大、广播表过大或缓存占用过多可能导致堆耗尽。',
    '查看 Spark UI 的失败 Stage 和 Executor 日志，核实异常进程。|对比最大与中位任务的 Shuffle Read、Spill 和 GC 时间。|对倾斜数据拆分热点键，减少缓存并用相同输入回归。',
  ],
  [
    'HDFS',
    'DataNode 磁盘使用率过高',
    '警告',
    /dfs used%|disk space low|no space left on device/i,
    '存储容量接近上限，或节点间副本分布不均衡。',
    '核对报错路径所属挂载点的容量与 inode 余量。|对照 dfsadmin -report 和节点磁盘用量，排除单盘异常。|确认数据保留策略和副本健康，再评估扩容或均衡。',
  ],
  [
    'Flink',
    'Checkpoint 超时',
    '警告',
    /checkpoint.*(expired|timed? ?out|timeout|declined)/i,
    '屏障对齐等待或状态持久化耗时过长。',
    '在 Checkpoints 页面比较 Alignment 和 Async Duration。|排查上游反压、状态增幅和对象存储写入延迟。|处理瓶颈后观察至少三个检查点的成功率和时长。',
  ],
  [
    'Kafka',
    '消费组频繁重平衡',
    '警告',
    /rebalance|poll interval.*exceeded/i,
    '消费者心跳或轮询可能超时，单次重平衡也可能来自正常发布。',
    '核对实例上下线时间和分区迁移次数。|对比处理一批消息耗时与 max.poll.interval.ms。|适当减小批次，跟踪重平衡和提交失败次数。',
  ],
  [
    'Spark',
    'Shuffle 数据拉取失败',
    '严重',
    /FetchFailed|Missing an output location|MetadataFetchFailed/i,
    '上游 Executor 丢失、网络超时或本地磁盘异常可能导致 Shuffle 块不可用。',
    '从 Stage 失败时间回溯 Executor 移除事件。|检查对应节点磁盘和网络，核对服务端错误。|在验证资源稳定后重试受影响的任务并检查数据完整性。',
  ],
  [
    'HDFS',
    '数据块副本不足',
    '严重',
    /under.replicated|missing blocks|could only be replicated/i,
    '部分 DataNode 不可用或可用容量不足。',
    '检查 NameNode 的 Live 和 Dead 节点列表。|使用只读 fsck 查看受影响目录的块分布。|恢复失联节点或补充容量，跟踪缺失块和副本不足数量。',
  ],
  [
    'JVM',
    '垃圾回收停顿',
    '警告',
    /full gc|pause full|long gc pause/i,
    '长时间垃圾回收可能影响心跳和吞吐量。',
    '比较停顿频次、时长和 GC 后的老年代用量。|对齐分配速率、缓存和大对象创建时间。|在测试环境降低分配压力并跟踪 P99 停顿。',
  ],
  [
    'Node',
    'CPU 使用率过高',
    '警告',
    /high cpu|cpu usage.*high/i,
    '活跃线程或后台负载挤占了计算资源。',
    '对照节点 CPU 时间和系统负载。|按进程和线程定位消耗，区分计算和等待。|调整并发并比较相同流量下的处理延迟。',
  ],
  [
    'Node',
    '可用内存不足',
    '严重',
    /oom.kill|killed process|cannot allocate memory/i,
    '堆外内存、其他进程或容器限额都可能压缩可用内存。',
    '检查 MemAvailable、交换区和容器限制。|对比进程 RSS 与 JVM 堆，核对 OOM 日志。|重新分配内存并观察剩余容量与重启次数。',
  ],
  [
    'Node',
    '监控目标不可用',
    '严重',
    /connection refused|no route to host|target down/i,
    '采集端无法确认目标服务状态，可能是网络、进程或采集配置问题。',
    '在 Prometheus Targets 核实最近一次采集错误。|核对目标地址、Exporter 监听状态和网络连通性。|恢复采集后核实 up 指标并检查数据缺口。',
  ],
].map(([component, title, level, pattern, cause, steps], id) => ({
  id,
  component,
  title,
  level,
  pattern,
  cause,
  steps: steps.split('|'),
}))

export function matchLogs(text) {
  const lines = text.split(/\r?\n/)
  return rules.flatMap((r) => {
    let hits = 0,
      first
    lines.forEach((line, i) => {
      if (r.pattern.test(line.slice(0, 4096))) {
        hits++
        first ??= i
      }
    })
    return hits ? [{ id: r.id, hits, line: first + 1, snippet: lines[first].slice(0, 240) }] : []
  })
}
