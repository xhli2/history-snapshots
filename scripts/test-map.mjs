import {createServer} from 'vite'
import {createElement} from 'react'
process.env.NODE_ENV='production'
const {renderToStaticMarkup}=await import('react-dom/server')
import assert from 'node:assert/strict'
const server=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom',configFile:false,logLevel:'error'})
try{
 const {dataset,TIMELINE_START,chinaGeoJson1947,chinaGeoJsonModern,historicalProvinces}=await server.ssrLoadModule('/src/data/index.ts')
 const {CampaignStrength}=await server.ssrLoadModule('/src/components/CampaignStrength.tsx')
 const {Reading}=await server.ssrLoadModule('/src/components/Story.tsx')
 const strength=(id,date,reviewId='',snapshots=dataset.campaignSnapshots)=>{
   const event=dataset.events.find(e=>e.id===id)
   return renderToStaticMarkup(createElement(Reading.Provider,{value:{reviewId}},createElement(CampaignStrength,{event,date,snapshots})))
 }
 const hh='evt_1948_huaihai_stub'
 for(const review of ['',hh,'evt_1948_liaoshen','']){
   const html=strength(hh,'1948-11-06',review)
   assert.equal(html.includes('以少胜多'),review===hh)
   assert.equal(html.includes('60 万'),review===hh)
 }
 assert.match(strength(hh,'1949-01-10'),/1 ∶ 1\.3/)
 const ls=strength('evt_1948_liaoshen','1948-11-02')
 assert.match(ls,/103 万/)
 assert.doesNotMatch(ls,/以少胜多/)
 const post=dataset.campaignSnapshots.find(s=>s.id==='snap_hh_post')
 assert.match(strength(hh,post.date,'',[{...post,cpc:{...post.cpc,engagedWan:null}}]),/暂缺可靠统计/)
 assert.doesNotMatch(strength(hh,post.date,'',[{...post,comparison:undefined}]),/strength-estimate/)
 const {computeWorldState}=await server.ssrLoadModule('/src/engine/timelineEngine.ts')
 const {StrategyMap}=await server.ssrLoadModule('/src/components/StrategyMap.tsx')
 const {SupportFlow,SupportRecord}=await server.ssrLoadModule('/src/components/SupportFlow.tsx')
 const {supportFor}=await server.ssrLoadModule('/src/engine/life.ts')
 const draw=(date,zoom,policy=true,focus='evt_1948_huaihai_stub')=>{
  const worldState=computeWorldState(date,dataset,TIMELINE_START)
  return renderToStaticMarkup(createElement(StrategyMap,{worldState,camera:{current:null},restoredCamera:{zoom,pan:{x:0,y:0}},destination:{kind:'date',id:'',date},
   factions:dataset.factions,geoJsonModern:chinaGeoJsonModern,geoJson1947:chinaGeoJson1947,historicalProvinces,railways:dataset.railways,terrain:dataset.terrain,placeNameMode:'historical',
   layers:{policy,military:true,zones:true,transport:true,terrain:true,voronoi:true,historicalProvinces:true},focusedCampaign:dataset.events.find(e=>e.id===focus)??null}))
 }
 const west=draw('1948-11-06',2.8,true,null)
 assert.ok(west.includes('data-city-name="xining"') && west.includes('data-garrison="xining"'))
 assert.ok(!draw('1949-09-05',2.8,true,null).includes('data-garrison="xining"'))
 for(const [day,locked] of [['08',true],['14',false],['09',true]]) {
   const html=draw('1948-03-'+day,4.4,true,'evt_1948_luoyang')
   const legend=html.match(/class="map-action-date">([^<]+)/)?.[1]
   assert.ok(legend && legend.includes('1948-03-08'))
   assert.equal(legend.includes('1948-03-14'),!locked)
 }
 for(const z of [1,1.45,1.69,2.6,2.8,4,4.2,6]){
  const html=draw('1948-11-16',z)
  const count=html.match(/data-rear=/g)?.length??0
  assert.equal(count,z>=1.45&&z<=4.2?2:0)
  assert.ok(html.includes('查看') && html.includes('淮海支前'))
  if(count)assert.ok(html.includes('双向运输')&&html.includes('非具体线路'))
  if(z===2.6 || z===2.8 || z===4.2) assert.ok(html.includes('data-topic="logistics"'),String(z))
 }
 for(const args of [['1948-11-05',2.6],['1949-01-11',2.6],['1948-12-01',2.6,true,'evt_1948_pingjin'],['1948-12-01',2.6,false]]) assert.ok(!draw(...args).includes('data-rear='))
 for(const date of ['1948-11-15','1948-11-16']){
  const plan=supportFor(computeWorldState(date,dataset,TIMELINE_START).activeEvents,date)
  const card=renderToStaticMarkup(createElement(SupportFlow,{plan,date,playing:false,open:true}))
  assert.equal(card.includes('宿县与津浦线'),date==='1948-11-16')
  assert.ok(card.includes('8s'))
 }
 for(const date of ['1948-11-06','1948-11-16','1949-01-10','1949-01-09']){
   const record=renderToStaticMarkup(createElement(SupportRecord,{date}))
   assert.equal(record.includes('543 万人'),date==='1949-01-10')
   assert.equal(record.includes('江苏省档案馆'),date==='1949-01-10')
   assert.equal(record.includes('宿县与津浦线'),date>='1948-11-16')
 }
 console.log('支前渲染通过：8 档缩放、4 项隐藏条件、宿县日期锁与暂停示意。')
}finally{await server.close()}
