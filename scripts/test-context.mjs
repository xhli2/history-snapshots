// Temporal data invariants and boundary cases. No network access is required.
import assert from 'node:assert/strict'
import {createServer} from 'vite'

process.env.NODE_ENV='production'
const server=await createServer({server:{middlewareMode:true,watch:null,hmr:false},appType:'custom',configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true}})
try {
  const load=path=>server.ssrLoadModule('/src/'+path)
  const {dataset:d,historicalProvinces,TIMELINE_START:start,TIMELINE_END:end}=await load('data/index.ts')
  const {default:c}=await load('data/historicalContext.json')
  const {placeAt,provinceVisible,governmentsAt,armyLabel,predecessors,railsAt,canTraceRail,segmentVisible}=await load('engine/historicalContext.ts')
  const {computeWorldState,addDays}=await load('engine/timelineEngine.ts')
  const {default:controlRules}=await load('data/control.json')
  const {controlRecord}=await load('engine/control.ts')
  for(const [i,row] of controlRules.records.entries()){
    assert.ok(start<=row.from && row.from<=row.until && row.until<=end)
    assert.ok(d.factions.some(f=>f.id===row.point))
    assert.equal(new URL(row.source).protocol,'https:')
    assert.ok(!controlRules.records.slice(0,i).some(other=>other.region===row.region && other.from<=row.until && other.until>=row.from))
    for(const date of [row.from,row.until]){
      const city=computeWorldState(date,d,start).regions[row.region]
      assert.equal(controlRecord(city,date)?.label,row.label,row.region+' '+date)
    }
  }
  {
    const context=(date,id)=>d.references.control.politicalContext(computeWorldState(date,d,start),id)
    const seats=date=>context(date,'guangzhou').actors.map(a=>a.moves.at(-1)?.region)
    assert.deepEqual(seats('1949-09-30'),['guangzhou'])
    assert.deepEqual(seats('1949-10-01'),['guangzhou','beiping'])
    assert.deepEqual(seats('1949-10-13'),['chongqing','beiping'])
    assert.deepEqual(seats('1949-09-30'),['guangzhou'])
    assert.equal(context('1949-02-02','guangzhou').actors[0].offices.length,0)
    assert.equal(context('1949-02-03','guangzhou').actors[0].offices[0].name,'教育部')
    assert.deepEqual(seats('1949-02-03'),['nanjing'])
    assert.equal(context('1949-09-26','dihua').past[0].date,'1949-09-25')
    assert.equal(context('1949-09-24','dihua').past.length,0)
    assert.equal(context('1950-02-20','kunming').past[0].date,'1949-12-09')
    for(const o of controlRules.offices){
      assert.ok(d.regions.some(r=>r.id===o.region))
      assert.ok(c.polities.some(g=>g.id===o.polity && g.from<=o.date && o.date<=g.until))
      assert.equal(new URL(o.source).protocol,'https:')
    }
  }
  for(const seat of controlRules.seats){
    assert.ok(c.polities.some(p=>p.id===seat.id))
    assert.ok(!!seat.timeline!==!!seat.region)
    if(seat.region)assert.ok(d.regions.some(r=>r.id===seat.region))
  }
  for(const {a,b,from,until} of controlRules.contacts){
    assert.ok(a!==b && a in controlRules.sides && b in controlRules.sides)
    assert.ok(start<=from && from<=until && until<=end)
  }
  assert.deepEqual(c.coverage,{from:start,until:end})
  const {historicalSheets:sheets}=await load('data/index.ts')
  const {fitLand,sheetAt,divisionsAt}=await load('engine/atlas.ts')
  const {projectLonLat,DEFAULT_CHINA_PROJECTION:view}=await load('engine/geoProjection.ts')
  const {currentEra}=await load('data/index.ts')
  const {createEra}=await load('engine/era.ts')
  assert.throws(()=>currentEra.state('1840-01-01'),RangeError)
  assert.throws(()=>currentEra.state(addDays(end,1)),RangeError)
  const input={from:'1840-01-01',until:'1840-12-31',dataset:d,sheets,loaders:{}}
  assert.throws(()=>createEra(input),/底图/)
  assert.throws(()=>createEra({...input,sheets:[{from:input.from,until:input.until}]}),/事件或部队/)
  assert.equal(sheetAt(sheets,'1840-01-01'),undefined)
  assert.equal(sheets[0].from,start)
  assert.equal(sheets.at(-1).until,end)
  for(const [i,sheet] of sheets.entries()){
    if(i)assert.equal(sheet.from,addDays(sheets[i-1].until,1))
    assert.equal(sheetAt(sheets,sheet.until),sheet)
    for(const id of sheet.sources)assert.ok(c.sources[id],id)
    const ids=sheet.divisions.features.filter(f=>f.properties.layer==='province_hist').map(f=>f.properties.divisionId)
    for(const id of ids)assert.ok(historicalProvinces.some(h=>h.id===id),id)
    for(const id of sheet.retire)assert.ok(ids.includes(id),id)
    // Geometry can be cached for one sheet only when all date gates agree.
    for(const row of c.provinceLabels){
      for(const date of [row.from,row.until && addDays(row.until,1)]){
        if(date && date>sheet.from && date<=sheet.until)
          assert.deepEqual(divisionsAt(sheet,date),divisionsAt(sheet,sheet.from),'需在边界变化日拆分底图')
      }
    }
  }
  const checkFit=land=>{
    const {zoom,pan}=fitLand(land)
    assert.ok(zoom>0 && zoom<=1)
    function check(p){
      if(typeof p[0]!=='number')return p.forEach(check)
      const pt=projectLonLat(p)
      assert.ok(Math.abs((pt.x-view.width/2)*zoom+pan.x)<=view.width/2-19)
      assert.ok(Math.abs((pt.y-view.height/2)*zoom+pan.y)<=view.height/2-19)
    }
    for(const f of land.features)if(f.geometry.type.endsWith('Polygon'))check(f.geometry.coordinates)
  }
  const {computeVoronoiCells}=await load('engine/voronoi.ts')
  const outer=[{id:'nw',x:-70,y:-30,maxRadius:15},{id:'se',x:1200,y:910,maxRadius:20}]
  for(const cell of computeVoronoiCells(outer,view.width,view.height)){
    const site=outer.find(s=>s.id===cell.id)
    assert.equal(cell.polygon.length,24)
    for(const p of cell.polygon)assert.ok(Math.abs(Math.hypot(p.x-site.x,p.y-site.y)-site.maxRadius)<1e-6)
  }
  for(const sheet of sheets){
    assert.equal(sheet.land.features.length,1)
    const [mask]=sheet.land.features
    assert.equal(mask.properties.layer,'outline')
    assert.ok(mask.geometry.coordinates.every(poly=>poly.length===1),'合并轮廓有内部拼缝')
  }
  checkFit(sheets[0].land)
  // Synthetic extent beyond the current SVG on all four sides, not a historical claim.
  checkFit({features:[{geometry:{type:'Polygon',coordinates:[[[52,63],[150,63],[150,0],[52,0],[52,63]]]}}]})
  const valid=value=>assert.equal(new Date(value).toISOString().slice(0,10),value)
  const unique=rows=>assert.equal(new Set(rows).size,rows.length,rows.join(','))
  const groups=[c.polities,c.institutions,c.provinceLabels,c.administration]
  for(const rows of groups){
    const last=new Map()
    for(const row of rows){
      const from=row.from??start, until=row.until??end, id=row.id??row.region
      valid(from);valid(until)
      assert.ok(from<=until && (last.get(id)??'')<from,'重叠或未排序 '+id)
      last.set(id,until)
    }
  }
  for(const item of [...groups.flat(),...c.railwayEvidence,...c.successions]){
    const ref=c.sources[item.source]
    assert.ok(ref?.[0] && new URL(ref[1]).protocol==='https:',item.source)
  }
  for(const i of c.institutions){
    assert.ok(c.polities.some(g=>g.id===i.polity && g.from<=i.from && g.until>=i.until))
    assert.ok(d.hqTimelines.some(h=>h.id===i.id))
  }
  for(const r of c.administration)assert.ok(d.regions.some(x=>x.id===r.region))
  for(const x of c.provinceLabels){
    assert.ok(historicalProvinces.some(p=>p.id===x.id))
    assert.ok(provinceVisible(x.id,x.from??start))
    assert.ok(provinceVisible(x.id,x.until??end))
    if(x.from)assert.ok(!provinceVisible(x.id,addDays(x.from,-1)))
    if(x.until)assert.ok(!provinceVisible(x.id,addDays(x.until,1)))
  }
  for(const r of d.regions){
    let prior=''
    for(const n of r.names??[]){
      valid(n.date)
      assert.ok(n.date>prior && n.short && n.full && n.source.startsWith('https://'))
      prior=n.date
    }
  }
  const sample={...d.regions[0],names:[{date:'1900-01-01',short:'甲'},{date:'1910-01-01',short:'乙'}]}
  for(const [date,label] of [['1900-01-01','甲'],['1910-01-01','乙'],['1909-12-31','甲']])
    assert.equal(placeAt(sample,date).historicalShortName,label)
  assert.deepEqual(governmentsAt('1840-01-01'),[])
  assert.deepEqual(governmentsAt('1949-09-30').map(g=>g.id),['roc'])
  assert.deepEqual(governmentsAt('1949-10-01').map(g=>g.id),['roc','prc'])
  for(const date of ['1949-09-26','1949-09-27','1949-09-26']){
    const state=computeWorldState(date,d,start)
    const hq=state.activeHqs.find(h=>h.timeline.id==='hq_cpc')
    assert.equal(hq.currentStage.locationLabel,state.regions.beiping.region.historicalShortName)
    assert.equal(state.regions.shenyang.region.historicalProvince,'东北行政区直辖市')
  }
  unique(c.successions.map(x=>x.fromId+'/'+x.toId))
  for(const e of c.successions){
    const to=d.formations.find(f=>f.id===e.toId)
    assert.ok(to,e.toId)
    const before=addDays(to.validFrom,-1)
    assert.equal(predecessors(e.toId,before,d.formations).length,0)
    assert.ok(predecessors(e.toId,to.validFrom,d.formations).some(f=>f.id===e.fromId && f.validUntil===before))
    assert.equal(armyLabel(e.toId,to.validFrom,d.formations),e.after)
    assert.equal(armyLabel(e.toId,before,d.formations),e.before)
  }
  assert.equal(armyLabel('fm_cpc_4ye','1947-01-01',d.formations),'东北民主联军')
  assert.equal(canTraceRail(d.railways,'rail_jiaoji','1904-05-31'),false)
  assert.equal(canTraceRail(d.railways,'rail_jiaoji','1904-06-01'),true)
  assert.equal(canTraceRail(d.railways,'rail_yuehan','1936-12-31'),false)
  assert.equal(canTraceRail(d.railways,'rail_yuehan','1937-01-01'),true)
  const segments=d.railways.flatMap(l=>l.segments)
  unique(segments.map(s=>s.id))
  unique(c.railwayEvidence.map(e=>e.line))
  for(const e of c.railwayEvidence){
    assert.ok(d.railways.some(l=>l.id===e.line))
    if(e.alternate) assert.ok(c.sources[e.alternate] && e.note)
    assert.match(e.opened,/^\d{4}(-\d\d){0,2}$/)
    valid((e.opened+'-01-01').slice(0,10))
  }
  for(const s of segments){
    let last=''
    for(const period of s.service??[]){
      valid(period.from);valid(period.until)
      assert.ok(period.from>last && period.until>=period.from && c.sources[period.source],s.id)
      last=period.until
    }
  }
  for(const id of c.corridors)assert.ok(segments.some(s=>s.id===id))
  assert.equal(railsAt(d.railways,'1840-01-01').length,0)
  assert.equal(railsAt(d.railways,start).length,d.railways.length)
  assert.equal(canTraceRail(d.railways,'rail_zhengtai',start),false)
  assert.equal(canTraceRail(d.railways,'rail_huning','1908-03-10'),false)
  assert.equal(canTraceRail(d.railways,'rail_huning','1908-04-01'),true)
  const gap={...segments[0],service:[{from:'1946-01-01',until:'1946-02-01'},{from:'1946-03-01',until:end}]}
  for(const date of ['1946-02-01','1946-02-02','1946-03-01','1946-02-10'])
    assert.equal(segmentVisible('test',gap,date),date==='1946-02-01'||date==='1946-03-01')
  {
    // A synthetic sandbox deliberately reuses a city ID, never real 1840 content.
    const {createHistory}=await load('engine/historicalContext.ts')
    const {createControl}=await load('engine/control.ts')
    const {createNavigation,progressKey}=await load('engine/navigation.ts')
    const coverage={from:input.from,until:input.until}
    const history=createHistory({coverage,sources:{},administration:[],provinceLabels:[],polities:[],
      institutions:[],successions:[],railwayEvidence:[],baselineRailways:[],corridors:[]})
    const control=createControl({sides:{neutral:'待核'},records:[],seats:[],contacts:[]},history)
    const emptyGeo={type:'FeatureCollection',features:[]}
    const blankSheets=[{...coverage,land:emptyGeo,divisions:emptyGeo,retire:[],sources:[]}]
    const city={...d.regions.find(r=>r.id==='beiping'),name:'测试城',historicalName:'测试城',
      historicalShortName:'测试城',names:[],initialPointOwner:'neutral',initialSurfaceOwner:'neutral'}
    const blank={references:{history,control,sheets:blankSheets,provinces:[]},
      regions:[city],units:[],characters:[],hqTimelines:[],railways:[],events:[],formations:[],
      garrisons:[],ordersOfBattle:[],campaignSnapshots:[],forceBalance:[],factions:[],terrain:{}}
    const fixture={...coverage,dataset:blank,sheets:blankSheets,loaders:{1840:async()=>({default:{}})}}
    assert.throws(()=>createEra({...fixture,loaders:{1945:async()=>({default:{}})}}),/分片/)
    assert.throws(()=>createEra({...fixture,dataset:{...blank,formations:d.formations}}),/编制/)
    assert.throws(()=>createEra({...fixture,dataset:{...blank,garrisons:d.garrisons}}),/驻军/)
    const early=createEra(fixture)
    const earlyNav=createNavigation(early)
    const sample='1949-10-01'
    await currentEra.years.load(sample)
    const before=currentEra.state(sample)
    assert.equal(before.regions.beiping.region.historicalShortName,'北京')
    assert.equal(before.references.control.governmentSeats(before).length,2)
    assert.equal(early.years.has(sample),false)
    assert.throws(()=>early.years.read(sample),RangeError)
    assert.throws(()=>early.years.load('1840-02-31'),RangeError)
    assert.notEqual(earlyNav.progressKey,progressKey)
    assert.deepEqual(earlyNav.initialDestination('?event=huaihai&stop=2&date='+sample,sample),
      {kind:'date',id:'',date:input.from})
    assert.equal(earlyNav.lookup('测试城',input.from)[0].title,'测试城')
    assert.equal(earlyNav.lookup('淮海战役',input.from).length,0)
    await early.years.load(input.from)
    assert.equal(createEra(fixture).years.has(input.from),false)
    const frame=early.state(input.from)
    assert.equal(frame.dayIndex,0)
    assert.equal(frame.regions.beiping.region.historicalShortName,'测试城')
    assert.equal(frame.regions.beiping.activeGarrisons.length,0)
    assert.equal(frame.references.control.governmentSeats(frame).length,0)
    assert.equal(frame.references.history.governmentsAt(input.from).length,0)
    assert.equal(history.railsAt(d.railways,input.from).length,0)
    assert.equal(frame.units.length+frame.activeHqs.length+frame.activeEvents.length,0)
    const {StrategyMap}=await load('components/StrategyMap.tsx')
    const {createElement}=await import('react')
    const {renderToStaticMarkup}=await import('react-dom/server')
    const html=renderToStaticMarkup(createElement(StrategyMap,{
      worldState:frame,camera:{current:null},destination:{kind:'date',id:'',date:input.from},
      geoJsonModern:emptyGeo,factions:[],terrain:{rivers:[],mountains:[]},placeNameMode:'historical',
      layers:{zones:true,military:true,governmentSeats:true,transport:true,voronoi:true,historicalProvinces:true}
    }))
    assert.match(html,/data-city="beiping"/)
    assert.doesNotMatch(html,/1945至1951| data-government=|中共中央|国民政府|东北政区|津浦铁路|淮海战役/)
    assert.deepEqual(currentEra.state(sample),before)
    console.log('年代往返核查通过 · 独立缓存、同 ID 城点、政权、铁路、部队与分享链接')
  }
  console.log('跨期核查通过 · 政权、机构、地名、行政区、改编链、铁路分段与倒拖')
} finally {await server.close()}
