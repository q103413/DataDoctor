import {
  $,
  esc,
  ico,
  btn,
  pill,
  tile,
  num,
  clock,
  stamp,
  row,
  tools,
  between,
  panel,
  grid,
  table,
  select,
  tabs,
  bar,
  hint,
  stack,
  metrics,
  plot,
  draw,
  feature,
  api,
  download,
  toast,
  icons,
  close,
  modal,
  page,
  go,
  screen,
  guard,
  init,
} from './ui.js'
import { rules, matchLogs } from './rules.js'
const blue = '#3766ed',
  purple = '#8a61ed',
  green = '#0caa81',
  orange = '#ef9227',
  red = '#e14c62'
const nav = [
  ['overview', '集群概览', 'layout-dashboard', '运行监控'],
  ['nodes', '节点监控', 'server'],
  ['alerts', '告警中心', 'bell-ring'],
  ['diagnose', 'AI 诊断', 'sparkles', '智能分析'],
  ['logs', '日志分析', 'file-search'],
  ['history', '诊断历史', 'history'],
  ['book', '故障知识库', 'book-open'],
  ['settings', '数据接入', 'settings-2', '系统配置'],
]
let config = {},
  live = false,
  hours = 1,
  filter = '全部',
  keyword = '',
  data,
  alerts = [],
  active = [],
  last = [],
  draft = '',
  modelResult = '',
  component = '全部'
let reports = JSON.parse(localStorage.reports || '[]'),
  done = JSON.parse(localStorage.done || '{}')
const wave = (offset, base, amp) =>
  Array.from({ length: 61 }, (_, i) =>
    Math.round(
      base +
        amp *
          (0.56 * Math.sin(i * 0.32 + offset) +
            0.32 * Math.cos(i * 0.84 + offset) +
            0.26 * Math.sin(i * 2.89 + offset)) +
        (i > 33 && i < 40 ? amp * 0.71 : 0),
    ),
  )
function demo() {
  const nodes = ['node01', 'node02', 'node03'].map((instance, i) => ({
    instance,
    cpu: wave(i + hours, 35 + i * 8, 16),
    mem: wave(i + 4 + hours, 60 + i * 4, 11),
    online: true,
  }))
  const list = [
    'order_realtime_dwd · 反压占比 86%，持续 12 分钟',
    'payment-group · Lag 增至 128,640 条',
    'user_profile_etl · Java heap space',
    'DataNode · /data 已使用 89%',
  ].map((detail, id) => ({ detail, id, instance: nodes[[1, 2, 0, 2][id]].instance }))
  return { nodes, list, end: Math.floor(Date.now() / 1000) }
}
const avg = (k) =>
  Array.from({ length: 61 }, (_, i) => {
    const a = data.nodes.map((x) => x[k][i]).filter(Number.isFinite)
    return a.length ? +(a.reduce((s, v) => s + v, 0) / a.length).toFixed(1) : null
  })
const severity = (x) => pill(x, x === '严重' ? red : orange)
const unknown = {
  title: '未分类告警',
  component: 'Prometheus',
  cause: '该告警未匹配内置规则。',
  steps: ['对照 Prometheus 中的告警表达式与触发标签。', '核对原始指标、触发时间和最近变更。'],
}
const asText = (a) =>
  a
    .map((r) =>
      [r.component + ' · ' + r.title, r.detail, r.cause, ...r.steps.map((s, i) => i + 1 + '. ' + s)].join(
        '\n',
      ),
    )
    .join('\n\n')
const report = (title, text) => {
  reports = [{ title, text, time: Date.now() }, ...reports].slice(0, 30)
  localStorage.reports = JSON.stringify(reports)
}
const details = (r) =>
  stack(
    hint(esc(r.detail || r.component)),
    '<h3>可能原因</h3><p>' + esc(r.cause) + '</p>',
    '<h3>验证步骤</h3>',
    ...r.steps.map((s, i) => row(tile(['search', 'chart-no-axes-combined', 'circle-check'][i]), esc(s))),
  )
const alertTable = (list, short = false) =>
  table(
    ['告警名称', '级别', '组件', '实例', '观测值', '操作'],
    list.map((r) => [
      esc(r.title),
      severity(r.level),
      row(
        tile(
          ['workflow', 'network', 'zap', 'database'][r.id] || 'box',
          [purple, blue, orange, green][r.id] || blue,
        ),
        esc(r.component),
      ),
      esc(r.instance),
      esc(r.detail),
      btn('detail:' + r.i, '查看诊断', 'scan-search', 'link'),
    ]),
    '没有符合条件的告警',
  )
const refresh = async () => {
  const result = live ? await api('metrics', { hours }) : demo()
  data = result
  alerts = data.list.map((r, i) => {
    const item = { ...(rules[r.id] || unknown), ...r, i }
    item.title ||= rules[r.id]?.title
    item.level ||= rules[r.id]?.level
    item.key = [live, r.instance, item.title, r.detail].join('|')
    return item
  })
  active = alerts.filter((r) => !done[r.key])
}
const help = [
  '默认使用内置的 3 节点演示数据。数据接入页可切换到 Prometheus。',
  '一键巡检和日志分析默认在本机使用规则库。模型诊断须在 .env 配置后手动发送。',
  '确认仅在此浏览器标记当前告警。不会修改集群或 Alertmanager。诊断历史最多保留 30 份，请勿输入密钥。',
]
function render() {
  const cpu = avg('cpu'),
    mem = avg('mem'),
    nodes = data.nodes,
    critical = active.filter((r) => r.level === '严重').length
  const score = Math.max(0, 100 - critical * 10 - (active.length - critical) * 4)
  const at = clock(data.end * 1000),
    r = active[0]
  const inspect = btn('inspect', '一键巡检', 'scan-line', 'primary')
  const refreshBtn = btn('refresh', '刷新', 'refresh-cw')
  const list = active.filter((r) => filter === '全部' || r.level === filter)
  const mode = live ? 'Prometheus 采集' : '演示数据'
  switch (page()) {
    case 0:
      screen(
        '最近更新 ' + at + ' · ' + mode,
        refreshBtn + inspect,
        metrics([
          [
            'heart-pulse',
            '集群健康度',
            nodes.length ? score : '—',
            '/ 100',
            '按未确认告警评分',
            green,
            live ? [] : [82, 85, 80, 85, 89, 83, 84, 78, 74, 76, 72],
          ],
          [
            'server',
            '在线节点',
            nodes.filter((x) => x.online).length,
            '/ ' + nodes.length,
            '监控目标',
            blue,
            live ? [] : [1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3],
          ],
          [
            'triangle-alert',
            '活跃告警',
            active.length,
            '项',
            '严重 ' + critical + ' · 警告 ' + (active.length - critical),
            orange,
            live ? [] : [1, 2, 2, 3, 1, 2, 2, 1, 4, 2, 4],
          ],
          ['cpu', '平均 CPU', cpu.at(-1) ?? '—', '%', '当前节点均值', purple, cpu.slice(-20)],
        ]) +
          grid(
            'split',
            panel(
              '资源使用趋势',
              plot,
              tabs(
                'hours',
                [
                  [1, '1 小时'],
                  [6, '6 小时'],
                  [24, '24 小时'],
                ],
                hours,
              ),
            ),
            feature(
              'sparkles',
              '智能诊断',
              r ? esc(r.component) + ' 异常待排查' : '暂无活跃告警',
              '<p>' +
                esc(r ? r.title : '可以导入日志继续排查') +
                '</p>' +
                hint(esc(r ? r.cause : '使用内置规则分析错误堆栈，定位问题行。')),
              btn(
                r ? 'detail:' + r.i : 'go:logs',
                r ? '查看诊断建议' : '分析日志',
                'arrow-up-right',
                'primary',
              ) + btn('go:diagnose', '诊断工作台', '', 'link'),
            ),
          ) +
          panel(
            '活跃告警 ' + pill(active.length + ' 项', orange),
            alertTable(active.slice(0, 5)),
            btn('go:alerts', '查看全部', 'arrow-right', 'link'),
          ),
      )
      draw(
        cpu.map((_, i) => clock((data.end - (60 - i) * 60 * hours) * 1000).slice(0, 5)),
        [
          ['CPU 使用率', cpu, blue],
          ['内存使用率', mem, '#12b79c'],
        ],
        '%',
        100,
      )
      break
    case 1:
      screen(
        '按实例查看最新采样值 · ' + at,
        refreshBtn,
        grid(
          'three',
          ...nodes.map((n) =>
            panel(
              esc(n.instance),
              stack(
                ...['cpu', 'mem'].map(
                  (k) =>
                    between(k === 'cpu' ? 'CPU 使用率' : '内存使用率', (n[k].at(-1) ?? '—') + '%') +
                    bar(n[k].at(-1), k === 'cpu' ? blue : green),
                ),
              ),
              pill(n.online ? '在线' : '离线', n.online ? green : red),
            ),
          ),
        ) + panel('各节点 CPU', nodes.length ? plot : hint('未找到节点，请检查 node_exporter 和 up 指标。')),
      )
      if (nodes.length)
        draw(
          cpu.map((_, i) => clock((data.end - (60 - i) * 60 * hours) * 1000).slice(0, 5)),
          nodes.map((n, i) => [n.instance, n.cpu, [blue, purple, green, orange][i % 4]]),
          '%',
          100,
        )
      break
    case 2:
      screen(
        '已确认 ' + (alerts.length - active.length) + ' 项 · 仅保存在本机',
        refreshBtn + btn('reset', '重置确认', 'rotate-ccw'),
        panel(
          '告警列表',
          alertTable(list),
          tabs(
            'filter',
            ['全部', '严重', '警告'].map((x) => [x, x]),
            filter,
          ),
        ),
      )
      break
    case 3:
      screen(
        '将采样证据与内置排障手册结合分析',
        inspect,
        grid(
          'split',
          panel(
            '诊断上下文',
            stack(
              '<textarea id="prompt" placeholder="粘贴已脱敏的异常描述或日志">' +
                esc(draft || active.map((r) => r.component + ' ' + r.detail).join('\n')) +
                '</textarea>',
              hint(
                config.model
                  ? '发送前检查内容，所填文本将交给 ' + esc(config.model)
                  : '当前使用本地规则。配置模型后可进行 AI 诊断。',
              ),
              tools(
                btn('local', '本地分析', 'scan-search'),
                config.model
                  ? btn('ask', '发送给模型', 'sparkles', 'primary')
                  : btn('go:settings', '配置模型', 'settings'),
              ),
            ),
          ),
          panel(
            '排查报告',
            modelResult
              ? '<pre>' + esc(modelResult) + '</pre>'
              : stack(hint('等待分析。也可以点击一键巡检生成当前告警的本地报告。')),
          ),
        ),
      )
      break
    case 4:
      screen(
        '在浏览器本地匹配日志，单行分析前 4096 个字符',
        btn('example', '填入示例', 'file-text'),
        panel(
          '输入日志',
          stack(
            '<textarea id="logs" placeholder="粘贴日志或从下方选择文本文件">' + esc(draft) + '</textarea>',
            '<input type="file" id="file" accept=".txt,.log,.out">',
            tools(btn('logs', '开始分析', 'search', 'primary'), btn('clear', '清空')),
          ),
        ) + '<div class="block" id="hits"></div>',
      )
      $('#file').onchange = guard(async (e) => {
        const f = e.target.files[0]
        if (f) {
          if (f.size > 1000000) throw Error('文件上限 1 MB')
          $('#logs').value = await f.text()
        }
      })
      break
    case 5:
      screen(
        '保留最近 30 份本地记录',
        btn('erase', '清空记录', 'trash-2'),
        panel(
          '报告归档',
          table(
            ['报告', '时间', '操作'],
            reports.map((v, i) => [
              esc(v.title),
              stamp(v.time),
              tools(btn('view:' + i, '查看', '', 'link'), btn('export:' + i, '导出', 'download', 'link')),
            ]),
          ),
        ),
      )
      break
    case 6:
      screen(
        '共 ' + rules.length + ' 条内置排障手册',
        select(
          'component',
          [...new Set(['全部', ...rules.map((r) => r.component)])].map((x) => [x, x]),
          component,
        ),
        grid(
          'three',
          ...rules
            .filter((r) => component === '全部' || component === r.component)
            .map((r) =>
              panel(
                r.component,
                stack(
                  '<h3>' + r.title + '</h3><p>' + r.cause + '</p>',
                  btn('rule:' + r.id, '排查步骤', 'arrow-right', 'link'),
                ),
                severity(r.level),
              ),
            ),
        ),
      )
      $('#component').onchange = (e) => {
        component = e.target.value
        render()
      }
      break
    case 7:
      screen(
        '仅通过本地 .env 文件配置连接和密钥',
        '',
        grid(
          '',
          panel(
            'Prometheus',
            stack(
              hint(
                '采集 node_exporter 的 CPU、内存、up 和触发中的 ALERTS。实时模式按需查询，不会回退到演示。',
              ),
              '<pre>PROMETHEUS_URL=http://localhost:9090</pre>',
              btn(
                'mode',
                live ? '切回演示' : config.prom ? '连接实时数据' : '重新检测配置',
                'plug',
                'primary',
              ),
            ),
            pill(live ? '已连接' : '演示', blue),
          ),
          panel(
            'AI 模型',
            stack(
              hint('支持兼容 Chat Completions 的接口。配置后重启服务。只发送手动提交的文本。'),
              '<pre>AI_URL=http://localhost:11434/v1/chat/completions\nAI_MODEL=你的模型名称\nAI_KEY=</pre>',
              pill(config.model || '未配置 · 使用规则库', purple),
            ),
          ),
        ),
      )
      break
  }
}
async function action(cmd, arg) {
  if (cmd === 'mode') {
    config = await api('config')
    if (!config.prom) return toast('请先配置 PROMETHEUS_URL 并重启服务')
    live = !live
    try {
      await refresh()
    } catch (e) {
      live = !live
      throw e
    }
    go('overview')
  }
  if (cmd === 'filter') filter = arg
  if (cmd === 'refresh' || cmd === 'hours') {
    const before = hours
    if (arg) hours = +arg
    try {
      await refresh()
    } catch (e) {
      hours = before
      throw e
    }
  }
  if (cmd === 'detail') {
    const r = alerts[arg]
    return modal(
      r.title,
      details(r) +
        stack(
          tools(
            btn('ack:' + arg, '确认告警', 'check'),
            btn('analyze:' + arg, '深入分析', 'sparkles', 'primary'),
          ),
        ),
    )
  }
  if (cmd === 'analyze') {
    draft = asText([alerts[arg]])
    modelResult = ''
    return go('diagnose')
  }
  if (cmd === 'ack' || cmd === 'reset') {
    if (arg) done[alerts[arg].key] = true
    else done = {}
    localStorage.done = JSON.stringify(done)
    active = alerts.filter((r) => !done[r.key])
    close()
  }
  if (cmd === 'rule') return modal(rules[arg].title, details(rules[arg]))
  if (cmd === 'inspect') {
    await refresh()
    modelResult =
      (live ? 'Prometheus' : '演示') +
      ' · ' +
      stamp(Date.now()) +
      '\n节点 ' +
      data.nodes.length +
      ' · 活跃告警 ' +
      active.length +
      '\n\n' +
      (asText(active) || '没有未确认告警。')
    report('本地巡检', modelResult)
    render()
    return modal(
      '巡检报告',
      stack('<pre>' + esc(modelResult) + '</pre>', btn('export:0', '导出报告', 'download', 'primary')),
    )
  }
  if (cmd === 'example') {
    draft = 'WARN Flink Sink backpressure 85%\nERROR Checkpoint 923 expired\nKafka consumer lag is growing'
    last = []
  }
  if (cmd === 'clear') {
    draft = ''
    last = []
    modelResult = ''
  }
  if (['logs', 'local', 'ask'].includes(cmd)) {
    draft = $(cmd === 'logs' ? '#logs' : '#prompt').value.trim()
    if (!draft) return toast('请输入诊断内容')
    if (cmd === 'local' && draft === active.map((r) => r.component + ' ' + r.detail).join('\n')) {
      modelResult = asText(active)
    } else if (cmd === 'ask') {
      if (draft.length > 8000) return toast('模型输入上限 8000 字符')
      if (!confirm('确认向已配置模型发送上述内容？请先移除敏感信息。')) return
      toast('模型分析中…')
      modelResult = (await api('ask', { prompt: draft })).answer
    } else {
      last = matchLogs(draft).map((x) => ({
        ...rules[x.id],
        detail: '第 ' + x.line + ' 行 · ' + x.hits + ' 次 · ' + x.snippet,
      }))
      modelResult = asText(last) || '未匹配内置规则，请补充上下文或检查原始日志。'
    }
    report(cmd === 'ask' ? 'AI 诊断' : '本地分析', modelResult)
    if (cmd === 'logs') {
      $('#hits').innerHTML = panel(
        '命中 ' + last.length + ' 条规则',
        last.length
          ? last
              .map((x) =>
                stack(
                  '<h3>' + x.title + '</h3>',
                  hint(esc(x.detail)),
                  btn('rule:' + x.id, '查看步骤', '', 'link'),
                ),
              )
              .join('')
          : hint(modelResult),
      )
      return icons()
    }
  }
  if (cmd === 'view') return modal(reports[arg].title, '<pre>' + esc(reports[arg].text) + '</pre>')
  if (cmd === 'export') return download('diagnosis-' + reports[arg].time + '.txt', reports[arg].text)
  if (cmd === 'erase' && confirm('清空此浏览器中的诊断记录？')) {
    reports = []
    localStorage.removeItem('reports')
  }
  render()
}
init({
  name: 'DataDoctor',
  repo: 'DataDoctor',
  nav,
  color: blue,
  status: () => pill(live ? 'Prometheus' : '演示模式', live ? green : blue),
  help,
  action,
  render: async () => {
    if (!data) {
      config = await api('config')
      await refresh()
    }
    render()
  },
})
