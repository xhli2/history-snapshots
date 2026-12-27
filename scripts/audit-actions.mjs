import {readFileSync, readdirSync, writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read = p=>JSON.parse(readFileSync(p,'utf8'))
const plans = read('src/data/actionTemplates.json')
const catalog = read('docs/templates/catalog.json')
const events = readdirSync('src/data/events',{recursive:true}).filter(f=>f.endsWith('.json'))
  .flatMap(f=>read('src/data/events/'+f)).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))
const units = new Map(read('src/data/units.json').map(u=>[u.id,u]))
const groups = new Map(plans.map(p=>[p.eventId+'/'+(p.stageId??''),p.actions]))
const label = actions => [...new Set(actions.map(a=>catalog[a.template].name))].join('、')
const rows = []
const stages = []
const pointOnly = []
const uncovered = []
const evidence = (ids,from,to) => {
  for (const id of ids) {
    const frames = units.get(id)?.keyframes ?? []
    if (frames.some((k,i)=>{
      const prev=frames[i-1]
      return prev && prev.date<to && k.date>from && prev.lonLat && k.lonLat &&
        (prev.lonLat[0]!==k.lonLat[0] || prev.lonLat[1]!==k.lonLat[1])
    })) return '有相交行程'
  }
  return ids.size?'有部队，未见位移':'无部队绑定'
}
const escape = s=>s.replaceAll('|','／').replaceAll('\n',' ')
for(const event of events) {
  const direct = groups.get(event.id+'/') ?? []
  const children = event.childStages ?? []
  const attached = []
  for (const st of children) {
    const actions = groups.get(event.id+'/'+st.id) ?? []
    attached.push(...actions)
    const ids = new Set([...(st.unitIds??[]),...(st.targetUnitIds??[]),...actions.flatMap(a=>[...a.units,...(a.targets??[])])])
    const location = st.battleMarker?.lonLat?'独立坐标':st.regionId?'区域锚点':st.crossingPoints?.length?'渡点':'需查地点'
    const note = actions.length ? label(actions) : st.battleMarker ? '阶段标记 · '+st.battleMarker.kind :
      st.crossingPoints?.length ? '渡点' : direct.length ? '参照事件级行动' : '待核 · 无独立标记'
    if (!actions.length && st.battleMarker) uncovered.push(st.id)
    if (actions.length && actions.every(a=>a.template==='point')) pointOnly.push(st.id)
    stages.push('| '+[st.date,escape(st.title),st.id,note,location,evidence(ids,actions.find(a=>a.trailFrom)?.trailFrom ?? st.date,st.endDate??event.endDate??st.date)].join(' | ')+' |')
  }
  const state = direct.length||attached.length ? label([...direct,...attached]) :
    event.patches.policy?'政策图层':event.patches.characterMove?'人物行程文字':event.type==='conference'?'会议资料':
    children.length?'原阶段显示':event.patches.regionUpdates?.length?'城点变化':'事件资料'
  rows.push('| '+[event.date,escape(event.title),event.id,state,children.filter(st=>groups.has(event.id+'/'+st.id)).length+'/'+children.length,event.sources?.length??0].join(' | ')+' |')
}
const citations = read('src/data/routeEvidence.json')
const routes = []
const matched = new Set()
for (const plan of plans) {
  const event = events.find(e=>e.id===plan.eventId)
  const stage = event.childStages?.find(s=>s.id===plan.stageId)
  for (const a of plan.actions) {
    if (!['march','pursuit','withdraw'].includes(a.template)) continue
    const from = a.from ?? stage?.date ?? event.date
    const to = a.to ?? stage?.endDate ?? event.endDate ?? from
    const links = citations.filter(c=>a.units.includes(c.unitId) && c.date>=(a.trailFrom??from) && c.date<=to)
    links.forEach(c=>matched.add(c))
    routes.push('| '+[from+' 至 '+to,escape(event.title),label([a]),event.sources?.length??0,
      links.map(c=>'['+c.date+' '+escape(c.label)+']('+c.url+')').join('、') || (a.context ? '[行动背景]('+a.context.url+') · 待补节点出处' : '待补节点出处')].join(' | ')+' |')
  }
}
assert.equal(matched.size,citations.length,'有路线出处未对应行动时间与部队')
const coveredEvents = new Set(plans.map(p=>p.eventId)).size
const coveredStages = plans.filter(p=>p.stageId).length
const summary = '共 '+events.length+' 个事件、'+stages.length+' 个阶段。'+coveredEvents+' 个事件接入至少一组模板，'+coveredStages+' 个阶段直接配置模板，其中 '+pointOnly.length+' 个阶段仅标地点。'
// Group by actual anchor, not by overlapping event titles.
const hotspots = new Map()
for (const e of events) for (const s of e.childStages ?? []) {
  const anchor = s.battleMarker?.lonLat?.join(',') || s.regionId
  if (!anchor) continue
  for (let t=Date.parse(s.date);t<=Date.parse(s.endDate??s.date);t+=86400000) {
    const key = new Date(t).toISOString().slice(0,10)+' '+anchor
    if (!hotspots.has(key)) hotspots.set(key,[])
    hotspots.get(key).push(s.id)
  }
}
const collisions = new Map()
for (const [key,ids] of hotspots) {
  const group = ids.join('、')
  if (ids.length>1 && !collisions.has(group)) collisions.set(group,key)
}
const report = [
  '# 地图行动覆盖核查','',summary,'',
  '运行 npm run audit:actions 更新。事件行统计直接配置的子阶段，0/0 表示没有子阶段。事件级行军可与原有阶段并行。覆盖只表示已配置，不能证明历史准确性。相交行程指绑定部队的两个不同坐标之间有时间段与阶段重合，不保证这条路线属于本场战斗。来源数按事件条目计。','',
  '## 可读性抽查','',
  '按阶段起止日检查同坐标或同区域的并行阶段，无结束日只看首日。每组列首次重合，实际文字遮挡还需按缩放检查。','',
  ...[...collisions].map(([ids,key])=>'- '+key+' · '+ids),
  '共 '+collisions.size+' 组。全国检查路线方向，区域检查节点，战区检查符号互斥，战术检查文字避让。','',
  '## 待核清单','',
  '地点已知，暂无参战部队绑定，仅标示地点或原有事件类型：'+(pointOnly.join('、')||'无')+'。','',
  '已有战斗标记、尚未直接配置行动模板的阶段（'+uncovered.length+'）：'+(uncovered.join('、')||'无')+'。','',
  '## 机动路线出处','',
  '仅列本段部队与时间匹配的节点。转接路线的前段出处在前一行动下列出。事件来源数量不能证明沿途每日位置，箭头仅按示意坐标表示方向。','',
  '| 行动时段 | 事件 | 模板 | 事件来源数 | 节点出处 |','| --- | --- | --- | --- | --- |',...routes,'',
  '## 事件','', '| 开始 | 事件 | ID | 显示方式 | 阶段覆盖 | 来源数 |','| --- | --- | --- | --- | --- | --- |',...rows,'',
  '## 阶段','', '| 开始 | 阶段 | ID | 直接配置 | 地点依据 | 行程线索 |','| --- | --- | --- | --- | --- | --- |',...stages,''
].join('\n')
const path='docs/ACTION-COVERAGE.md'
if (process.argv.includes('--check')) {
  assert.ok(readFileSync(path,'utf8').replaceAll('\r\n','\n')===report,'请运行 npm run audit:actions 更新核查表')
} else writeFileSync(path,report)
console.log(summary)
