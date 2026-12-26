import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom', configFile: false, logLevel: 'error'
})
try {
  const load = path => server.ssrLoadModule('/src/' + path + '.ts')
  const { dataset, TIMELINE_START: start, TIMELINE_END: end } = await load('data/index')
  const { computeWorldState, addDays } = await load('engine/timelineEngine')
  const { buildCityChronicle } = await load('engine/cityChronicle')
  const { buildPlaybackIndex, stagePacing } = await load('engine/playback')
  const {lookup, initialDestination, shareURL} = await load('engine/navigation')
  assert.equal(lookup('1948年2月29日',start)[0].date,'1948-02-29')
  assert.equal(lookup('1949-02-29',start).length,0)
  assert.equal(lookup('粟裕',start)[0].kind,'person')
  assert.equal(lookup('北京',start)[0].id,'beiping')
  assert.equal(lookup('刘邓大军',start)[0].date,'1947-07-29')
  const campaign = initialDestination('?event=huaihai&date=1948-11-16',start)
  assert.equal(campaign.id,'evt_1948_huaihai_stub')
  assert.equal(campaign.date,'1948-11-16')
  assert.equal(initialDestination('?date=invalid&unit=bad',end).date,end)
  for (const q of ['粟裕','徐州','淮海战役','刘邓大军','1949-10-01']) {
    const {kind,id,date} = lookup(q,start)[0]
    const url = new URL(shareURL('https://example.org/history-snapshots/?other=1',{kind,id,date}))
    assert.equal(url.pathname,'/history-snapshots/')
    assert.deepEqual(initialDestination(url.search,end),{kind,id,date})
  }
  const {records, linkedRecords, lineage, displayDate} = await load('engine/unitHistory')
  const army = records.get('hn_40_main')
  assert.equal(army.people.find(p=>p.person.id==='han_xianchu').listed,true)
  assert.equal(army.people.find(p=>p.person.id==='deng_hua').listed,false)
  assert.equal(displayDate(army.unit,start),army.unit.activeFrom)
  assert.equal(displayDate(army.unit,end),army.unit.activeUntil)
  const zhongye = records.get('hu_huaihai_zhongye')
  assert.ok(linkedRecords('liu_bocheng').includes(zhongye))
  assert.ok(zhongye.campaigns.find(c=>c.event.id==='evt_1948_huaihai_stub').stages.length>=2)
  assert.ok(lineage(zhongye.unit).some(link=>link.unit.id==='dj_2ye' && link.label==='后续记录'))
  assert.ok(lineage(records.get('cpc_1ye_1949').unit).some(l=>l.unit.id==='nw_19bg_clamp' && l.label==='同期关联'))
  for (const {unit,campaigns} of records.values()) {
    assert.equal(new Set(campaigns.map(c=>c.event.id)).size,campaigns.length)
    for (const link of lineage(unit)) assert.ok(lineage(link.unit).some(r=>r.unit.id===unit.id))
  }
  const counts = [...records.values()]
  console.log('部队关联覆盖（共 ' + counts.length + ' 支）：人物 ' + counts.filter(r=>r.people.length).length +
    '，战役 ' + counts.filter(r=>r.campaigns.length).length + '，沿革 ' + counts.filter(r=>lineage(r.unit).length).length)
  const { anchoredPan, labelSpace } = await load('engine/mapLayout')
  const anchor = {x:120,y:-50}
  const pan = {x:-20,y:30}
  assert.deepEqual(anchoredPan(anchoredPan(pan,anchor,2),anchor,0.5),pan)
  assert.deepEqual(anchoredPan(pan,anchor,2),{x:-160,y:110})
  for (const scale of [0.25,1,1.4]) {
    const layout = labelSpace(scale)
    layout.reserve(anchor,10,10)
    assert.deepEqual(layout.place(anchor,15,6,[[0,0],[0,20]]),[0,20])
    assert.equal(layout.place(anchor,15,6,[[0,20]]),undefined)
  }
  const { computeVoronoiCells, contactPath } = await load('engine/voronoi')
  const sites = [{ id:'a', x:20, y:50 }, { id:'b', x:80, y:50 }]
  const owners = { a:{surfaceOwner:'cpc'}, b:{surfaceOwner:'kmt'} }
  const cells = computeVoronoiCells(sites,100,100)
  assert.match(contactPath(cells,owners), /^M50,/)
  assert.equal(contactPath(cells,{ ...owners, b:owners.a }), '')
  assert.equal(contactPath(computeVoronoiCells(sites.map(s => ({...s,maxRadius:15})),100,100),owners), '')
  const state = date => computeWorldState(date, dataset, start)
  const index = buildPlaybackIndex(dataset.events, dataset.units)
  const flips = [
    ['changchun','1946-05-23','cpc','kmt'],
    ['yanan','1947-03-19','cpc','kmt'],
    ['yanan','1948-04-22','kmt','cpc'],
    ['kaifeng','1948-06-22','kmt','cpc'],
    ['kaifeng','1948-06-26','cpc','kmt'],
    ['kaifeng','1948-10-24','kmt','cpc'],
    ['xuzhou','1948-12-01','kmt','cpc'],
    ['bengbu','1949-01-20','kmt','cpc'],
    ['xichang','1950-03-27','kmt','cpc'],
    ['changdu','1950-10-19','local','cpc'],
    ['lasa','1951-10-26','local','cpc'],
  ]
  for (const [id,date,before,after] of flips) {
    for (const offset of [-1,0,1,-1]) {
      const region = state(addDays(date,offset)).regions[id]
      assert.equal(region.pointOwner, offset < 0 ? before : after, id + date)
      for (const g of region.activeGarrisons) assert.equal(g.factionId, region.pointOwner, g.id)
    }
    assert.ok(buildCityChronicle(id,dataset.events).some(x => x.kind === 'flip' && x.date === date), id + date)
  }
  assert.equal(state('1948-11-22').regions.xuzhou.surfaceOwner,'cpc')
  assert.equal(state('1948-11-22').regions.xuzhou.pointOwner,'kmt')
  const result = date => state(date).activeStageBattles.find(b => b.stageId === 'stage_yd_suiqi').eliminatedNote
  assert.equal(result('1948-06-27'), undefined)
  assert.match(result('1948-07-01'), /区寿年/)
  assert.doesNotMatch(index.message('1948-06-27'), /歼区寿年/)
  assert.match(index.message('1948-07-01'), /歼区寿年/)
  assert.equal(stagePacing(dataset.events,'1951-05-10'),'和平进程')
  assert.match(index.message('1950-04-18'), /向海口推进/)
  assert.doesNotMatch(index.message('1950-04-18'), /海口解放/)
  assert.match(index.message('1950-04-23'), /海口解放/)
  const unit = (date,id) => state(date).units.find(x => x.unit.id === id)
  assert.equal(state('1946-06-26').regions.xuanhuadian.breakoutAngle,200)
  assert.equal(state('1946-07-08').regions.xuanhuadian.siegeProgress,1)
  assert.equal(state('1946-07-09').regions.xuanhuadian.encircledLabel,undefined)
  assert.equal(unit('1946-07-09','cpc_zhongyuan_1946').encircled,false)
  assert.equal(unit('1948-11-07','hu_huaihai_jiawang_defection').currentFactionId,'kmt')
  assert.equal(unit('1948-11-08','hu_huaihai_jiawang_defection').currentTransitionType,'uprising')
  assert.equal(unit('1948-10-19','ls_cc_kmt_new7').currentTransitionType,'surrender')
  assert.equal(unit('1949-01-31','pj_kmt_fu').currentTransitionType,'peaceful')
  assert.match(index.message('1948-05-09'), /中原野战军/)
  for (const u of dataset.units.filter(u => u.outcome && u.resolvedAt)) {
    assert.equal(unit(u.resolvedAt,u.id).resolutionProgress,0,u.id)
    if (u.outcome !== 'defected') assert.equal(unit(u.activeUntil,u.id).resolutionProgress,1,u.id)
    assert.ok(index.message(u.resolvedAt).includes(u.outcomeLabel ?? ''),u.id)
  }
  const island = (date,id) => state(date).activeStageBattles.find(b=>b.eventId === id)
  assert.equal(island('1949-10-23','evt_1949_kinmen'),undefined)
  assert.equal(island('1949-10-25','evt_1949_kinmen').eliminatedNote,undefined)
  assert.match(island('1949-10-27','evt_1949_kinmen').eliminatedNote,/失利/)
  assert.equal(island('1949-10-28','evt_1949_kinmen'),undefined)
  assert.equal(island('1949-11-06','evt_1949_dengbu').kind,'retreat')
  assert.equal(stagePacing(dataset.events,'1950-05-17'),'进驻')
  assert.equal(island('1950-05-20','evt_1950_zhoushan'),undefined)
  assert.equal(lookup('古宁头',start)[0].date,'1949-10-24')
  const {guideNext, stopIndex, stops, guideEvent} = await load('engine/guide')
  const guide = dataset.events.find(e=>e.id===guideEvent)
  assert.equal(stops[0].date,guide.date)
  assert.equal(stops.at(-1).date,guide.endDate)
  for (const [i,stop] of stops.entries()) {
    assert.equal(stopIndex(stop.date),i)
    const snapshot = state(stop.date)
    assert.ok(snapshot.regions[stop.region])
    for (const id of stop.units) assert.ok(snapshot.units.find(u=>u.unit.id===id)?.active,id)
    if (i>0) assert.equal(guideNext(stops[i-1].date,end),stop.date)
  }
  assert.equal(state('1948-12-03').regions.chenguanzhuang.encircledLabel,undefined)
  const parallel = state('1948-12-04')
  for (const id of ['shuangduiji','chenguanzhuang']) assert.ok(parallel.regions[id].encircledLabel)
  for (const id of ['hu_huaihai_kmt_12','hu_huaihai_kmt_du']) assert.ok(parallel.units.find(u=>u.unit.id===id).encircled)
  assert.equal(state('1948-12-16').regions.shuangduiji.encircledLabel,undefined)
  assert.equal(state('1949-01-11').regions.chenguanzhuang.encircledLabel,undefined)
  const visited = new Set()
  for (let d = start; d < end;) {
    const next = index.next(d, addDays(d,8))
    assert.ok(next > d)
    visited.add(next)
    d = next
  }
  for (const e of dataset.events) {
    for (const date of [e.date,e.endDate,...(e.childStages ?? []).flatMap(s => [s.date,s.endDate,s.resultDate]),
      ...(e.patches.regionUpdates ?? []).map(r => r.effectiveDate)]) {
      if (date && date !== start) assert.ok(visited.has(date), e.id + date)
    }
  }
  assert.match(index.message('1948-11-22'), /徐州外围/)
  console.log('已验证城点、驻军、大事记、倒拖、战果时序、和平慢放与八天步长播放。')
} finally {
  await server.close()
}
