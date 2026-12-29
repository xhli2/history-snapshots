import {readFileSync,readdirSync} from 'node:fs'
import {resolve,relative} from 'node:path'

// Keep the fields needed for search, playback boundaries, command relations,
// city history and persistent changes. Everything else is read on demand.
export function splitEvents(events){
  const years=new Map()
  const catalog=events.map(event=>{
    const {sources,confidenceNote,resolutions,childStages,...entry}=event
    const details={sources,confidenceNote,resolutions,childStages}
    for(let year=Number(event.date.slice(0,4));year<=Number((event.endDate??event.date).slice(0,4));year++){
      if(!years.has(year))years.set(year,{})
      years.get(year)[event.id]=details
    }
    const stages=childStages?.map(({id,date,endDate,resultDate,title,regionId,actionLabel,battleMarker,unitIds,targetUnitIds})=>
      ({id,date,endDate,resultDate,title,regionId,actionLabel,battleMarker,unitIds,targetUnitIds,summary:''}))
    return {...entry,childStages:stages,sources:[]}
  })
  return {catalog,years}
}

const prefix='virtual:history/events-'
export function eventPacks(){
  const root=resolve('src/data/events')
  let packs
  return {
    name:'history-event-packs',enforce:'pre',
    resolveId(id){if(id.startsWith(prefix))return '\0'+id},
    load(id){
      if(id.startsWith('\0'+prefix)){
        const year=Number(id.slice(prefix.length+1))
        if(!packs?.has(year))this.error('Missing event pack '+year)
        return 'export default '+JSON.stringify(packs.get(year))
      }
      if(!id.endsWith('/src/data/eventSource.ts'))return
      const files=readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.json')).sort()
      const events=files.flatMap(file=>{
        const path=resolve(root,file)
        this.addWatchFile(path)
        return JSON.parse(readFileSync(path,'utf8'))
      })
      const {catalog,years}=splitEvents(events)
      packs=years
      const imports=[...years.keys()].map(year=>year+':()=>import("'+prefix+year+'")')
      return 'export const catalog='+JSON.stringify(catalog)+';export const loaders={'+imports.join(',')+'}'
    },
    generateBundle(_,bundle){
      if(!packs) this.error('年度目录没有生成')
      const chunks=Object.values(bundle).filter(file=>file.type==='chunk')
      const eager=new Set()
      function visit(file){
        if(!file||eager.has(file.fileName))return
        eager.add(file.fileName)
        for(const ref of file.imports)visit(bundle[ref])
      }
      chunks.filter(file=>file.isEntry).forEach(visit)
      const details=chunks.filter(file=>file.moduleIds.some(id=>id.startsWith('\0'+prefix)))
      if(details.length!==packs.size || details.some(file=>eager.has(file.fileName)))
        this.error('年度详情被合并或进入首屏，请检查分包配置')
    },
    configureServer(server){
      server.watcher.on('all',(kind,path)=>{
        if(!path.endsWith('.json')||relative(root,path).startsWith('..')||!['add','change','unlink'].includes(kind))return
        server.moduleGraph.invalidateAll()
        server.ws.send({type:'full-reload'})
      })
    },
  }
}
