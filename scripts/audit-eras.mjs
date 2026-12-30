import assert from 'node:assert/strict'
import {createServer} from 'vite'

const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]},appType:'custom',logLevel:'error'})
try {
  const load=name=>server.ssrLoadModule('/src/'+name)
  const {chapters,scenes,events}=await load('data/coast1840.ts')
  const {stops,sources,dates}=await load('data/migration.ts')
  const {dataset,historicalSheets,TIMELINE_START:start,TIMELINE_END:end}=await load('data/index.ts')
  const {GUIDES}=await load('engine/guide.ts')
  const day=86400000
  const iso=t=>new Date(t).toISOString().slice(0,10)
  function chapter(label,rows,keys){
    assert.ok(rows.length && rows.length===keys.length,label)
    for(const [i,key] of keys.entries()){
      assert.equal(iso(Date.parse(key)),key,label)
      assert.ok(!i || key>=keys[i-1],label+' 日期倒序')
      assert.ok(key.startsWith(rows[i].date),label+' 日期精度不符')
    }
    const brief=rows.filter(row=>row.date.length<10).length
    console.log(label,rows[0].date,'至',rows.at(-1).date,rows.length+' 站，其中仅到年月或年份 '+brief+' 站')
    return [keys[0],keys.at(-1)]
  }
  const spans=chapters.map(({label,first},i)=>{
    const last=chapters[i+1]?.first??events.length
    return chapter(label,scenes.slice(first,last),events.slice(first,last).map(e=>e.date))
  })
  assert.equal(chapters[0].first,0)
  for(const e of events)assert.ok(e.sources.some(s=>s.title && /^https?:/.test(s.url)),e.id)
  for(const s of stops)assert.ok(sources[s.source]?.[0] && /^https?:/.test(sources[s.source][1]),s.title)
  spans.push(chapter('战时专题',stops,dates),[start,end])
  console.log('主线',start,'至',end,dataset.events.length+' 条事件，'+GUIDES.length+' 场导览，共 '+GUIDES.flatMap(g=>g.stops).length+' 站')
  console.log('章节之间未衔接的完整年份（不含章节内部空档）')
  for(let i=1;i<spans.length;i++){
    const from=Number(spans[i-1][1].slice(0,4))+1
    const until=Number(spans[i][0].slice(0,4))-1
    if(from<=until)console.log(from+'–'+until)
  }
  // Inclusive event intervals. Count records, not map labels or independent battles.
  const changes=new Map()
  const add=(t,n)=>changes.set(t,(changes.get(t)??0)+n)
  for(const e of dataset.events){
    add(Date.parse(e.date),1)
    add(Date.parse(e.endDate??e.date)+day,-1)
  }
  let count=0,max=0,peak='',multi=0
  for(let t=Date.parse(start);t<=Date.parse(end);t+=day){
    const date=iso(t)
    assert.equal(historicalSheets.filter(s=>s.from<=date && date<=s.until).length,1,date+' 主线底图缺失或重叠')
    count+=changes.get(t)??0
    if(count>max){max=count;peak=date}
    if(count>1)multi++
  }
  console.log('主线多条事件日期区间重叠共 '+multi+' 天，首次峰值 '+peak+'，'+max+' 条。含首尾日，未按父子事件去重。')
} finally {
  await server.close()
}
