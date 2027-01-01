import {createServer} from 'vite'
import {createElement} from 'react'
process.env.NODE_ENV='production'
const {renderToStaticMarkup}=await import('react-dom/server')
import assert from 'node:assert/strict'
const server=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom',configFile:false,logLevel:'error'})
try{
 const {dataset,TIMELINE_START,chinaGeoJsonModern}=await server.ssrLoadModule('/src/data/index.ts')
 const {validateVisit,restoreLayers,eras}=await server.ssrLoadModule('/src/engine/eraVisit.ts')
 for(const row of eras){
   const query=row.start.includes('era=')?row.start+'&date='+row.years.slice(0,4):row.start
   const visit={query,zoom:2.8,layers:{road:false,war:'false',extra:true}}
   for(const other of eras)assert.equal(validateVisit(other.id,visit)?.query,other===row?query:undefined)
   assert.deepEqual(restoreLayers({road:true,war:true},visit),{road:false,war:true})
   assert.equal(validateVisit(row.id,{...visit,zoom:99})?.zoom,undefined)
   assert.equal(validateVisit(row.id,{...visit,query:'https://example.com/'}),undefined)
 }
 const {lookupPeriod,validSelection,chapters,ruler}=await server.ssrLoadModule('/src/engine/overview.ts')
 const {default:Overview}=await server.ssrLoadModule('/src/components/Overview.tsx')
 const overview=initial=>renderToStaticMarkup(createElement(Overview,{initial}))
 for(const invalid of ['1839','1952','1900-02-29','1840-00','1948-04-31','x'])assert.equal(validSelection(invalid),false)
 for(const c of chapters)for(const p of c.points){
   assert.ok(validSelection(p.date))
   assert.ok(lookupPeriod(p.date).matches.includes(p))
   assert.equal(lookupPeriod(p.day).chapter,c)
   if(!c.daily)assert.ok(overview(p.date).includes(p.href.replace('&','&amp;')))
 }
 for(const year of ['1871','1888','1900','1944','1951-11-02'])assert.equal(lookupPeriod(year).chapter,undefined)
 assert.equal(lookupPeriod('1900').before.date,'1897-05-27')
 assert.equal(lookupPeriod('1900').after.date,'1937-08-28')
 assert.equal(lookupPeriod('1860').chapter.title,'内外战事与洋务')
 assert.equal(lookupPeriod('1860').matches.length,7)
 assert.match(overview('1900'),/资料空档/)
 assert.doesNotMatch(overview('1900'),/南京条约|惠通桥|淮海战役|大鑫钢铁厂/)
 assert.deepEqual(lookupPeriod('1945').daily,{from:'1945-08-01',until:'1945-12-31'})
 assert.equal(lookupPeriod('1951').daily.until,'1951-11-01')
 for(const year of ['1840','1900','1948','1951'])for(let level=0;level<4;level++){
   const axis=ruler(year+'-02-28',level)
   for(let i=0;i<axis.count;i++){
     const date=axis.at(i)
     assert.ok(validSelection(date),date)
     assert.equal(ruler(date,level).index,i)
   }
 }
 assert.equal(ruler('1900-02',3).count,28)
 assert.equal(ruler('1948-02',3).count,29)
 console.log('百年通览 · 站点链接、资料空档、首尾日期与四档刻度通过')
 {
   const {PlaceHistory}=await server.ssrLoadModule('/src/components/PlaceHistory.tsx')
   const cityAt=(place,day)=>renderToStaticMarkup(createElement(PlaceHistory,{place,day}))
   assert.match(cityAt('上海','1843-11-17'),/上海正式开埠/)
   assert.doesNotMatch(cityAt('上海','1843-11-17'),/租地|上海战役|1949|1937|回收/)
   assert.match(cityAt('shanghai','1949-05-12'),/上海战役/)
   assert.doesNotMatch(cityAt('chongqing','1938-02-09'),/1945|重庆谈判|重庆解放|更名/)
   assert.match(cityAt('重庆','1938-02-09'),/设备抵达重庆/)
   for(const name of ['下关','马关','汉阳','武汉','wuhan','江宁','nanjing'])assert.doesNotMatch(cityAt(name,'1951-01-01'),/<a /)
   const {geometryDate,divisionsAt,sheetAt}=await server.ssrLoadModule('/src/engine/atlas.ts')
   const {placeAt}=await server.ssrLoadModule('/src/engine/historicalContext.ts')
   const beiping=dataset.regions.find(r=>r.id==='beiping')
   assert.equal(placeAt(beiping,'1949-09-26').historicalShortName,'北平')
   assert.equal(placeAt(beiping,'1949-09-27').historicalShortName,'北京')
   assert.doesNotMatch(placeAt(beiping,'1949-09-27').historicalProvince,/北平/)
   for(const [date,total] of [['1949-04-20',9],['1949-04-21',4],['1951-01-01',4],['1949-04-20',9]]){
     const sheet=sheetAt(dataset.references.sheets,date)
     const rows=divisionsAt(sheet,date)
     assert.equal(rows.length,total)
     assert.ok(rows.every(r=>r.properties.layer==='province_hist'))
     assert.equal(rows.some(r=>r.properties.divisionId==='hp_songjiang'),total===9)
   }
   const demo={...dataset.references.sheets[0],lines:[{id:'hp_rehe',from:'1946-02-01',until:'1946-02-28'}]}
   assert.equal(geometryDate(demo,'1946-03-09','1945-08-01'),'1946-03-01')
   assert.equal(divisionsAt(demo,'1946-02-20',()=>false).length,1)
   assert.equal(divisionsAt(demo,'1946-03-01').length,0)
   console.log('地点时间锁、同名隔离与分期省界回退通过')
 }
 const {default:Migration}=await server.ssrLoadModule('/src/components/Migration.tsx')
 const migration=await server.ssrLoadModule('/src/data/migration.ts')
 const migrationHtml=(initial,initialZoom=1)=>renderToStaticMarkup(createElement(Migration,{initial,initialZoom}))
 const migrationAt=day=>migrationHtml(migration.indexAt(day))
 assert.equal(migration.stops.length,14)
 for(const [i,s] of migration.stops.entries()){
   assert.equal(migration.indexAt(s.date),i)
   assert.equal(migration.indexAt(migration.dates[i]),i)
   if(i)assert.ok(migration.dates[i-1]<migration.dates[i])
   for(const zoom of [1,1.4,2,2.8]){
     const html=migrationHtml(i,zoom)
     assert.ok(html.includes(s.title))
     assert.doesNotMatch(html,/NaN|undefined|淮海战役|南京条约/)
     for(const later of migration.stops.slice(i+1))assert.ok(!html.includes(later.title),later.title)
   }
 }
 assert.doesNotMatch(migrationAt('1938-04-28'),/西南联大开课/)
 assert.doesNotMatch(migrationAt('1938-08-30'),/data-road=/)
 for(const [day,status] of [['1942-05-05','cut'],['1942-05-04','reopen'],['1940-10-17','embargo'],['1940-07-30','open']]){
   assert.ok(migrationAt(day).includes('data-road="'+status+'"'))
 }
 console.log('战时迁移 · 14 站四档缩放、阶段解锁与通道回退通过')
 const {default:Coast,startIndex}=await server.ssrLoadModule('/src/components/Coast1840.tsx')
 const {coast,scenes,events:coastalEvents,ports,portStatus}=await server.ssrLoadModule('/src/data/coast1840.ts')
 const {NortheastReview}=await server.ssrLoadModule('/src/components/NortheastReview.tsx')
 const northeastAt=day=>renderToStaticMarkup(createElement(NortheastReview,{day}))
 assert.doesNotMatch(northeastAt('1858-05-27'),/瑷珲|条约列为共管/)
 assert.match(northeastAt('1858-05-28'),/条约列为共管/)
 assert.match(northeastAt('1860-11-14'),/条约划归俄国/)
 assert.match(northeastAt('1861-06-28'),/勘分东界约记/)
 const {UnitHistory}=await server.ssrLoadModule('/src/components/UnitHistory.tsx')
 const unit=dataset.units.find(u=>u.id==='tb_cpc_18jun')
 const {splitEvents}=await import('./event-packs.mjs')
 const {catalog}=splitEvents(dataset.events)
 assert.ok(catalog.find(e=>e.id==='evt_1951_tibet_peace').childStages[0].unitIds.includes(unit.id))
 const armyAt=date=>renderToStaticMarkup(createElement(UnitHistory,{date,state:{unit,active:true},navigate:()=>{}}))
 assert.doesNotMatch(armyAt('1950-02-15'),/昌都战役|十七条协议/)
 assert.match(armyAt('1951-04-29'),/在京谈判/)
 assert.doesNotMatch(armyAt('1951-05-22'),/十七条协议|尚无明确绑定/)
 assert.match(armyAt('1951-05-23'),/十七条协议/)
 const coastHtml=(initial,initialScale=1,initialLayers)=>renderToStaticMarkup(createElement(Coast,{initial,initialScale,initialLayers}))
 const mapOnly=html=>html.split('<section class="sea">')[1].split('</section>')[0]
 const hidden={war:false,rights:false,institutions:false,transport:false,provinces:false}
 for(const scale of [1,1.4,2,2.8]){
   for(const i of [1,3,9,15,18,25]){
     const html=coastHtml(i,scale,hidden)
     const map=mapOnly(html)
     assert.doesNotMatch(map,/data-phase=|data-opening=|data-port=|data-disputed=|data-water="canal"|>直隶<|class="advance"|class="defend"|fill="url\(#hk\)"|此前行动|金圈 本站|条约五口|运河示意/)
     assert.ok(html.includes(scenes[i].title))
     assert.equal(map.match(/viewBox="[^"]+"/)[0],mapOnly(coastHtml(i,scale)).match(/viewBox="[^"]+"/)[0])
   }
 }
 assert.match(mapOnly(coastHtml(9,1,{war:false})),/data-port=/)
 assert.match(mapOnly(coastHtml(9,1,{rights:false})),/class="advance"/)
 assert.equal(startIndex('?era=1840&date=1842-08-28'),8)
 assert.equal(startIndex('?date=1949-10-01&event=huaihai'),0)
 assert.ok(!coast.state('1842-08-28').appliedEventIds.includes('coast-1842-08-29'))
 assert.ok(!coast.state('1841-01-25').appliedEventIds.includes('coast-1841-01-26'))
 for(const [index,scene] of scenes.entries()){
   const evt=coastalEvents[index]
   assert.equal(startIndex('?date='+scene.date),index)
   assert.ok(evt.sources.length && evt.sources.every(s=>s.url.startsWith('https://')))
   assert.equal(evt.datePrecision,scene.date.length===4?'year':scene.date.length===7?'month':'day')
   assert.equal(coast.state(evt.date).activeEvents[0].id,evt.id)
   assert.equal(coast.state(evt.date).regions[scene.site].troopsWan,null)
   const html=coastHtml(index)
   assert.ok(html.includes(scene.title))
   if(scene.date<'1845-11-29')assert.doesNotMatch(html,/上海租地章程|data-template="rights"/)
   else if(scene.date==='1845-11-29')assert.match(html,/data-template="rights"/)
   if(scene.economy){
     assert.equal(html.includes('data-supply="ore"'),scene.economy!=='prepare')
     assert.equal(html.includes('data-schedule="1895"'),scene.economy==='obligation')
     if(index<scenes.length-1)assert.doesNotMatch(html,/中国通商银行|350 万两/)
     if(scene.economy==='prepare'||scene.economy==='smelt')assert.doesNotMatch(html,/马关|库平银/)
     assert.doesNotMatch(mapOnly(coastHtml(index,1,{economy:false})),/大冶|马关|data-supply|英军进攻方向/)
   }else if(scene.link){
     assert.match(html,/data-network=/)
     assert.ok(html.includes('data-network="'+scene.link.state+'"'))
     assert.doesNotMatch(mapOnly(coastHtml(index,1,{network:false})),/data-network=|data-section=|data-phase=|此前行动/)
     const count=scene.link.state==='full'?2:['partial','closed'].includes(scene.link.state)?1:0
     for(const scale of [1,1.4,2,2.8])assert.equal((coastHtml(index,scale).match(/data-section=/g)||[]).length,count)
     for(const future of scenes.slice(index+1))assert.ok(!html.includes(future.title),future.title)
   }else if(!scene.change)assert.doesNotMatch(html,/江海关新制|船政学堂|万年清|data-phase=/)
   else {
     assert.doesNotMatch(html,/此前行动|英军进攻方向|data-opening=|data-port=/)
     const schoolVisible=evt.date>='1867-01-31'
     assert.equal(html.includes('data-institution-count="2"'),schoolVisible)
     const expanded=coastHtml(index,2)
     assert.equal((expanded.match(/data-phase=/g)||[]).length,1+Number(evt.date>='1866-07-14')+Number(schoolVisible))
     if(scene.change.id==='silk-mill'){
       // Shanghai is outside the Xiqiao close-up. At full extent Fuzhou groups two marks.
       assert.equal((html.match(/data-phase=/g)||[]).length,3)
       assert.match(expanded,/继昌隆缫丝厂 · 开办/)
       assert.doesNotMatch(mapOnly(expanded),/江海关新制/)
     }
     assert.ok(!expanded.includes('data-institution-count'))
     assert.ok(html.includes('data-phase="'+scene.change.phase+'"'))
     if(evt.date<'1867-12-31')assert.doesNotMatch(html,/学堂迁往马尾|船政学堂/)
     if(evt.date<'1869-06-10')assert.doesNotMatch(html,/万年清/)
   }
   if(scene.trade){
     assert.doesNotMatch(html,/此前行动|英军进攻方向/)
     const opened=['1843-07-27','1843-11-02','1843-11-17','1844-01-01'].filter(d=>d<=evt.date)
     assert.equal((html.match(/data-opening=/g)||[]).length,opened.length)
     assert.equal(html.includes('data-disputed="福州"'),evt.date>='1844-07-03')
     for(const later of scenes.slice(index+1))assert.ok(!html.includes(later.title),later.title)
   }
   assert.doesNotMatch(html,/中共中央|津浦铁路|淮海战役|北平/)
   if(scene.date<'1841-01-26')assert.ok(!html.includes('fill="url(#hk)"'))
   if(scene.date<'1842-08-29')assert.ok(!/南京条约|条约五口|通商口岸|data-port=/.test(html))
   else if(!scene.front && !scene.trade && !scene.change && !scene.link && !scene.economy)for(const port of ports)assert.ok(html.includes('data-port="'+port+'"'))
 }
 assert.ok(!coastHtml(0).includes('data-port='))
 assert.ok(coastHtml(0).includes('朝鲜半岛'))
 assert.ok(coastHtml(0).includes('未绘国界'))
 assert.equal(coast.sheets[0].land.features[0].properties.layer,'physical')
 for(const scale of [1,1.4,2,2.8]){
   const end=coastHtml(9,scale)
   for(const name of ['上海','吴淞口','江宁','镇江'])assert.ok(end.includes('>'+name+'</text>'),name+scale)
   assert.ok(end.includes('clip-path="url(#offshore)"'))
   assert.ok(end.indexOf('第 10 站')<end.indexOf('class="coast-scroll"'))
   assert.ok(coastHtml(6,scale).includes('>镇海</text>'))
   assert.ok(coastHtml(8,scale).includes('>京杭大运河</text>'))
   assert.ok(coastHtml(4,scale).includes('data-water="pearl"'))
   assert.ok(!end.includes('NaN'))
 }
 assert.ok(!coastHtml(9,1.4).includes('>清朝</text>'))
 // The physical coastline puts this label west of the fleet, inside the 200% view.
 const local=coastHtml(9,2)
 const [left,top,width,height]=local.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number)
 const [,x,y]=local.match(/<text x="([\d.]+)" y="([\d.]+)">黄　海<\/text>/).map(Number)
 assert.ok(x-26>=left && x+26<=left+width && y-10>=top && y+10<=top+height)
 for(const [date,count] of [['1845-05-31',3],['1845-05-30',2],['1844-10-30',1],['1844-07-02',0]]){
   assert.equal(portStatus(date).find(p=>p.site==='福州').records.length,count)
 }
 assert.deepEqual(portStatus('1842-08-28'),[])
 const {institutionsAt}=await server.ssrLoadModule('/src/engine/civic.ts')
 const {stationLabels}=await server.ssrLoadModule('/src/data/coast1840.ts')
 assert.equal(stationLabels.length,82)
 assert.equal(new Set(stationLabels).size,82)
 assert.equal(stationLabels[startIndex('?date=1846')],'20')
 assert.equal(stationLabels.at(-1),'82')
 assert.equal(lookupPeriod('1846').chapter.title,'沿海与通商')
 const {readingPaths}=await server.ssrLoadModule('/src/data/coast1840.ts')
 for(const {steps} of readingPaths)assert.ok(steps.every((n,i)=>n>=0 && (!i || n>steps[i-1])))
 const silkAt=year=>coastHtml(startIndex('?date='+year))
 assert.match(silkAt('1854-03'),/data-yellow="south"/)
 assert.doesNotMatch(silkAt('1854-03'),/data-yellow="north"|铜瓦厢|黄河北徙/)
 assert.doesNotMatch(silkAt('1855-07-31'),/data-yellow="north"|黄河北徙/)
 assert.match(silkAt('1855-08-01'),/data-yellow="north"/)
 assert.match(silkAt('1855-08-01'),/data-yellow="south"/)
 assert.doesNotMatch(coastHtml(startIndex('?date=1855-08-01'),1,{yellow:false}),/data-yellow=/)
 assert.doesNotMatch(silkAt('1853-03'),/米行捐厘/)
 assert.match(silkAt('1853'),/米行捐厘/)
 assert.doesNotMatch(silkAt('1864-07-19'),/撤厘|西捻军失败/)
 assert.match(silkAt('1864'),/地方掌握的兵力/)
 assert.doesNotMatch(silkAt('1863-03'),/天京陷落|合编|高楼寨/)
 assert.match(silkAt('1863-03'),/雉河集失守/)
 assert.match(silkAt('1866'),/data-split-nian=/)
 assert.doesNotMatch(silkAt('1868-01'),/西捻军失败/)
 assert.match(silkAt('1868-08'),/封锁渡口/)
 assert.doesNotMatch(silkAt('1854-03'),/data-split-nian=|封锁渡口/)
 assert.match(silkAt('1851-01'),/拜上帝会/)
 assert.doesNotMatch(silkAt('1851-01'),/资政新篇|湘军|天京陷落/)
 assert.match(silkAt('1864-07-19'),/资政新篇/)
 assert.match(silkAt('1873'),/民间出资/)
 assert.doesNotMatch(silkAt('1894'),/马关条约|改为官督商办/)
 assert.match(silkAt('1895-04-17'),/第六款/)
 assert.match(silkAt('1896'),/改为官督商办/)
 assert.match(silkAt('1846'),/15,192/)
 assert.doesNotMatch(silkAt('1846'),/21,176|泥城浜|北华捷报/)
 assert.match(silkAt('1847'),/21,176/)
 assert.match(silkAt('1848-11-27'),/泥城浜/)
 assert.doesNotMatch(silkAt('1849-04'),/北华捷报/)
 assert.match(silkAt('1850'),/北华捷报/)
 assert.equal(stationLabels[startIndex('?date=1850')],'24')
 assert.doesNotMatch(silkAt('1853-01'),/data-seat=|天京陷落/)
 assert.match(silkAt('1853-03'),/data-seat="天京"/)
 assert.match(silkAt('1853'),/北伐与西征/)
 assert.doesNotMatch(silkAt('1853-03'),/小刀会|江海关征税协议/)
 assert.match(silkAt('1854-07'),/小刀会占领上海县城/)
 assert.doesNotMatch(silkAt('1854-07'),/小刀会突围/)
 assert.match(silkAt('1858-06'),/data-reference="镇江"/)
 assert.doesNotMatch(silkAt('1858-06'),/英法换约受阻|中英换约|九江开埠/)
 assert.doesNotMatch(silkAt('1860-10-18'),/中英换约|中法换约/)
 assert.match(silkAt('1860-10-24'),/中英换约及续约/)
 assert.doesNotMatch(silkAt('1860-10-24'),/中法换约|九江开埠/)
 assert.match(silkAt('1860-10-25'),/中法换约及续约/)
 assert.doesNotMatch(silkAt('1861-09'),/九江开埠|淮军/)
 assert.match(silkAt('1862-04-05'),/九江开埠/)
 assert.doesNotMatch(silkAt('1860-10-25'),/中俄定约|中俄另订/)
 assert.match(silkAt('1860-11-14'),/对照东北东段条约地图/)
 assert.match(silkAt('1862-05'),/data-reference="上海"/)
 assert.doesNotMatch(silkAt('1862-05'),/从上海向苏州推进|天京陷落/)
 assert.match(silkAt('1863'),/data-front="淮军"/)
 assert.doesNotMatch(silkAt('1859-06'),/中法换约|九江开埠|淮军/)
 assert.match(silkAt('1859-06'),/data-front="第二次鸦片战争"/)
 assert.equal((silkAt('1864-07-19').match(/data-earlier=/g)??[]).length,2)
 assert.doesNotMatch(coastHtml(startIndex('?date=1864-07-19'),1,{war:false}),/data-earlier=|data-reference=/)
 assert.doesNotMatch(silkAt('1862-04-05'),/data-earlier=/)
 assert.doesNotMatch(silkAt('1864-07-19'),/data-seat=/)
 const shanghaiTrade=coastHtml(startIndex('?era=1840&date=1845-11-29'))
 assert.match(shanghaiTrade,/上海租地章程/)
 assert.doesNotMatch(shanghaiTrade,/大鑫钢铁厂|滇缅公路/)
 assert.match(migrationHtml(0),/大鑫钢铁厂设备离沪/)
 assert.doesNotMatch(migrationHtml(0),/上海租地章程|南京条约/)
 console.log('跨年代 · 入口、图层隔离与上海同名地点回归通过')
 const {milestones}=await server.ssrLoadModule('/src/data/coast1840.ts')
 const schoolAt=day=>institutionsAt(milestones,day).find(r=>r.change.facility==='school')
 assert.equal(schoolAt('1867-12-31').change.location,'福州·马尾')
 assert.equal(schoolAt('1867-12-30').change.name,'求是堂艺局')
 assert.equal(schoolAt('1867-01-30'),undefined)
 const closed={date:'1870-01-01',change:{...schoolAt('1867-12-31').change,phase:'停办'}}
 assert.equal(institutionsAt([...milestones,closed],closed.date).length,2)
 assert.ok(coastHtml(17).includes('四月十五日'))
 console.log('沿海样板 · 82 站、占领与签约时间锁、五口及倒拖通过')
 const {templates,civicAt,firstStop,smoothPath}=await server.ssrLoadModule('/src/engine/civic.ts')
 const {CivicDetails,CivicGeometry,CivicSite}=await server.ssrLoadModule('/src/components/Civic.tsx')
 const {nanjingTreaty}=await server.ssrLoadModule('/src/data/coast1840.ts')
 const render=(type,props)=>renderToStaticMarkup(createElement(type,props))
 const kinds=Object.keys(templates)
 assert.equal(kinds.length,7)
 for(const kind of kinds){
   const plan={kind,from:'1900-02-01',until:'1900-02-04',source:'test',fields:[
     {title:'甲',body:'当日记录',sites:['a'],until:'1900-02-03'},
     {title:'乙',body:'后续影响',sites:['b'],from:'1900-02-03'}
   ]}
   assert.equal(civicAt(plan,'1900-01-31'),undefined)
   assert.equal(civicAt(plan,'1900-02-05'),undefined)
   assert.equal(civicAt({...plan,source:''},plan.from),undefined)
   assert.equal(civicAt(plan,'1900-02-03').fields.length,2)
   assert.equal(civicAt(plan,'1900-02-04').fields[0].title,'乙')
   const frame=civicAt(plan,plan.from)
   assert.equal(frame.stop,kind==='treaty'||kind==='transition')
   const field=frame.fields[0]
   assert.ok(!render(CivicDetails,{...frame,active:0}).includes('乙'))
   assert.equal(render(CivicSite,{kind,field,site:'b'}),'')
   const badge=render(CivicSite,{kind,field,site:'a',animate:true})
   assert.ok(badge.includes('data-template="'+kind+'"') && badge.includes('civic-flash'))
 }
 const rows=['1900-02-05','1900-02-02','1900-02-01'].map(date=>({date,stop:true}))
 assert.equal(firstStop(rows,'1900-02-01','1900-02-09',true),rows[1])
 assert.equal(firstStop(rows,'1900-02-01','1900-02-09',false),undefined)
 assert.equal(firstStop(rows,'1900-02-09','1900-02-01',true),undefined)
 const geometry=(type,source)=>render(CivicGeometry,{kind:'rights',field:{geometry:{coords:[[1,1],[1,4],[2,4]],type,source}},project:([x,y])=>({x,y}),animate:true})
 assert.equal(geometry('boundary',''),'')
 assert.match(geometry('boundary','test'),/<pattern/)
 assert.match(geometry('flow','test'),/marker-end/)
 assert.match(geometry('cut','test'),/stroke-dasharray/)
 assert.doesNotMatch(smoothPath([{x:1,y:1},{x:1,y:1},{x:2,y:4}]),/NaN/)
 const treaty=civicAt(nanjingTreaty,'1842-08-29')
 assert.equal(treaty.fields.length,4)
 assert.deepEqual(treaty.fields.find(f=>f.effect==='ports').sites,ports)
 assert.equal(treaty.fields.find(f=>f.title.includes('赔款')).sites,undefined)
 console.log('七类非军事模板 · 字段日期、倒拖、证据缺失与自动停靠通过')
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
 const jinan=strength('evt_1948_jinan','1948-09-24')
 assert.match(jinan,/战前估算/)
 assert.doesNotMatch(jinan,/暂缺可靠统计|strength-estimate/)
 const ls=strength('evt_1948_liaoshen','1948-11-02')
 assert.match(ls,/103 万/)
 assert.doesNotMatch(ls,/以少胜多/)
 const post=dataset.campaignSnapshots.find(s=>s.id==='snap_hh_post')
 assert.match(strength(hh,post.date,'',[{...post,cpc:{...post.cpc,engagedWan:null}}]),/暂缺可靠统计/)
 assert.doesNotMatch(strength(hh,post.date,'',[{...post,comparison:undefined}]),/strength-estimate/)
 const {computeWorldState}=await server.ssrLoadModule('/src/engine/timelineEngine.ts')
 const {groupEvents,actionQueue,shortEvent}=await server.ssrLoadModule('/src/engine/concurrent.ts')
 const parallelDay='1948-03-09'
 const concurrent=computeWorldState(parallelDay,dataset,TIMELINE_START).activeEvents
 const grouped=groupEvents(concurrent,parallelDay).ranked
 assert.equal(concurrent.length,7)
 assert.equal(grouped.length,6)
 assert.deepEqual(groupEvents([...concurrent].reverse(),parallelDay).ranked,grouped)
 const pair=grouped.find(list=>list.length===2)
 const chosen=pair[1].id
 assert.equal(groupEvents(concurrent,parallelDay,chosen).ranked[0][0].id,chosen)
 const candidates=concurrent.map(e=>({eventId:e.id,id:e.id,date:e.date}))
 const skipped=grouped.find(list=>list.length===1)[0].id
 const queue=actionQueue(concurrent,candidates,parallelDay,chosen,b=>b.id!==skipped)
 assert.equal(queue.size,3)
 assert.equal(queue.get(chosen),1)
 assert.ok(!queue.has(pair[0].id) && !queue.has(skipped))
 assert.equal(shortEvent(concurrent.find(e=>e.id==='evt_1948_yichuan'),parallelDay,true),'宜川战役')
 const {StrategyMap}=await server.ssrLoadModule('/src/components/StrategyMap.tsx')
 const {SupportFlow,SupportRecord}=await server.ssrLoadModule('/src/components/SupportFlow.tsx')
 const {supportFor}=await server.ssrLoadModule('/src/engine/life.ts')
 const draw=(date,zoom,policy=true,focus='evt_1948_huaihai_stub',terrain=true,selectedRailwayId=null,governmentSeats=false)=>{
  const worldState=computeWorldState(date,dataset,TIMELINE_START)
  return renderToStaticMarkup(createElement(StrategyMap,{worldState,selectedRailwayId,camera:{current:null},restoredCamera:{zoom,pan:{x:0,y:0}},destination:{kind:'date',id:'',date},
   factions:dataset.factions,geoJsonModern:chinaGeoJsonModern,terrain:dataset.terrain,placeNameMode:'historical',
   layers:{policy,governmentSeats,military:true,zones:true,transport:true,terrain,voronoi:true,historicalProvinces:true},focusedCampaign:dataset.events.find(e=>e.id===focus)??null}))
 }
 assert.doesNotMatch(draw(parallelDay,1,true,''),/★ 收复延安/)
 assert.match(draw('1947-01-06',2.8,true,''),/“江南”指松花江以南/)
 assert.doesNotMatch(draw('1949-04-21',1,true,''),/“江南”指松花江以南/)
 const splitCity=draw('1948-09-23',1,true,'')
 assert.match(splitCity,/data-city="jinan" data-control="contested" data-split="true"/)
 assert.match(splitCity,/灰底未推算/)
 assert.doesNotMatch(splitCity,/data-influence="(lasa|changdu|jilin|siping|datong)"|data-government=/)
 assert.match(draw('1948-09-24',1,true,''),/data-city="jinan" data-control="handover"/)
 assert.match(draw('1945-10-01',1,true,''),/data-city="harbin" data-control="administration"/)
 for(const [city,from,until] of [['dihua','1949-09-25','1949-10-20'],['kunming','1949-12-09','1950-02-20']]){
   const mark='data-transition="'+city+'"'
   assert.ok(draw(from,1,true,'').includes(mark),city)
   assert.ok(!draw(until,1,true,'').includes(mark))
 }
 assert.match(draw('1949-10-01',1,true,'',true,null,true),/中央人民政府|中华人民共和国 · 北京/)
 const hetao=draw('1947-01-06',6,true,'')
 for(const id of ['river_yellow','river_yangtze']){
   assert.equal(hetao.split('data-river="'+id+'"').length,2)
 }
 assert.doesNotMatch(hetao,/stroke="#6895b4"|stroke="#5382a6"/)
 assert.doesNotMatch(draw('1947-01-06',6,true,'',false),/data-river=|data-river-focus|“江南”指/)
 const riverDay=(day,terrain=true)=>draw('1949-04-'+day,4.2,true,'evt_1949_crossing',terrain)
 assert.match(riverDay(20),/中路从芜湖附近渡过长江/)
 assert.doesNotMatch(riverDay(20),/安庆、芜湖、江阴三段/)
 assert.match(riverDay(21),/安庆、芜湖、江阴三段/)
 assert.match(riverDay(21),/data-river-focus="river_yangtze"/)
 assert.doesNotMatch(riverDay(21,false),/data-river-focus|安庆、芜湖、江阴三段/)
 assert.doesNotMatch(riverDay(25),/data-river-focus/)
 assert.doesNotMatch(draw('1947-03-30',2.8,true,''),/data-river-focus/)
 assert.match(draw('1947-08-27',3,true,'evt_1947_dabieshan_leap'),/data-ridge-focus="mtn_dabieshan"/)
 assert.match(draw('1948-10-12',2.8,true,'evt_1948_liaoshen'),/辽西走廊/)
 assert.doesNotMatch(draw('1948-12-01',2.8,true,'evt_1948_huaihai_stub'),/辽西走廊/)
 for(const [date,kind] of [['1945-08-28','meeting'],['1948-08-19','finance'],['1949-01-31','transition'],['1949-03-24','transport']]){
   assert.ok(draw(date,1,true,'').includes('data-template="'+kind+'"'),date+' '+kind)
   assert.ok(!draw(date,1,false,'').includes('data-template='))
 }
 const repairs=(date,policy=true,focus='')=>(draw(date,1,policy,focus).match(/data-reopened=/g)??[]).length
 assert.equal(repairs('1949-03-24'),4)
 assert.equal(repairs('1949-03-24',false),0)
 assert.equal(repairs('1949-03-24',true,hh),0)
 assert.equal(repairs('1949-05-17'),1)
 assert.equal(repairs('1949-03-23'),0)
 const railway=date=>draw(date,2.8,true,'',true,'rail_jinpu')
 for(const [date,count,state] of [['1949-03-24',4,'pending'],['1949-05-17',5,'pending'],['1949-07-01',5,'open'],['1949-05-17',5,'pending']]){
   const card=railway(date).split('class="rail-segments"')[1].split('</nav>')[0]
   assert.equal(card.split('data-state="repair"').length-1,count)
   assert.ok(card.includes('data-bridge="'+state+'"'))
   assert.equal(card.includes('1949-07-01'),state==='open')
 }
 assert.match(railway('1948-11-16'),/data-state="cut"/)
 assert.doesNotMatch(railway('1948-11-15'),/data-bridge=|data-state="cut"/)
 const beforeReform=draw('1949-04-20',2.8,true,'')
 const afterReform=draw('1949-04-21',2.8,true,'')
 for(const name of ['安东','合江','嫩江','辽北','松江']){
   assert.ok(beforeReform.includes('data-division="'+name+'省'))
   assert.ok(!afterReform.includes('data-division="'+name+'省'))
 }
 assert.ok(afterReform.includes('data-division="西康省'))
 assert.ok(afterReform.includes('全图 ·'))
 assert.equal(draw('1949-04-20',2.8,true,''),beforeReform)
 const {GUIDES}=await server.ssrLoadModule('/src/engine/guide.ts')
 const {shareURL,initialDestination}=await server.ssrLoadModule('/src/engine/navigation.ts')
 const {mapDetail}=await server.ssrLoadModule('/src/engine/mapLayout.ts')
 const {projectStory}=await server.ssrLoadModule('/src/engine/locks.mjs')
 const {stories}=await server.ssrLoadModule('/src/components/Story.tsx')
 for(const [near,away,lower,upper] of [[1.44,1.4,'全国','区域'],[2.49,2.44,'区域','战区'],[3.99,3.93,'战区','战术']]){
   assert.equal(mapDetail(near,lower),lower)
   assert.equal(mapDetail(near,upper),upper)
   assert.equal(mapDetail(away,upper),lower)
 }
 const tiers=[[1,'全国'],[1.69,'区域'],[2.8,'战区'],[4.2,'战术']]
 let frames=0
 for(const {eventId,stops} of GUIDES){
   const event=dataset.events.find(e=>e.id===eventId)
   const story=stories[eventId]
   assert.ok(event && story,eventId)
   for(const [i,stop] of stops.entries()){
     const {date}=stop
     const dest={kind:'event',id:eventId,date,stop:i+1}
     const url=new URL(shareURL('https://example.org/history-snapshots/',dest))
     assert.deepEqual(initialDestination(url.search,null),dest)
     const read=(review=false)=>projectStory(event,story,dataset.events,date,review)
     const locked=read()
     assert.equal(Boolean(locked.result),date>=event.endDate,eventId+date)
     assert.ok(locked.turns.every(t=>t.date<=date))
     assert.ok(locked.links.every(l=>l.date<=date && l.unlock<=date))
     assert.ok(read(true).result)
     assert.deepEqual(read(),locked)
     for(const [scale,level] of tiers){
       const html=draw(date,scale,true,eventId)
       const label=level+' · '+Math.round(scale*100)+'%'
       assert.equal(mapDetail(scale),level)
       assert.ok(html.includes('map-camera-group') && html.includes('scale('+scale+')') && html.includes(label),eventId+date+label)
       assert.doesNotMatch(html,/(?:NaN|Infinity)(?:px|[ ,)"])/)
       frames++
     }
   }
 }
 assert.equal(frames,156)
 console.log('六场导览 · 39 站链接与回顾重锁 · 156 个地图缩放场景通过')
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
