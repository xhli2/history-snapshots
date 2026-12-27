// Offline design preview. Does not alter the timeline or map.
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const read = path => JSON.parse(readFileSync(path, 'utf8'))
const catalog = read('docs/templates/catalog.json')
const live = process.argv[2] === 'src/data/actionTemplates.json'
const occupied = []
const plans = read(process.argv[2] ?? 'docs/templates/examples.json')
const events = readdirSync('src/data/events', {recursive:true})
  .filter(name => name.endsWith('.json')).flatMap(name => read('src/data/events/' + name))
const byId = list => new Map(list.map(item => [item.id,item]))
const units = byId(read('src/data/units.json'))
const regions = byId(read('src/data/regions.json'))
const lines = byId(read('src/data/railways.json'))
if (live) {
  const seen = new Set()
  for (const m of read('src/data/routeEvidence.json')) {
    const key = m.unitId+'/'+m.date
    assert.ok(!seen.has(key) && units.get(m.unitId)?.keyframes.some(k=>k.date===m.date && k.lonLat),'重复或缺少路线坐标 '+key)
    assert.ok(m.label?.trim() && m.source?.trim() && new URL(m.url).protocol==='https:','缺少路线出处 '+key)
    seen.add(key)
  }
  for (const [id,d] of Object.entries(read('src/data/sectorDiagrams.json'))) {
    assert.ok(regions.has(id) && units.has(d.attackerId) && units.has(d.defenderId) && d.groups.length,'无效编成示意 '+id)
  }
}
const seen = new Set()
function day(value) {
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0,10) === value, '日期无效 '+value)
  return value
}
assert.ok(Array.isArray(plans) && plans.length, "至少需要一组配置")
for (const {eventId,stageId,actions} of plans) {
  const event = events.find(e=>e.id===eventId)
  assert.ok(event,'事件不存在 '+eventId)
  const stage = stageId ? event.childStages?.find(s=>s.id===stageId) : event
  assert.ok(stage,'阶段不存在 '+stageId)
  const key = stageId ? eventId+'/'+stageId : eventId
  assert.ok(!seen.has(key) && Array.isArray(actions) && actions.length,key+' 重复或缺少行动')
  seen.add(key)
  console.log(key)
  for (const action of actions) {
    for (const name of Object.keys(action)) {
      assert.ok(['template','context','unitAnchor','siteKind','from','to','label','review','units','targets','region','points','railway','previousUnit','trailFrom'].includes(name),'未知字段 '+name)
    }
    if (action.context) {
      assert.ok(['march','pursuit','withdraw'].includes(action.template) && action.to &&
        action.context.note?.trim() && new URL(action.context.url).protocol==='https:', '路线背景需注明来源和解锁日期')
    }
    if (action.unitAnchor!==undefined) {
      assert.ok(action.unitAnchor===true && ['sail','landing'].includes(action.template) &&
        action.units?.length===1 && action.from && action.from===action.to &&
        units.get(action.units[0])?.keyframes?.some(k=>k.date===action.from && k.lonLat),'船运锚点须对应当日参战单位坐标')
    }
    if (action.siteKind !== undefined) assert.ok(action.template==='point' && action.siteKind==='engage', '地点行动类型无效')
    for (const ids of [action.units,action.targets,action.points]) {
      if (ids !== undefined) assert.ok(Array.isArray(ids) && new Set(ids).size===ids.length,'引用必须为不重复的数组')
    }
    if (live) {
      assert.ok(['objective','march','pursuit','cross','siege','assault','blocking','withdraw','handover','engage','point','sail','landing'].includes(action.template) && !action.review,'未接入或待核模板')
      if (!['march','pursuit'].includes(action.template)) assert.ok(stageId,'须绑定战役阶段')
      if (['sail','landing'].includes(action.template)) {
        assert.ok((action.unitAnchor || stage.battleMarker?.lonLat) && !action.region,'渡海或登陆须沿用已有事件坐标')
        assert.ok(action.units?.every(id=>stage.unitIds?.includes(id)),'须核对参战部队与阶段记录')
      }
      if (action.template==='objective') assert.ok(stage.regionId && !action.region &&
        action.units.every(id=>stage.unitIds?.includes(id)), '目标区域和部队须来自阶段')
      if (action.template==='siege') {
        assert.ok(event.patches.encirclement && stage.regionId && !action.region,'合围需有包围配置，目标沿用阶段地点')
      }
      if (action.template==='pursuit') assert.ok(action.targets?.length,'追击必须明确目标')
      assert.ok(action.template==='point' ? action.units?.length===0 : action.units?.length,'部队绑定与行动类型不符')
    }
    const spec = catalog[action.template]
    assert.ok(spec?.requires, '模板不存在 '+action.template)
    const from = day(action.from ?? stage.date)
    const end = stage.endDate ?? event.endDate ?? stage.date
    const to = day(action.to ?? end)
    assert.ok(stage.date<=from && from<=to && to<=end,'行动超出阶段 '+from)
    if (action.trailFrom) {
      assert.ok(day(action.trailFrom)<=from && action.units.every(id=>units.get(id)?.keyframes?.some(k=>k.date===action.trailFrom)),'缺少已知行程起点')
    }
    const actors = action.units ?? stage.unitIds ?? []
    const targets = action.targets ?? stage.targetUnitIds ?? []
    const region = action.region ?? stage.regionId ?? event.regionIds?.[0]
    if (action.previousUnit) {
      const prior = units.get(action.previousUnit)
      const next = units.get(actors[0])
      assert.ok(prior?.activeUntil && next?.activeFrom && actors.length===1 && action.template==='march')
      assert.equal(Date.parse(next.activeFrom)-Date.parse(prior.activeUntil),86400000,'交接日期不连续')
      assert.deepEqual(prior.keyframes.at(-1).lonLat,next.keyframes[0].lonLat,'交接位置不一致')
    }
    const req = spec.requires
    if (['site','opposedSite'].includes(req)) assert.ok(stage.battleMarker?.lonLat && !action.region || regions.has(region),'缺地点 '+region)
    if (req==='railway') assert.ok(lines.has(action.railway),'缺铁路线')
    if (['opposedRoute','opposedSite'].includes(req)) assert.ok(targets.length,'缺对方')
    if (['route','opposedRoute','opposedSite','crossings'].includes(req)) assert.ok(actors.length,'缺行动部队')
    for (const id of [...actors,...targets]) {
      const unit = units.get(id)
      assert.ok(unit && (!unit.activeFrom || unit.activeFrom<=to) && (!unit.activeUntil || unit.activeUntil>=from),'部队展示期无交集 '+id)
      if (['route','opposedRoute'].includes(req) && actors.includes(id))
        assert.ok(unit.keyframes?.some((k,i,a)=>i && a[i-1].date<to && k.date>(action.trailFrom ?? from)),'无相交行程 '+id)
    }
    if (live && ['route','opposedRoute'].includes(req)) for (const id of actors) {
      assert.ok(!occupied.some(x=>x.id===id && x.from<=to && x.to>=from),'机动时段冲突 '+id)
      occupied.push({id,from,to})
    }
    if (req==='crossings') {
      assert.ok(action.points?.length,'缺渡点')
      for (const id of action.points) {
        const point = stage.crossingPoints?.find(p=>p.id===id)
        assert.ok(point && (point.startDate ?? stage.date)<=to,'渡点无效 '+id)
        console.log('  渡点', id, [point.startDate ?? stage.date,from].sort()[1])
      }
    }
    console.log(' ',from,to,spec.name,action.label ?? '',spec.overview,'→',spec.detail)
    if (action.review) console.log('  待核',action.review)
  }
}
console.log('通过 '+seen.size+' 组结构检查。史实和画面需另行核对。')
