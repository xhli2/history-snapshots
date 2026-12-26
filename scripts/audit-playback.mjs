import {createServer} from 'vite'
const server=await createServer({server:{middlewareMode:true,watch:null,hmr:false},appType:'custom',configFile:false})
try{
const {dataset:d,TIMELINE_START:start,TIMELINE_END:end}=await server.ssrLoadModule('/src/data/index.ts')
const {computeWorldState,addDays}=await server.ssrLoadModule('/src/engine/timelineEngine.ts')
const prev={}, changes={}, seen=new Set(), flashes=new Set()
for(let date=start;date<=end;date=addDays(date,1)){
 const w=computeWorldState(date,d,start)
 for(const e of w.activeEvents)seen.add(e.id)
 for(const b of w.activeStageBattles)flashes.add(b.stageId)
 for(const [id,r] of Object.entries(w.regions)){
 const state=r.pointOwner+'/'+r.surfaceOwner
 if(prev[id]!==state)(changes[id]??=[]).push((date===start?'初始':date)+' '+state)
 prev[id]=state
 }
 if(date===end)console.log('末日活跃事件',w.activeEvents.map(e=>e.title))
}
console.log(seen.size,flashes.size)
for(const r of d.regions)console.log(r.name,changes[r.id].join(' → '))
for(const e of d.events)console.log(e.date,e.endDate??'-',e.title,e.sources?.length??0)
}finally{await server.close()}
