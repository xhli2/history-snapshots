import {splitEvents} from './event-packs.mjs'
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
  const {timelineWindow,ticks}=await load('engine/timelineWindow')
  assert.deepEqual(timelineWindow(start,end,'1948-02-19','month'),{from:'1948-02-01',to:'1948-02-29'})
  assert.equal(timelineWindow(start,end,start,'year').from,start)
  assert.equal(timelineWindow(start,end,end,'month').to,end)
  assert.deepEqual(ticks(end,end),[end])
  const { computeWorldState, addDays } = await load('engine/timelineEngine')
  const { buildCityChronicle } = await load('engine/cityChronicle')
  const { buildPlaybackIndex, stagePacing, selectTurn } = await load('engine/playback')
  const turns=[1,3,3,1].map((priority,i)=>({eventId:'demo',date:'1947-05-1'+i,priority}))
  assert.equal(selectTurn(turns,'1947-05-09','1947-05-19'),turns[2])
  assert.equal(selectTurn(turns,'1947-05-12','1947-05-09'),undefined)
  assert.equal(selectTurn(turns,'1947-05-12','1947-05-12'),undefined)
  assert.equal(selectTurn(turns,'1947-05-09','1947-05-19','other'),undefined)
  const {topicsAt}=await load('engine/topics')
  const chapters=topicsAt(dataset.events,end)
  assert.deepEqual(chapters.map(c=>c.steps.length),[8,3,3,8,5,5])
  for(const {steps} of chapters) for(const step of steps) {
    const visible=d=>topicsAt(dataset.events,d).flatMap(c=>c.steps).some(s=>s.label===step.label)
    assert.ok(visible(step.date),step.label)
    assert.ok(!visible(addDays(step.date,-1)),step.label)
    assert.ok(step.entry?.source || step.event?.sources.length,step.label)
  }
  const {lookup, initialDestination, shareURL} = await load('engine/navigation')
  const { projectLonLat } = await load('engine/geoProjection')
  assert.equal(lookup('1948年2月29日',start)[0].date,'1948-02-29')
  assert.equal(lookup('1949-02-29',start).length,0)
  assert.equal(lookup('粟裕',start)[0].kind,'person')
  assert.equal(lookup('北京',start)[0].id,'beiping')
  for(const [query,day,title] of [
    ['北京','1949-09-26','北平'],['北平','1949-09-27','北京'],
    ['石家庄','1947-11-12','石门'],['石门','1947-12-26','石家庄']
  ])assert.equal(lookup(query,day).find(r=>r.kind==='region').title,title)
  assert.equal(lookup('朱德','1949-09-30')[0].hint,'当日职务待考')
  assert.match(lookup('朱德','1949-10-01')[0].hint,/总司令/)
  assert.equal(lookup('刘邓大军',start)[0].date,'1947-07-29')
  for (const slug of ['huaihai','liaoshen','pingjin','dujiang']) {
    const dest = initialDestination('?event='+slug,null)
    assert.equal(dest.kind,'event')
    assert.deepEqual(initialDestination('?event='+dest.id,null),dest)
    const url = new URL(shareURL('https://example.org/map/',dest))
    assert.equal(url.searchParams.get('event'),slug)
    assert.deepEqual(initialDestination(url.search,null),dest)
  }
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
  const {unitTimeline, records, linkedRecords, lineage, displayDate,campaignsAt} = await load('engine/unitHistory')
  const phasesAt = date=>campaignsAt('hu_huaihai_huanye',date).flatMap(c=>c.stages.map(s=>s.id))
  assert.deepEqual(phasesAt('1948-11-06'),['stage_hh_nian_zhuang'])
  assert.ok(phasesAt('1949-01-10').some(id=>id.includes('chenguanzhuang')))
  assert.deepEqual(phasesAt('1948-11-06'),['stage_hh_nian_zhuang'])
  assert.ok(campaignsAt('hu_huaihai_huanye','1948-11-06').every(c=>!c.orders.length))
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
  const bounded=labelSpace(1,{left:0,right:100,top:0,bottom:100})
  assert.deepEqual(bounded.place({x:98,y:2},12,6,[[8,0],[-14,-10],[-14,10]]),[-14,10])
  assert.equal(bounded.place({x:0,y:99},12,6,[[0,0],[14,5]]),undefined)
  const {chronological}=await load('engine/chronology')
  assert.equal(chronological(dataset.events),dataset.events)
  for(const unit of dataset.units){
    for(const rows of [unit.keyframes,unit.nameTransitions,unit.factionTransitions]){
      if(rows) assert.equal(chronological(rows),rows)
    }
  }
  const reverse=dataset.events.slice().reverse()
  assert.deepEqual(chronological(reverse,(a,b)=>a.id.localeCompare(b.id)),dataset.events)
  // Compare the indexed layout against exhaustive checks across row boundaries.
  for (const scale of [.23,1,1.45]) {
    const space=labelSpace(scale), boxes=[]
    for (let i=0;i<480;i++) {
      const p={x:(i*47)%513-202,y:(i*31)%239-121}
      const w=i%41+4,h=i%17+3
      const options=[[0,0],[12,-24],[-32,18],[0,47]]
      const expected=options.find(([dx,dy])=>!boxes.some(b=>
        Math.abs(p.x/scale+dx-b.x)<b.w+w+1 && Math.abs(p.y/scale+dy-b.y)<b.h+h+1))
      assert.deepEqual(space.place(p,w,h,options),expected)
      if (expected) boxes.push({x:p.x/scale+expected[0],y:p.y/scale+expected[1],w,h})
    }
  }
  const { computeVoronoiCells, contactLayers, contactPath } = await load('engine/voronoi')
  const sites = [{ id:'a', x:20, y:50 }, { id:'b', x:80, y:50 }]
  const owners = { a:{surfaceOwner:'cpc'}, b:{surfaceOwner:'kmt'} }
  const cells = computeVoronoiCells(sites,100,100)
  const otherSides={a:{surfaceOwner:'alpha'},b:{surfaceOwner:'beta'}}
  assert.equal(contactLayers(cells,otherSides).current,'')
  const custom=contactLayers(cells,otherSides,[{a:'alpha',b:'beta'}],[])
  assert.ok(custom.current && custom.added===custom.current)
  const fresh=contactLayers(cells,{...owners,b:{surfaceOwner:'kmt',surfaceAtDawn:'cpc'}})
  assert.ok(fresh.added && fresh.added===fresh.current && !fresh.removed)
  const gone=contactLayers(cells,{...owners,b:{surfaceOwner:'cpc',surfaceAtDawn:'kmt'}})
  assert.ok(gone.removed && !gone.current && !gone.added)
  const swap=contactLayers(cells,{a:{surfaceOwner:'kmt',surfaceAtDawn:'cpc'},b:{surfaceOwner:'cpc',surfaceAtDawn:'kmt'}})
  assert.ok(swap.current && !swap.added && !swap.removed)
  assert.match(contactPath(cells,owners), /^M50,/)
  assert.equal(contactPath(cells,{ ...owners, b:owners.a }), '')
  assert.equal(contactPath(computeVoronoiCells(sites.map(s => ({...s,maxRadius:15})),100,100),owners), '')
  const sequence=(id,date)=>unitTimeline(records.get(id).unit,date).map(r=>r.name)
  assert.ok(sequence('dj_4ye','1949-04-10').includes('东北民主联军'))
  assert.ok(!sequence('unit_liu_deng','1948-05-08').includes('中原野战军'))
  assert.ok(sequence('unit_liu_deng','1948-05-09').includes('中原野战军'))
  assert.ok(!sequence('hu_huaihai_jiawang_defection','1948-11-06').includes('贾汪起义'))
  const { activeParent, formationName, formationPaths,formationParent,commandAt } = await load('engine/command')
  const pathAt=(date)=>formationPaths(computeWorldState(date,dataset,start).units.find(u=>u.unit.id==='unit_liu_deng'),dataset.formations,date)[0].map(f=>formationName(f,date))
  assert.equal(pathAt('1948-05-08').at(-1),'晋冀鲁豫野战军')
  assert.equal(pathAt('1948-05-09').at(-1),'中原野战军')
  assert.ok(dataset.formations.every(f=>!formationName(f,f.validFrom).includes('→')))
  for(const f of dataset.formations.filter(f=>f.reorganization)){
    assert.match(formationName(f,'1948-11-02'),/纵队$/)
    assert.match(formationName(f,'1948-11-20'),/日期待核/)
    assert.equal(formationName(f,'1948-12-01'),f.reorganization.name)
    assert.match(formationName(f,'1948-10-01'),/纵队$/)
  }
  const links=(id,date)=>commandAt(id,'cpc',date,dataset.ordersOfBattle,dataset.events).map(l=>l.kind)
  assert.deepEqual(links('hu_huaihai_huanye','1948-11-15'),[])
  assert.deepEqual(links('hu_huaihai_huanye','1948-11-16'),['战役指挥'])
  assert.deepEqual(links('hu_huaihai_huanye','1949-01-11'),[])
  assert.deepEqual(links('yd_cpc_huanye','1948-06-27'),['临时配属','协同作战'])
  assert.deepEqual(links('ty_cpc_18','1949-04-24'),['临时配属'])
  for (const f of dataset.formations.filter(f=>f.parentFormationId)) {
    for (const date of [f.validFrom,f.validUntil]) {
      assert.equal(formationParent(f,dataset.formations,date)?.id,f.parentFormationId,f.id)
    }
    assert.equal(formationParent(f,dataset.formations,addDays(f.validUntil,1)),undefined)
  }
  const state = date => computeWorldState(date, dataset, start)
  const {controlRecord,hasInfluence,governmentSeats}=await load('engine/control')
  const kindAt=(id,date)=>controlRecord(state(date).regions[id],date)?.kind
  assert.equal(kindAt('yanan','1947-03-18'),undefined)
  assert.equal(kindAt('yanan','1947-03-19'),'occupation')
  assert.equal(kindAt('yanan','1948-04-22'),'handover')
  assert.equal(kindAt('harbin','1945-09-01'),'administration')
  assert.equal(kindAt('harbin','1946-01-01'),undefined)
  assert.equal(kindAt('jinan','1948-09-24'),'handover')
  assert.equal(kindAt('jinan','1948-09-23'),'contested')
  assert.equal(governmentSeats(state('1949-09-30')).length,1)
  const october=state('1949-10-01')
  assert.deepEqual(governmentSeats(october).map(s=>s.city.region.id),['guangzhou','beiping'])
  for(const id of ['lasa','changdu','jilin','siping','datong'])assert.equal(hasInfluence(october.regions[id]),false,id)
  const baseline={...dataset,events:[...dataset.events]}
  for(const year of [1948,1949,1950,1951,1947,1946,1945,1949]){
    for(const day of ['11-16','01-01','04-21','09-25','12-31','01-01']){
      const date=year+'-'+day
      if(date>=start && date<=end) assert.deepEqual(state(date),computeWorldState(date,baseline,start),date)
    }
  }
  for(const [id,day,before,after] of [
    ['shijiazhuang','1947-12-26','石门','石家庄'],['beiping','1949-09-27','北平','北京']
  ]) {
    for(const delta of [-1,0,1,-1]){
      const r=state(addDays(day,delta)).regions[id]
      assert.equal(r.pointOwner,'cpc')
      assert.equal(r.region.historicalShortName,delta<0?before:after)
    }
  }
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
    ['luoyang','1948-03-14','kmt','cpc'],
    ['luoyang','1948-03-18','cpc','kmt'],
    ['luoyang','1948-04-05','kmt','cpc'],
    ['tanggu','1949-01-17','kmt','cpc'],
    ['hengbao','1949-10-16','kmt','cpc'],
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
  // The two records share a route, not two simultaneously active counters.
  for(const m of JSON.parse((await import('node:fs')).readFileSync('src/data/routeEvidence.json','utf8'))) {
    const reached = date=>unit(date,m.unitId)?.actionTrail?.milestones.some(p=>p.unitId===m.unitId && p.date===m.date) ?? false
    assert.ok(reached(m.date),m.label)
    assert.equal(reached(addDays(m.date,-1)),false,m.label)
  }
  for(const [id,end] of [['unit_kmt_central','1947-08-27'],['hu_huaihai_kmt_li','1948-12-06'],['zy_kmt_north','1946-08-08']]) {
    const trail=unit(end,id).actionTrail
    assert.ok(trail.context.url.startsWith('https://'))
    assert.deepEqual(trail.milestones,[])
    assert.equal(unit(addDays(end,-1),id).actionTrail.context,undefined)
  }
  for(const [id,startDay,endDay,label] of [['stage_ly_first','1948-03-08','1948-03-14','洛阳攻坚'],['stage_lxn_yangshan','1947-07-14','1947-07-28','羊山集攻坚']]) {
    const marker=d=>state(d).activeStageBattles.filter(b=>b.stageId===id)
    assert.equal(marker(startDay).length,1)
    assert.equal(marker(startDay)[0].kind,'assault')
    assert.notEqual(marker(endDay)[0].label,label)
    assert.equal(marker(addDays(endDay,-1))[0].label,label)
    assert.equal(marker(addDays(endDay,1)).length,0)
  }
  const milestones = d => unit(d,'unit_liu_deng').actionTrail.milestones.map(m=>m.date)
  assert.deepEqual(milestones('1947-08-27'),['1947-06-30','1947-08-07','1947-08-27'])
  assert.deepEqual(milestones('1947-08-06'),['1947-06-30'])
  assert.deepEqual(milestones('1947-08-07'),['1947-06-30','1947-08-07'])
  assert.deepEqual(unit('1947-08-18','unit_kmt_central').actionTrail.milestones,[])
  const mainTrail = d => unit(d,'unit_liu_deng').actionTrail.points
  assert.deepEqual(mainTrail('1947-07-29'), unit('1947-07-28','lxn_cpc_ld').actionTrail.points)
  assert.deepEqual(mainTrail('1947-08-06'),mainTrail('1947-07-29'))
  assert.equal(unit('1947-08-06','unit_liu_deng').moving,false)
  const underway47 = computeWorldState('1947-08-08',dataset,start,undefined,0.5).units.find(u=>u.unit.id==='unit_liu_deng')
  assert.ok(underway47.moving)
  assert.deepEqual(underway47.actionTrail.points.at(-1),{x:underway47.x,y:underway47.y})
  assert.ok(!underway47.actionTrail.points.some(p=>p.x===underway47.toPoint.x && p.y===underway47.toPoint.y))
  assert.equal(unit('1947-08-18','unit_kmt_central').actionTrail.kind,'pursuit')
  assert.equal(underway47.actionTrail.eventId,'evt_1947_dabieshan_leap')
  assert.equal(underway47.actionTrail.points.at(-1).x,underway47.x)
  assert.deepEqual(unit('1947-08-18','unit_kmt_central').actionTrail.targets,['unit_liu_deng'])
  assert.equal(state('1947-08-23').regions.dabieshan.encircledLabel,undefined)
  const line47 = date => state(date).activeBlockadeLines.find(b=>b.id==='bl_longhai_1947')
  assert.equal(line47('1947-08-10').flashIntensity,0)
  assert.equal(line47('1947-08-11').broken,true)
  const hasCrossing = (date,id) => state(date).activeCrossings.some(c=>c.id===id)
  assert.ok(hasCrossing('1947-06-30','cp_yellow_river_lxn_1947'))
  assert.ok(!hasCrossing('1947-07-01','cp_yellow_river_lxn_1947'))
  for (const day of ['24','23','22','07','23']) assert.equal(hasCrossing('1947-08-'+day,'cp_ruhe_1947'),day==='23')
  assert.equal(unit('1947-08-28','unit_liu_deng').actionTrail,undefined)
  const actionsOn = (date,stage) => state(date).activeStageBattles.filter(b=>b.stageId===stage)
  const kindsOn = (date,stage) => actionsOn(date,stage).map(b=>b.kind)
  assert.deepEqual(kindsOn('1948-10-09','stage_ls_jinzhou'),[])
  assert.deepEqual(kindsOn('1948-10-10','stage_ls_jinzhou'),['blocking'])
  const twin = actionsOn('1948-10-14','stage_ls_jinzhou')
  assert.deepEqual(twin.map(b=>b.kind),['blocking','assault'])
  assert.equal(twin[0].x,state('1948-10-14').regions.tashan.x)
  assert.notEqual(twin[0].x,twin[1].x)
  assert.equal(state('1948-11-24').regions.shuangduiji.encircledLabel,undefined)
  assert.deepEqual(state('1948-11-25').regions.shuangduiji.siegeTargets,['hu_huaihai_kmt_12'])
  assert.equal(unit('1948-12-04','hu_huaihai_kmt_li').actionTrail.label,'北援')
  assert.deepEqual(kindsOn('1949-01-05','stage_hh_chenguanzhuang'),['siege'])
  assert.deepEqual(kindsOn('1949-01-06','stage_hh_chenguanzhuang'),['assault'])
  assert.deepEqual(kindsOn('1949-01-13','stage_pj_tianjin'),['siege'])
  assert.deepEqual(kindsOn('1949-01-14','stage_pj_tianjin'),['assault'])
  assert.equal(unit('1949-01-17','pj_kmt_tanggu').actionTrail.kind,'withdraw')
  assert.equal(state('1949-01-17').regions.tanggu.encircledLabel,undefined)
  assert.deepEqual(kindsOn('1949-01-20','stage_pj_bp_agreement'),[])
  assert.deepEqual(kindsOn('1949-01-21','stage_pj_bp_agreement'),['peaceful'])
  for (const date of ['1949-01-31','1949-01-22','1949-01-21']) {
    const snapshot = state(date)
    assert.equal(snapshot.regions.beiping.encircledLabel,undefined)
    assert.equal(snapshot.regions.beiping.pointOwner,date==='1949-01-31'?'cpc':'kmt')
  }
  assert.equal(actionsOn('1949-01-22','stage_pj_beiping')[0].label,'守军出城改编')
  assert.deepEqual(kindsOn('1946-03-17','stage_sp1'),['engage'])
  assert.deepEqual(kindsOn('1946-05-18','stage_sp2_hold'),['blocking'])
  const second = unit('1946-05-19','ne_cpc_early').actionTrail
  assert.equal(second.kind,'withdraw')
  assert.equal(second.points.length,2)
  const third = unit('1947-06-30','ne_cpc_early').actionTrail
  assert.equal(third.points.length,2)
  assert.deepEqual(kindsOn('1948-03-11','stage_sp4_win'),[])
  assert.deepEqual(kindsOn('1948-03-12','stage_sp4_win'),['assault'])
  for(const d of ['1947-05-16','1947-05-14','1947-05-15','1947-05-13']) {
    const before = d < '1947-05-15'
    assert.deepEqual(kindsOn(d,'stage_mlg_siege'),[before?'engage':d==='1947-05-16'?'assault':'siege'])
    assert.equal(!!state(d).regions.menglianggu.encircledLabel,!before)
    assert.equal(unit(d,'kmt_74_div').encircled,!before)
    assert.equal(!!actionsOn(d,'stage_mlg_siege')[0].eliminatedNote,d==='1947-05-16')
  }
  assert.ok(unit('1947-04-14','cpc_xibei_1947').actionTrail)
  assert.deepEqual(kindsOn('1947-04-14','stage_ya_yangmahe'),['engage'])
  assert.deepEqual(kindsOn('1947-04-15','stage_ya_yangmahe'),[])
  assert.equal(unit('1947-05-05','cpc_xibei_1947').actionTrail,undefined)
  for (const day of ['05','04','03']) assert.deepEqual(kindsOn('1949-11-'+day,'stage_db_land'),[day==='03'?'landing':'engage'])
  assert.deepEqual(actionsOn('1949-11-03','stage_db_land')[0].actors,[])
  const {civicLink,lifeEntries,lastRecord,railwayProgress,civicSnapshot,civicMarkers,supportFor,economyRecord,seatTrail,politicalStep} = await load('engine/life')
  const {supportDirections,railwayEntry,totals}=await load('engine/support')
  assert.equal(railwayEntry.date,'1948-11-16')
  assert.equal(totals.date,'1949-01-10')
  const theatre=state('1948-11-16').regions
  for (const z of [1,1.44,1.45,1.56,2.6,2.8,4,4.2,4.21,6]) {
    const routes=supportDirections(theatre,z)
    assert.equal(routes.length,z>=1.45 && z<=4.2 ? 2 : 0)
    for(const {point,end,angle} of routes) {
      assert.ok(Number.isFinite(angle) && point.x>end.x && end.x>theatre.xuzhou.x)
      assert.ok(Math.hypot(point.x-end.x,point.y-end.y)>10)
    }
  }
  const {hotspotLabels,campaignBattles}=await load('engine/mapLayout')
  for (const scale of [.2,.5,1,1.45]) {
    const allow=hotspotLabels(scale)
    assert.ok(allow({x:0,y:0},'宿县'))
    assert.ok(!allow({x:scale,y:0},'宿县'))
    assert.ok(allow({x:scale,y:0},'战果'))
    assert.ok(!allow({x:2*scale,y:0},'部队'))
    assert.ok(allow({x:10*scale,y:0},'部队'))
  }
  const sampleBattles=[{eventId:'a'},{eventId:'b'}]
  assert.deepEqual(campaignBattles(sampleBattles,'a'),[sampleBattles[0]])
  assert.equal(campaignBattles(sampleBattles),sampleBattles)
  for(const date of ['1948-08-19','1948-09-30','1948-11-06','1949-01-10','1949-04-15']) {
    const item=civicSnapshot(date)??politicalStep(date)
    assert.ok(civicLink(item,state(date).activeEvents),date)
    assert.equal(civicLink(item,[]),undefined)
  }
  assert.equal(civicLink(politicalStep('1949-04-16'),state('1949-04-16').activeEvents),undefined)
  const {cityLabelMetrics,zoomPresets,assaultGlyph,mapPeriod,mapDetail,routeDirections,marchCues,blockingSymbols,guideFrame,movementStyles,focusUnitName} = await load('engine/mapLayout')
  assert.deepEqual([1,1.449,1.45,2.499,2.5,3.999,4,7.5].map(mapDetail),
    ['全国','全国','区域','区域','战区','战区','战术','战术'])
  for (const [date,arc] of [['1948-12-01','sdj_south_block'],['1948-10-12','ls_tashan_block']]) {
    const w = state(date)
    const symbols = zoom=>blockingSymbols(w.activeEvents,w.activeStageBattles,Object.values(w.regions),zoom)
    if (arc==='ls_tashan_block') {
      // This stage currently has only a standalone blocking action. If its arcs
      // are enabled later, the second axis served by the same unit must survive.
      assert.equal(symbols(1.64).hideBar.size,0)
      const stage = w.activeEvents.flatMap(e=>e.childStages??[]).find(st=>st.id==='stage_ls_jinzhou')
      const pocket = {...w.regions.jinzhou,encircledLabel:'锦州',arcSegments:stage.arcSegments}
      assert.deepEqual([...blockingSymbols(w.activeEvents,w.activeStageBattles,[pocket],3).hideArc],[arc])
      continue
    }
    assert.equal(symbols(2.49).blockingArc,true)
    assert.equal(symbols(2.5).blockingBar,true)
    assert.equal(symbols(1.64).hideBar.size,1,date)
    assert.deepEqual([...symbols(2.5).hideArc],[arc])
    assert.equal(symbols(4).hideBar.size,0)
    assert.equal(symbols(1).hideArc.size,0)
  }
  assert.deepEqual(guideFrame([{x:20,y:70},{x:40,y:30}],{x:1,y:1},{x:50,y:50},3),{x:60,y:0})
  assert.deepEqual(guideFrame([],{x:1,y:1},{x:50,y:50},1),{x:0,y:0})
  for(const [day,expected] of [['08','08 起'],['14','08 至 1948-03-14'],['13','08 起']]) {
    assert.equal(mapPeriod('1948-03-08','1948-03-14','1948-03-'+day),'1948-03-'+expected)
  }
  assert.equal(mapPeriod('1948-11-06','1949-01-10','1948-12-01',true),'1948-11 起')
  assert.equal(mapPeriod('1947-01-01','1947-01-01','1947-01-01'),'1947-01-01')
  assert.deepEqual(marchCues(20,'march'),[])
  assert.deepEqual(marchCues(25,'pursuit'),[])
  assert.deepEqual(marchCues(104,'pursuit'),[0,76])
  assert.equal(marchCues(600,'withdraw').length,4)
  const yangshan = day=>state('1947-07-'+day).activeStageBattles.find(b=>b.stageId==='stage_lxn_yangshan')
  for(const z of [1,1.45,2.5,4]) {
    const frames=Array.from({length:15},(_,i)=>assaultGlyph(yangshan(i+14).progress,z))
    assert.ok(frames.every((f,i)=>!i || f.r<frames[i-1].r))
    for(let i=14;i>=0;i--) {
      const battle=yangshan(i+14)
      assert.deepEqual(assaultGlyph(battle.progress,z),frames[i])
      assert.equal(!!battle.eliminatedNote,i===14)
    }
  }
  assert.equal(yangshan(13),undefined)
  assert.equal(yangshan(29),undefined)
  const concurrent=state('1949-05-24').activeStageBattles
  const shanghai=b=>['stage_dj_shanghai','stage_sh_takeover'].includes(b.stageId)
  assert.deepEqual(campaignBattles(concurrent).filter(shanghai).map(b=>b.kind),['assault'])
  assert.deepEqual(campaignBattles(concurrent,'evt_1949_crossing').filter(shanghai).map(b=>b.kind),['objective'])
  assert.ok(state('1947-10-20').activeStageBattles.some(b=>b.siteOnly && b.stageId==='stage_qfd' && !b.actors.length))
  assert.deepEqual(zoomPresets.map(z=>mapDetail(z)),['全国','区域','战区','战术','战术'])
  assert.equal(zoomPresets[2],2.8)
  const xiningMetrics=dual=>cityLabelMetrics(2,false,false,true,dual)
  assert.equal(xiningMetrics(true).halfWidth-xiningMetrics(false).halfWidth,9)
  const legs=[{x:0,y:0},{x:0,y:5},{x:-60,y:5}]
  assert.deepEqual(routeDirections(legs,1),[{x:-30,y:5,angle:180}])
  assert.deepEqual(routeDirections(legs,2),[])
  assert.equal(routeDirections(legs,.08).length,2)
  assert.equal(routeDirections(mainTrail('1947-08-27'),1.1).length,1)
  assert.deepEqual(routeDirections([{x:0,y:0},{x:20,y:0},{x:30,y:0}],1),[])
  assert.equal(new Set(Object.values(movementStyles).map(m=>m.dash.join())).size,3)
  const suxianMain = unit('1948-11-16','hu_huaihai_zhongye')
  assert.equal(suxianMain.introLabelOpacity,0)
  assert.equal(focusUnitName(suxianMain,'evt_1948_huaihai_stub',4.2,'1948-11-16'),true)
  assert.equal(focusUnitName(suxianMain,'evt_1948_pingjin',4.2,'1948-11-16'),false)
  assert.equal(focusUnitName(suxianMain,'evt_1948_huaihai_stub',1,'1948-11-16'),false)
  const {eventReading,dayActions} = await load('engine/reading')
  const pjRead = dataset.events.find(e=>e.id==='evt_1948_pingjin')
  assert.equal(eventReading(pjRead,'1949-01-31').text,pjRead.summary)
  for (const [date,expected] of [['1949-01-14','天津总攻'],['1949-01-20','北平和平谈判'],
    ['1949-01-27','守军出城改编'],['1949-01-20','北平和平谈判']]) {
    const onDay=state(date)
    assert.ok(dayActions(pjRead,date,onDay.activeStageBattles).includes(expected),date)
    assert.ok(eventReading(pjRead,date,onDay.activeStageBattles).text.includes(expected),date)
  }
  const beforeTianjin = eventReading(pjRead,'1949-01-14')
  assert.ok(beforeTianjin.stages.every(s=>s.date<='1949-01-14'))
  assert.doesNotMatch(beforeTianjin.text,/北平和平解放|解放天津/)
  assert.equal(economyRecord('1948-09-30').date,'1948-09-30')
  assert.equal(economyRecord('1948-09-29').date,'1948-08-19')
  assert.equal(economyRecord('1948-08-18'),undefined)
  for (const [date,shown] of [['1948-11-05',false],['1948-11-06',true],['1949-01-10',true],['1949-01-11',false],['1948-12-01',true]]) {
    assert.equal(Boolean(supportFor(state(date).activeEvents,date)),shown)
  }
  for(const [date,region] of [['1945-08-28','chongqing'],['1949-04-01','beiping']]) {
    const pins = civicMarkers(state(date).activeEvents,date)
    assert.ok(pins.some(p=>p.region===region),date)
  }
  const centralHq = dataset.hqTimelines.find(h=>h.id==='hq_cpc')
  for (const [date,length] of [['1949-03-22',0],['1949-03-23',1],['1949-03-24',2],['1949-03-25',3],['1949-03-26',0]]) {
    assert.equal(seatTrail(centralHq,date,0).length,length)
  }
  assert.equal(seatTrail(centralHq,'1949-03-24',0.5).length,3)
  assert.equal(politicalStep('1949-04-19').region,'beiping')
  assert.equal(politicalStep('1949-04-20').region,'nanjing')
  assert.equal(politicalStep('1949-04-21'),undefined)
  const agreement = dataset.events.filter(e=>e.id==='evt_1945_double_tenth_agreement')
  assert.equal(civicMarkers(agreement,'1945-10-10')[0].label,'双十协定')
  assert.deepEqual(civicMarkers(agreement,'1945-10-09'),[])
  assert.deepEqual(civicMarkers(agreement,'1945-10-15'),[])
  assert.equal(civicSnapshot('1948-08-19')?.topic,'economy')
  assert.equal(civicSnapshot('1948-11-06')?.region,'xuzhou')
  assert.equal(civicSnapshot('1949-01-10')?.topic,'logistics')
  for (const date of ['1949-01-09','1948-11-07','1948-08-18','1949-07-01']) assert.equal(civicSnapshot(date),undefined)
  const jp = dataset.railways.find(r=>r.id==='rail_jinpu')
  for (const [date,count,bridge] of [
    ['1948-11-16',0,undefined],['1949-03-24',4,'pending'],['1949-05-17',5,'pending'],
    ['1949-07-01',5,'open'],['1949-06-30',5,'pending'],['1949-05-16',4,'pending'],['1949-03-23',0,undefined]
  ]) {
    const progress = railwayProgress(date,jp.id)
    assert.deepEqual([...progress.segments],jp.segments.slice(0,count).map(s=>s.id))
    assert.equal(progress.bridge,bridge)
    assert.equal(railwayProgress(date,'rail_longhai').segments.size,0)
  }
  for (const [i,item] of lifeEntries.entries()) {
    assert.ok(state(item.date).regions[item.region], item.region)
    assert.ok(item.source.startsWith('https://'))
    if (item.railway) assert.ok(dataset.railways.some(r=>r.id===item.railway))
    assert.equal(lastRecord(item.date),item)
    assert.equal(lastRecord(addDays(item.date,-1)),lifeEntries[i-1])
  }
  for (const [date,record] of [['1949-07-01','1949-07-01'],['1949-06-30','1949-05-17'],
    ['1949-05-16','1949-03-24'],['1949-03-23','1948-11-16'],['1948-11-15',undefined]]) {
    assert.equal(lastRecord(date,'rail_jinpu')?.date,record)
    assert.equal(lastRecord(date,'rail_longhai'),undefined)
  }
  for (const city of ['shanghai','nanjing']) {
    assert.equal(state('1948-08-19').regions[city].troopsWan,state('1948-08-18').regions[city].troopsWan)
  }
  const {guideNext, stopIndex, GUIDES} = await load('engine/guide')
  for (const {eventId, stops} of GUIDES) {
    stops.forEach((s,i)=>{
      const dest={kind:'event',id:eventId,date:s.date,stop:i+1}
      const url=new URL(shareURL('https://example.org/map/?event=huaihai&stop=8',dest))
      assert.deepEqual(initialDestination(url.search,end),dest)
      url.searchParams.set('date',start)
      assert.deepEqual(initialDestination(url.search,null),dest)
    })
    for (const bad of ['0','-1','2.5','99','x']) assert.equal(initialDestination('?event='+eventId+'&stop='+bad,null).stop,undefined)
    const event = dataset.events.find(e=>e.id===eventId)
    assert.equal(stops[0].date,event.date,eventId)
    assert.equal(stops.at(-1).date,event.endDate,eventId)
    for (const [i,stop] of stops.entries()) {
      assert.equal(stopIndex(stop.date,stops),i)
      const snapshot = state(stop.date)
      assert.ok(snapshot.regions[stop.region])
      for (const region of stop.compareRegions??[]) assert.ok(snapshot.regions[region])
      if (stop.crossingId) assert.ok(snapshot.activeCrossings.some(p=>p.id===stop.crossingId))
      if (stop.battleStageId) assert.ok(snapshot.activeStageBattles.some(b=>b.stageId===stop.battleStageId))
      for (const id of stop.units) assert.ok(snapshot.units.find(u=>u.unit.id===id)?.active,id+' '+stop.date)
      if (i>0) assert.equal(guideNext(stops[i-1].date,end,stops),stop.date)
    }
  }
  for (const [id,day] of [['dj_2ye','1949-04-21'],['dj_3ye','1949-04-20']]) {
    const waiting = unit('1949-04-19',id)
    assert.equal(waiting.moving,false)
    const atStart = unit(day,id)
    assert.deepEqual([atStart.x,atStart.y],[waiting.x,waiting.y])
    const underway = computeWorldState(day,dataset,start,undefined,0.5).units.find(u=>u.unit.id===id)
    assert.ok(underway.moving)
    assert.notEqual(underway.y,waiting.y)
  }
  assert.equal(unit('1949-04-20','dj_2ye').moving,false)
  assert.equal(state('1949-04-22').regions.nanjing.pointOwner,'kmt')
  assert.equal(state('1949-04-23').regions.nanjing.pointOwner,'cpc')
  const crossings = date => state(date).activeCrossings.map(p=>p.id).sort()
  assert.deepEqual(crossings('1949-04-21'),['cp_east','cp_mid','cp_west'])
  assert.deepEqual(crossings('1949-04-20'),['cp_mid'])
  assert.deepEqual(crossings('1949-04-25'),[])
  assert.equal(state('1948-12-03').regions.chenguanzhuang.encircledLabel,undefined)
  const parallel = state('1948-12-04')
  for (const id of ['shuangduiji','chenguanzhuang']) assert.ok(parallel.regions[id].encircledLabel)
  for (const id of ['hu_huaihai_kmt_12','hu_huaihai_kmt_du']) assert.ok(parallel.units.find(u=>u.unit.id===id).encircled)
  assert.equal(state('1948-12-16').regions.shuangduiji.encircledLabel,undefined)
  assert.equal(state('1949-01-11').regions.chenguanzhuang.encircledLabel,undefined)
  let daysChecked = 0
  // 地方控制可与驻军名义番号不同。迪化军方比省政府早一天通电。
  const localCommands=new Set(['g_yc_1','g_xn_1','g_dh_1','g_km_1'])
  for(const [day,control,garrison] of [
    ['09-24','local','g_dh_1'],['09-25','local','g_dh_transition'],
    ['09-26','cpc','g_dh_transition'],['10-19','cpc','g_dh_transition'],
    ['10-20','cpc','g_dh_2'],['09-25','local','g_dh_transition']
  ]){
    const city=state('1949-'+day).regions.dihua
    assert.equal(city.pointOwner,control)
    assert.deepEqual(city.activeGarrisons.map(g=>g.id),[garrison])
  }
  const {yearStore,YearLoadError}=await load('engine/yearStore')
  const {prepare}=await load('engine/chronology')
  const {catalog,years}=splitEvents(dataset.events)
  const json=x=>JSON.parse(JSON.stringify(x))
  const base={...dataset,events:prepare(json(catalog),(a,b)=>a.id.localeCompare(b.id))}
  const requests=[]
  const loaders=Object.fromEntries([...years].map(([year,rows])=>[year,async()=>{
    requests.push(year)
    return {default:json(rows)}
  }]))
  const store=yearStore(base,loaders)
  const cold=store.load('1949-01-01')
  assert.equal(store.load('1949-12-31'),cold)
  await cold
  assert.deepEqual(requests,[1949])
  const splitFrame=date=>computeWorldState(date,store.read(date),start)
  assert.deepEqual(splitFrame('1949-01-01'),state('1949-01-01'))
  const failed=yearStore(base,{1948:async()=>{throw Error('offline')}})
  await failed.load('1948-01-01')
  assert.throws(()=>failed.read('1948-01-01'),YearLoadError)
  assert.ok(failed.isFailed('1948'))
  assert.equal(failed.failure('1948').original.message,'offline')
  let tries=0
  const recover=yearStore(base,{1949:async()=>{if(!tries++)throw new TypeError('offline');return {default:years.get(1949)}}})
  await recover.load('1949')
  assert.ok(recover.isFailed('1949-01-01'))
  await recover.retry('1949')
  assert.ok(recover.has('1949') && !recover.isFailed('1949'))
  const partialYear=yearStore(base,{1948:async()=>({default:{}})})
  await partialYear.load('1948-01-01')
  assert.throws(()=>partialYear.read('1948-01-01'),YearLoadError)
  let release
  const race=yearStore(base,{...loaders,1948:()=>new Promise(resolve=>{release=()=>resolve({default:years.get(1948)})})})
  const old=race.load('1948-01-01')
  await race.load('1949-01-01')
  const latest=race.read('1949-01-01')
  release()
  await old
  assert.equal(race.read('1949-01-01'),latest)
  const slimPlayback=buildPlaybackIndex(base.events,base.units)
  const fullPlayback=buildPlaybackIndex(dataset.events,dataset.units)
  for (let date=start; date<=end; date=addDays(date,1)) {
    const frame = state(date)
    if(!store.has(date))await store.load(date)
    assert.deepEqual(splitFrame(date),frame,date+' 分年状态差异')
    assert.equal(stagePacing(slimPlayback.nearby(date),date),stagePacing(dataset.events,date))
    const within=e=>e.date<=addDays(date,4) && (e.endDate??e.date)>=addDays(date,-4)
    assert.deepEqual(slimPlayback.nearby(date).filter(within).map(e=>e.id),dataset.events.filter(within).map(e=>e.id))
    assert.equal(slimPlayback.message(date),fullPlayback.message(date))
    for (const region of Object.values(frame.regions)) {
      for (const g of region.activeGarrisons) {
        if(region.pointOwner==='local' && localCommands.has(g.id) && g.factionId==='kmt') continue
        if(g.id==='g_dh_transition' && date==='1949-09-25' && g.factionId==='cpc') continue
        assert.equal(g.factionId,region.pointOwner,date+' '+g.id)
      }
    }
    const byId = new Map(frame.units.map(u=>[u.unit.id,u]))
    for (const u of frame.units) {
      if (!u.unit.parentUnitId) continue
      const p = byId.get(u.unit.parentUnitId)
      const parent = activeParent(u,p)
      const faction = x=>x.currentFactionId ?? x.unit.factionId
      assert.equal(!!parent,!!(u.active && p?.active && faction(u)===faction(p)),date+u.unit.id)
      if (parent) assert.equal(activeParent(u,{...parent,active:false}),undefined)
    }
    const seen = new Set()
    for (const b of frame.activeStageBattles) {
      const context = date+' '+b.id
      assert.ok(!seen.has(b.id),context)
      seen.add(b.id)
      assert.ok(b.date<=date && date<=b.endDate,context)
      assert.ok([b.x,b.y,b.progress].every(Number.isFinite),context)
      assert.ok(b.progress>=0 && b.progress<=1,context)
    }
    daysChecked++
  }
  assert.equal(store.has(start),false)
  await store.load(start)
  assert.deepEqual(splitFrame(start),state(start))
  console.log('年度资料、跨年战役、慢放边界与全量基准逐日一致')
  console.log('逐日检查从属、标记时段、坐标与动画进度：'+daysChecked+' 天')
  // Check the same active markers across sub-day samples and midnight.
  let segments=0
  for(const {stops} of GUIDES){
    for(const {date} of stops){
      const samples=[0,.25,.5,.75,.999].map(f=>computeWorldState(date,dataset,start,undefined,f))
      samples.push(state(addDays(date,1)))
      for(const [i,frame] of samples.entries()){
        for(const u of frame.units.filter(u=>u.active)){
          assert.ok(Number.isFinite(u.x)&&Number.isFinite(u.y),date+' '+u.unit.id)
        }
        if(!i) continue
        for(const marker of frame.activeStageBattles){
          const prior=samples[i-1].activeStageBattles.find(b=>b.id===marker.id)
          if(!prior) continue
          assert.ok(marker.progress>=prior.progress && marker.progress<=1,date+' '+marker.id)
          if(i===5) assert.ok(marker.progress-prior.progress<.002,date+' 跨日跳帧 '+marker.id)
          segments++
        }
      }
    }
  }
  assert.ok(segments>0)
  console.log('导览日内及跨日动画进度检查',segments,'段')
  // A seek back to the same fractional day must recover positions and progress.
  for (const {stops} of GUIDES) {
    const frameAt = date => {
      const frame = computeWorldState(date,dataset,start,undefined,0.375)
      return [frame.units.filter(u=>u.active).map(u=>[u.unit.id,u.x,u.y,u.currentFactionId]),
        frame.activeStageBattles.map(b=>[b.id,b.progress,b.eliminatedNote])]
    }
    const snapshots = stops.map(s=>frameAt(s.date))
    for (let i=stops.length-1;i>=0;i--) assert.deepEqual(frameAt(stops[i].date),snapshots[i],stops[i].date)
  }
  const defector='hu_huaihai_jiawang_defection'
  for (const day of ['1948-11-06','1948-11-07','1948-11-08','1948-11-06']) {
    const u=unit(day,defector)
    assert.equal(/起义/.test(u.currentName),day>='1948-11-08')
    if(day<'1948-11-08') assert.doesNotMatch(u.currentFullName+u.mission,/起义/)
  }
  const sea = d=>state('1950-'+d).activeStageBattles.filter(b=>b.eventId==='evt_1950_hainan')
  for (const [day,kind,count] of [['03-05','sail',1],['03-06','landing',1],['03-07',null,0],['03-11','landing',1],
    ['03-26','landing',2],['04-16','sail',2],['04-17','landing',2],['04-16','sail',2]]) {
    assert.equal(sea(day).length,count,day)
    assert.ok(sea(day).every(b=>b.kind===kind && b.actors.length===1 && !b.label.includes('海口')))
    assert.equal(new Set(sea(day).map(b=>b.x)).size,count)
  }
  assert.ok(hasCrossing('1947-08-22','cp_maojindu_1947'))
  assert.ok(!hasCrossing('1947-08-23','cp_maojindu_1947'))
  assert.ok(hasCrossing('1950-10-06','cp_jinsha_1950'))
  for (const d of ['1949-08-04','1949-08-05','1949-08-04']) {
    const announced = d.endsWith('04')
    const phase=actionsOn(d,'stage_cg_changsha')[0]
    assert.equal(phase.kind,'peaceful')
    assert.deepEqual(phase.actors,[announced?'cs_kmt_defection':'dj_4ye'])
    assert.equal(phase.label,announced?'长沙通电起义':'长沙和平接管')
    assert.equal(state(d).regions.changsha.pointOwner,announced?'kmt':'cpc')
  }
  assert.equal(unit('1949-09-19','sy_kmt_dongqiwu').currentFactionId,'cpc')
  assert.deepEqual(kindsOn('1949-09-19','stage_sy_peace'),['peaceful'])
  assert.deepEqual(kindsOn('1949-12-09','stage_km_declaration'),['peaceful'])
  assert.deepEqual(kindsOn('1949-12-10','stage_km_declaration'),[])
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
  const menglianggu = dataset.events.find(e => e.id === 'evt_1947_menglianggu')
  const mlgStage = menglianggu.childStages.find(s => s.id === 'stage_mlg_siege')
  assert.ok(mlgStage.targetUnitIds.includes('kmt_74_div'))
  assert.ok(mlgStage.encircledUnitIds.includes('kmt_74_div'))
  assert.equal(dataset.ordersOfBattle.find(o => o.id === 'oob_mlg_kmt_74').formationUnitId, 'kmt_74_div')
  assert.equal(dataset.events.find(e => e.id === 'evt_1948_chengnanzhuang_meeting').regionIds[0], 'chengnanzhuang')
  assert.equal(dataset.events.find(e => e.id === 'evt_1947_dec_meeting').regionIds[0], 'yangjiagou')
  assert.equal(dataset.events.find(e => e.id === 'evt_1948_yellow_river_crossing').regionIds[0], 'chuankou')
  assert.equal(dataset.events.find(e => e.id === 'evt_1949_hengbao').regionIds[0], 'hengbao')
  assert.equal(dataset.events.find(e => e.id === 'evt_1945_chongqing_talks').regionIds[0], 'chongqing')
  assert.equal(dataset.events.find(e => e.id === 'evt_1949_beiping_talks').regionIds[0], 'beiping')
  assert.ok(state('1948-12-06').units.find(u => u.unit.id === 'hu_huaihai_kmt_li').lonLat[1] > 33)
  assert.ok(Math.hypot(...state('1948-10-14').units.find(u => u.unit.id === 'ls_kmt_hou').lonLat.map((n,i)=>n-[120.78,40.96][i])) < 0.2)
  assert.ok(!dataset.events.find(e => e.id === 'evt_1948_pingjin').regionIds.includes('guisui'))
  assert.equal(state('1948-04-30').activeHqs.find(h => h.timeline.id === 'hq_cpc').currentStage.regionId, 'chengnanzhuang')
  assert.equal(dataset.units.find(u => u.id === 'kmt_mahongkui').outcome, 'peaceful')
  assert.equal(dataset.units.find(u => u.id === 'yd_kmt_qu').fullName.includes('第7兵团'), false)
  const flying = state('1945-08-28').characters.find(c => c.character.id === 'mao_zedong')
  assert.equal(flying.moving, false)
  assert.ok(Math.hypot(flying.x - state('1945-08-28').regions.chongqing.x, flying.y - state('1945-08-28').regions.chongqing.y) < 1)
  const railUnit = dataset.units.find(u => (u.keyframes ?? []).some(k => k.railRouteId) && u.activeFrom <= '1948-08-29' && u.activeUntil >= '1948-08-29')
  if (railUnit) {
    const movingRail = state('1948-08-29').units.find(u => u.unit.id === railUnit.id)
    if (movingRail?.moving) assert.ok((movingRail.pathPoints?.length ?? 0) >= 2)
  }
  const railNoon = computeWorldState('1949-04-28', dataset, start, undefined, 0.5).units.find(u => u.unit.id === 'dj_4ye')
  const railDawn = computeWorldState('1949-04-28', dataset, start, undefined, 0).units.find(u => u.unit.id === 'dj_4ye')
  const {railLeg}=await load('engine/railNetwork')
  const route=(start,end,date,lines=dataset.railways)=>railLeg(lines,'rail_jinpu',start,end,date)
  const north=[116.96,33.64],south=[118.8,32.06],bridge=[117.39,32.92]
  for(const date of ['1949-03-24','1949-05-17','1949-06-30','1949-07-01','1949-05-17']){
    const path=route(north,south,date)
    assert.equal(!!path,date==='1949-07-01',date)
    assert.equal(!!route(south,north,date),!!path)
    assert.deepEqual(route(north,bridge,date).segments,['jp_suxian_bengbu'])
  }
  assert.deepEqual(route(south,north,'1949-07-01').coords,route(north,south,'1949-07-01').coords.reverse())
  const partial=structuredClone(jp)
  partial.segments[0].service=[{from:'1949-08-01'}]
  assert.ok(route(north,south,'1949-07-01',[partial]))
  assert.ok(!route([117.2,39.08],north,'1949-07-01',[partial]))
  assert.ok(!route([85,33],south,'1949-07-01'))
  assert.ok(!railLeg(dataset.railways,'rail_zhengtai',[112.55,37.87],[114.49,36.61],'1949-07-01'))
  for(const date of ['1949-04-28','1949-05-10','1949-04-28']){
    const unit=state(date).units.find(u=>u.unit.id==='dj_4ye')
    assert.equal(unit.railMovement.id,'rail_pinghan')
    for(const pts of [unit.trailPoints,unit.pathPoints]){
      assert.ok(pts.every(p=>p.y<=unit.y+0.00001))
      assert.ok(Math.hypot(pts.at(-1).x-unit.x,pts.at(-1).y-unit.y)<0.00001)
    }
  }
  const shortLeg=railLeg(dataset.railways,'rail_longhai',[113.62,34.75],[114.35,34.79],'1948-10-18')
  assert.deepEqual(shortLeg.segments,['lh_zhengzhou_xuzhou'])
  assert.ok(shortLeg.coords.every(([lon])=>lon<115))
  assert.ok(railDawn?.moving && railNoon?.moving)
  assert.ok(Math.hypot((railNoon.x - railDawn.x), (railNoon.y - railDawn.y)) > 0.05)
  assert.equal(computeWorldState('1948-03-14', dataset, start, undefined, 0.8).regions.luoyang.pointOwner, 'cpc')
  assert.ok(state('1948-11-16').activeStageBattles.some(b => b.stageId === 'stage_hh_nian_zhuang'))
  assert.equal(state('1948-11-16').activeStageBattles.find(b => b.stageId === 'stage_hh_nian_zhuang').eliminatedNote, undefined)
  assert.match(state('1948-11-22').activeStageBattles.find(b => b.stageId === 'stage_hh_nian_zhuang').eliminatedNote, /黄百韬/)
  const stageOf = (eventId, stageId) => dataset.events.find(e => e.id === eventId).childStages.find(s => s.id === stageId)
  assert.ok(stageOf('evt_1946_siping_1', 'stage_sp1').unitIds.includes('ne_cpc_early'))
  assert.ok(stageOf('evt_1949_changsha_peace', 'stage_cg_changsha').unitIds.includes('cs_kmt_defection'))
  assert.ok(stageOf('evt_1949_suiyuan_peace', 'stage_sy_peace').unitIds.includes('sy_kmt_dongqiwu'))
  for (const [date,kind] of [['1949-10-23',null],['1949-10-24','sail'],['1949-10-25','landing'],
    ['1949-10-26','engage'],['1949-10-27','engage'],['1949-10-28',null],['1949-10-25','landing']]) {
    const markers=state(date).activeStageBattles.filter(b=>b.eventId==='evt_1949_kinmen')
    assert.deepEqual(markers.map(m=>m.kind),kind?[kind]:[],date)
    if (kind) {
      assert.deepEqual(markers[0].actors,['fz_3ye_10'])
      assert.equal(Boolean(markers[0].eliminatedNote),date==='1949-10-27')
    }
  }
  assert.ok(stageOf('evt_1949_kinmen', 'stage_km_sail').unitIds.includes('fz_3ye_10'))
  assert.equal(state('1949-09-04').regions.xining.pointOwner, 'local')
  assert.equal(state('1949-09-04').regions.xining.activeGarrisons[0].factionId, 'kmt')
  assert.ok(dataset.regions.find(r => r.id === 'chengnanzhuang').sources.length > 0)
  assert.ok(dataset.units.filter(u => u.initialTroopsWan == null).every(u => /未量化|保持空值/.test(u.confidenceNote || '')))
  assert.deepEqual(GUIDES.map(g=>g.stops.length),[8,7,8,7,5,4])
  for (const guide of GUIDES) {
    assert.equal(new Set(guide.stops.map(s=>s.date)).size,guide.stops.length)
    for (const stop of guide.stops) assert.notEqual(stop.title,stop.text)
  }
  const mapAngle = (from, to) => {
    const a = projectLonLat(from), b = projectLonLat(to)
    let deg = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI
    return deg < 0 ? deg + 360 : deg
  }
  const arcCovers = (arc, deg) => {
    let start = arc.startAngle, end = arc.endAngle, value = deg
    if (end < start) end += 360
    if (value < start) value += 360
    return value >= start && value <= end
  }
  const regionLonLat = id => dataset.regions.find(r => r.id === id).lonLat
  const blockArc = (eventId, stageId, arcId) => stageOf(eventId, stageId).arcSegments.find(a => a.id === arcId)
  assert.ok(arcCovers(blockArc('evt_1948_huaihai_stub', 'stage_hh_shuangduiji', 'sdj_south_block'),
    mapAngle(regionLonLat('shuangduiji'), stageOf('evt_1948_huaihai_stub', 'stage_hh_shuangduiji').blockingPointLonLat)))
  assert.ok(arcCovers(blockArc('evt_1948_huaihai_stub', 'stage_hh_nian_zhuang', 'nz_west_block'),
    mapAngle(regionLonLat('nianzhuang'), stageOf('evt_1948_huaihai_stub', 'stage_hh_nian_zhuang').blockingPointLonLat)))
  assert.ok(arcCovers(blockArc('evt_1948_liaoshen', 'stage_ls_jinzhou', 'ls_tashan_block'),
    mapAngle(regionLonLat('jinzhou'), regionLonLat('tashan'))))
  assert.ok(arcCovers(blockArc('evt_1948_pingjin', 'stage_pj_tianjin', 'pj_tj_block'),
    mapAngle(regionLonLat('tianjin'), regionLonLat('tanggu'))))
  assert.deepEqual(stageOf('evt_1948_pingjin', 'stage_pj_tianjin').blockingPointLonLat, regionLonLat('tanggu'))
  assert.ok(state('1949-01-13').regions.tianjin.arcSegments?.some(a => a.id === 'pj_tj_block'))
  assert.deepEqual(state('1949-01-13').regions.tianjin.blockingPoint, projectLonLat(regionLonLat('tanggu')))
  console.log('已验证城点、驻军、大事记、倒拖、战果时序、和平慢放与八天步长播放。')
} finally {
  await server.close()
}
