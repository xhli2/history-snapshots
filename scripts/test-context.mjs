// Temporal data invariants and boundary cases. No network access is required.
import assert from 'node:assert/strict'
import {createServer} from 'vite'

const server=await createServer({server:{middlewareMode:true,watch:null,hmr:false},appType:'custom',configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true}})
try {
  const load=path=>server.ssrLoadModule('/src/'+path)
  const {dataset:d,historicalProvinces,TIMELINE_START:start,TIMELINE_END:end}=await load('data/index.ts')
  const {default:c}=await load('data/historicalContext.json')
  const {placeAt,provinceVisible,governmentsAt,armyLabel,predecessors,railsAt,canTraceRail,segmentVisible}=await load('engine/historicalContext.ts')
  const {computeWorldState,addDays}=await load('engine/timelineEngine.ts')
  assert.deepEqual(c.coverage,{from:start,until:end})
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
    assert.ok(provinceVisible(x.id,x.until))
    assert.ok(!provinceVisible(x.id,addDays(x.until,1)))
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
  console.log('跨期核查通过 · 政权、机构、地名、行政区、改编链、铁路分段与倒拖')
} finally {await server.close()}
