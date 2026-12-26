import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom', configFile: false, logLevel: 'error'
})
try {
  const { dataset: d, TIMELINE_START: start, TIMELINE_END: end } =
    await server.ssrLoadModule('/src/data/index.ts')
  const { computeWorldState, addDays } = await server.ssrLoadModule('/src/engine/timelineEngine.ts')
  const changes = new Map(d.regions.map(r => [r.id, []]))
  const conflicts = new Map(), seen = new Map(), flashes = new Set()
  let days = 0
  for (let date = start; date <= end; date = addDays(date, 1)) {
    days++
    const w = computeWorldState(date, d, start)
    for (const e of w.activeEvents) seen.set(e.id, (seen.get(e.id) ?? 0) + 1)
    for (const b of w.activeStageBattles) flashes.add(b.stageId)
    for (const [id, r] of Object.entries(w.regions)) {
      const history = changes.get(id)
      const state = r.pointOwner + '/' + r.surfaceOwner
      if (history.at(-1)?.state !== state) history.push({ date, state })
    }
    for (const g of d.garrisons) {
      if (date < g.from || date > g.to) continue
      const owner = w.regions[g.regionId].pointOwner
      if (owner === g.factionId) continue
      const last = conflicts.get(g.id) ?? []
      const prev = last.at(-1)
      if (prev?.owner === owner && addDays(prev.end, 1) === date) prev.end = date
      else last.push({ date, end: date, owner, g })
      conflicts.set(g.id, last)
    }
  }
  const name = id => d.regions.find(r => r.id === id)?.name ?? id
  const out = ['# 逐日回放核查表', '',
    '在项目根目录运行 node scripts/audit-playback.mjs 可重新输出本表。按引擎逐日求值，日期含首尾。', '',
    [start, '至', end, '共', days, '天，出现过的事件', seen.size, '条，阶段标记', flashes.size, '个。'].join(' '),
    'cpc 为中共，kmt 为国民党，local 为地方势力，neutral 为中立或过渡。各栏反映项目数据，不代表史实已核准。']
  function table(title, headers) {
    out.push('', '## ' + title, '', headers.join(' | '), headers.map(() => '---').join(' | '))
  }
  const row = (...cells) => out.push(cells.join(' | '))
  table('驻军阵营与城点不一致的时段（交接和过渡期需人工判读）', ['地点','开始','结束','城点','驻军','记录'])
  for (const { date, end, owner, g } of [...conflicts.values()].flat())
    row(name(g.regionId), date, end, owner, g.factionId, g.unitName)
  table('上下级有效期未完整覆盖', ['单位','有效期','上级','有效期'])
  for (const f of d.formations) {
    const p = d.formations.find(x => x.id === f.parentFormationId)
    if (p && (p.validFrom > f.validFrom || p.validUntil < f.validUntil))
      row(f.name, f.validFrom+' 至 '+f.validUntil, p.name, p.validFrom+' 至 '+p.validUntil)
  }
  table('事件明细（来源数按条目计，未去重）', ['事件','起止','活跃天数','阶段标记出现数/配置数','来源数','涉及地点'])
  for (const e of d.events) {
    const markers = (e.childStages ?? []).filter(s => s.battleMarker)
    row(e.title, e.date + ' 至 ' + (e.endDate ?? e.date), seen.get(e.id) ?? 0,
      markers.filter(s => flashes.has(s.id)).length+'/'+markers.length,
      e.sources?.length ?? 0, e.regionIds.map(name).join('、') || '—')
  }
  table('实际控制变化（初始状态及后续变化）', ['地点','日期 城点/周边'])
  for (const [id, history] of changes)
    row(name(id), history.map(h => h.date+' '+h.state).join(' → '))
  console.log(out.join('\n'))
} finally {
  await server.close()
}
