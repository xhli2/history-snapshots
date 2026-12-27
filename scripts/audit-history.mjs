import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createServer} from 'vite'

const server=await createServer({server:{middlewareMode:true,watch:null,hmr:false},appType:'custom',configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true}})
try {
  const {dataset:d,TIMELINE_START:start,TIMELINE_END:end}=await server.ssrLoadModule('/src/data/index.ts')
  const routes=JSON.parse(fs.readFileSync('src/data/routeEvidence.json','utf8'))
  const stages=d.events.flatMap(e=>e.childStages??[])
  const dates=(rows,from,to)=>{
    for(const row of rows){
      for(const key of [from,to]){
        const value=row[key]
        if(value!=null) assert.equal(new Date(value).toISOString().slice(0,10),value,row.id)
      }
      if(row[from] && row[to]) assert.ok(row[from]<=row[to],row.id)
    }
  }
  dates([...d.events,...stages],'date','endDate')
  dates(d.units,'activeFrom','activeUntil')
  dates(d.formations,'validFrom','validUntil')
  dates([...d.garrisons,...d.characters.flatMap(c=>c.roles??[]),...d.hqTimelines.flatMap(h=>h.stages)],'from','to')
  dates([...routes,...d.campaignSnapshots,...d.forceBalance],'date','date')
  for(const r of routes){
    const u=d.units.find(x=>x.id===r.unitId)
    assert.ok(u?.keyframes?.some(k=>k.date===r.date),r.label+' 缺少同日行动节点')
    assert.ok(u && (!u.activeFrom||r.date>=u.activeFrom) && (!u.activeUntil||r.date<=u.activeUntil) && r.source && /^https?:/.test(r.url),r.label)
  }
  for(const s of d.campaignSnapshots){
    const c=s.comparison
    if(!c) continue
    const event=d.events.find(e=>e.id===s.eventId)
    assert.equal(s.phase,'post')
    assert.ok(s.date>=event.endDate && c.scope && c.source && s.confidence!=='disputed',s.id)
    for(const url of [c.source,c.scopeSource].filter(Boolean)) assert.ok(s.sources.some(x=>x.url===url),s.id)
    assert.ok(s.cpc.engagedWan>0 && s.kmt.engagedWan>0,s.id)
    if(c.smallerWinner) assert.ok(s[c.smallerWinner].engagedWan*1.2<=Math.max(s.cpc.engagedWan,s.kmt.engagedWan),s.id)
  }
  const lines=['# 1945–1951 史料复核清单','','日期为项目记录。自动检查覆盖日历、区间、路线与部队存续期，以及对比数字的来源绑定。链接仅表示有检索入口，不能据此认定史实。阶段和驻军可能沿用上级事件资料。城市栏只列事件显式写入的控制变更，行军抵达造成的变化另由逐日测试检查。','','## 兵力口径','']
  for(const s of d.campaignSnapshots.filter(s=>s.comparison)){
    const c=s.comparison
    lines.push('- '+d.events.find(e=>e.id===s.eventId).title+' · 约 '+s.cpc.engagedWan+' 万对 '+s.kmt.engagedWan+' 万。'+c.scope+'[统计出处]('+c.source+')'+(c.scopeSource?' [范围说明]('+c.scopeSource+')':''))
  }
  lines.push('','## 来源覆盖','','类别 | 条目 | 未单列来源 | 有链接','---|---:|---:|---:')
  const refs=x=>x.sources??(x.url?[x]:[])
  const linked=x=>refs(x).some(s=>s.url)
  for(const [key,rows] of Object.entries({事件:d.events,阶段:stages,地点:d.regions,驻军:d.garrisons,人物:d.characters,部队:d.units,编制:d.formations,参战序列:d.ordersOfBattle,路线节点:routes,全国兵力:d.forceBalance,战役快照:d.campaignSnapshots})){
    lines.push([key,rows.length,rows.filter(x=>!refs(x).length).length,rows.filter(linked).length].join(' | '))
  }
  lines.push('','待补地点出处 · '+d.regions.filter(x=>!refs(x).length).map(x=>x.name).join('、'))
  for(let y=Number(start.slice(0,4));y<=Number(end.slice(0,4));y++){
    lines.push('','## '+y+' 年','','日期 | 事件 | 置信度 | 来源数 | 阶段数 | 城市控制变更（点 / 面）','---|---|---|---:|---:|---')
    for(const e of d.events.filter(x=>x.date.startsWith(String(y)))){
      const changes=(e.patches?.regionUpdates??[]).filter(p=>p.owner||p.pointOwner||p.surfaceOwner).map(p=>
        (p.effectiveDate??e.date)+' '+d.regions.find(x=>x.id===p.regionId)?.name+' '+(p.pointOwner??p.owner??'—')+' / '+(p.surfaceOwner??p.owner??'—'))
      const source=refs(e).find(x=>x.url)
      lines.push([e.date+(e.endDate && e.endDate!==e.date?' 至 '+e.endDate:''),source?'['+e.title+']('+source.url+')':e.title,e.confidence,refs(e).length,e.childStages?.length??0,changes.join('、')||'—'].join(' | '))
    }
  }
  const file='docs/HISTORY-REVIEW.md'
  const output=lines.join('\n')+'\n'
  if(process.argv.includes('--check')) assert.ok(fs.readFileSync(file,'utf8').replaceAll('\r\n','\n')===output,'请运行 npm run audit:history 更新复核清单')
  else fs.writeFileSync(file,output)
  console.log('史料复核清单通过',d.events.length,'事件',stages.length,'阶段',routes.length,'路线节点')
} finally {
  await server.close()
}
