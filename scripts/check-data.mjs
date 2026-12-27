#!/usr/bin/env node
/**
 * Offline schema, WGS84 bounds, enum, lifecycle, and cross-reference validator for history-snapshots (v20, 3-tier ERROR/WARNING/INFO).
 * Usage:
 *   npm run check-data
 */
import { projectStory } from '../src/engine/locks.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../src/data');

const VALID_CONFIDENCE = new Set(['confirmed', 'estimated', 'disputed']);
const VALID_CATEGORIES = new Set(['campaign', 'conference', 'policy', 'character']);
const VALID_EVENT_TYPES = new Set(['character_move', 'military_move', 'policy', 'region_update', 'encirclement', 'conference', 'theater_campaign']);
const VALID_DATE_PRECISIONS = new Set(['day', 'month', 'season', 'year']);
const VALID_SOURCE_TYPES = new Set(['archive', 'chronicle', 'monograph', 'memoir', 'reference']);
const VALID_COMMAND_SYMBOLS = new Set(['square', 'diamond', 'triangle', 'circle']);
const VALID_OUTCOMES = new Set(['eliminated', 'defected', 'peaceful', 'withdrew']);
const VALID_TRANSFER_MODES = new Set(['rail', 'march', 'sea', 'air']);
const VALID_LINEAGE_TYPES = new Set(['rename', 'reorganize', 'split', 'merge']);
const VALID_ARC_TASKS = new Set(['siege', 'blocking']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const errors = [];
const warnings = [];
const infos = [];

function fail(msg) {
  errors.push(msg);
}

function warn(msg) {
  warnings.push(msg);
}

function info(msg) {
  infos.push(msg);
}

async function readJson(relPath) {
  const full = path.join(DATA_DIR, relPath);
  const raw = await fs.readFile(full, 'utf-8');
  return JSON.parse(raw);
}

function checkLonLat(coord, ctx) {
  if (!Array.isArray(coord) || coord.length !== 2) {
    fail(`[坐标格式] ${ctx}: 应为 [lon, lat]，实际为 ${JSON.stringify(coord)}`);
    return;
  }
  const [lon, lat] = coord;
  if (typeof lon !== 'number' || typeof lat !== 'number' || lon < 72 || lon > 136 || lat < 17 || lat > 55) {
    fail(`[坐标越界] ${ctx}: ${JSON.stringify(coord)} 超出中国 WGS84 范围`);
  }
}

function checkSources(sources, ctx) {
  if (!Array.isArray(sources) || sources.length === 0) {
    warn(`[缺少史料] ${ctx} 尚未填写 sources`);
    return;
  }
  for (const s of sources) {
    if (!s?.title) fail(`[史料字段] ${ctx}: source 缺少 title`);
    if (s?.type && !VALID_SOURCE_TYPES.has(s.type)) {
      fail(`[史料类型] ${ctx}: 无效 source.type = ${s.type}`);
    }
    if (s?.url !== undefined && !/^https?:\/\/\S+$/i.test(s.url)) {
      fail(`[史料链接] ${ctx}: 无效 source.url = ${s.url}`);
    }
  }
}

function checkGeoJson(geo, label) {
  if (geo?.type !== 'FeatureCollection' || !Array.isArray(geo.features)) {
    fail(`[GeoJSON] ${label}: 不是有效的 FeatureCollection`);
    return;
  }
  geo.features.forEach((f, idx) => {
    const geom = f?.geometry;
    if (!geom) {
      fail(`[GeoJSON] ${label}[${idx}]: 缺少 geometry`);
      return;
    }
    if (geom.type === 'Polygon') {
      for (const ring of geom.coordinates) {
        for (const pt of ring) checkLonLat(pt, `${label}[${idx}]`);
      }
    } else if (geom.type === 'LineString') {
      for (const pt of geom.coordinates) checkLonLat(pt, `${label}[${idx}]`);
    }
  });
}

async function collectEventFiles(dir, prefix = '') {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const ent of entries) {
    const rel = path.join(prefix, ent.name);
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      files.push(...(await collectEventFiles(full, rel)));
    } else if (ent.name.endsWith('.json')) {
      if (prefix === '' && /^\d{4}\.json$/.test(ent.name)) {
        fail(`[过期扁平文件] events/${rel} 应迁移至 events/YYYY/*.json 子目录并删除旧文件`);
      }
      files.push(rel);
    }
  }
  return files.sort();
}

async function main() {
  const [factions, regions, units, characters, railways, terrain, histProvinces, forceBalance, geoModern, geo1947] =
    await Promise.all([
      readJson('factions.json'),
      readJson('regions.json'),
      readJson('units.json'),
      readJson('characters.json'),
      readJson('railways.json'),
      readJson('terrain.json'),
      readJson('historicalProvinces.json'),
      readJson('forceBalance.json'),
      readJson('chinaProvinces.geojson'),
      readJson('chinaProvinces1947.geojson'),
    ]);
  const [garrisons, hqTimelines, ordersOfBattle, campaignSnapshots, formations] = await Promise.all([readJson('garrisons.json'), readJson('hqTimelines.json'), readJson('ordersOfBattle.json'), readJson('campaignSnapshots.json'), readJson('formations.json')]);

  checkGeoJson(geoModern, 'chinaProvinces.geojson');
  checkGeoJson(geo1947, 'chinaProvinces1947.geojson');

  // Validate terrain.json
  const riverIds = new Set();
  for (const r of terrain?.rivers || []) {
    if (riverIds.has(r.id)) fail(`[重复ID] terrain.river: ${r.id}`);
    riverIds.add(r.id);
    if (!Array.isArray(r.coords) || r.coords.length < 2) {
      fail(`[地形字段] terrain.river:${r.id} 至少需要 2 个坐标点`);
    } else {
      for (const pt of r.coords) checkLonLat(pt, `terrain.river:${r.id}`);
    }
  }
  const mtnIds = new Set();
  for (const m of terrain?.mountains || []) {
    if (mtnIds.has(m.id)) fail(`[重复ID] terrain.mountain: ${m.id}`);
    mtnIds.add(m.id);
    if (!Array.isArray(m.coords) || m.coords.length < 2) {
      fail(`[地形字段] terrain.mountain:${m.id} 至少需要 2 个坐标点`);
    } else {
      for (const pt of m.coords) checkLonLat(pt, `terrain.mountain:${m.id}`);
    }
  }

  const factionIds = new Set();
  for (const f of factions) {
    if (factionIds.has(f.id)) fail(`[重复ID] faction: ${f.id}`);
    factionIds.add(f.id);
  }

  const regionIds = new Set();
  for (const r of regions) {
    if (regionIds.has(r.id)) fail(`[重复ID] region: ${r.id}`);
    regionIds.add(r.id);
    checkLonLat(r.lonLat, `region:${r.id}`);
    if (!factionIds.has(r.initialPointOwner)) fail(`[引用错误] region:${r.id} initialPointOwner=${r.initialPointOwner}`);
    if (!factionIds.has(r.initialSurfaceOwner)) fail(`[引用错误] region:${r.id} initialSurfaceOwner=${r.initialSurfaceOwner}`);
    const eb = r.economyBreakdown;
    if (!eb || typeof eb.industrial !== 'number' || typeof eb.commerceRail !== 'number' || typeof eb.agriculture !== 'number' || typeof eb.warModifier !== 'number') {
      fail(`[字段缺失] region:${r.id} 缺少完整 4 项 economyBreakdown`);
    }
    if (r.confidence && !VALID_CONFIDENCE.has(r.confidence)) {
      fail(`[枚举错误] region:${r.id} confidence=${r.confidence}`);
    }
  }
  for (const r of regions) {
    for (const n of r.neighbors || []) {
      if (!regionIds.has(n)) fail(`[引用错误] region:${r.id} neighbor=${n}`);
    }
  }

  const unitIds = new Set();
  for (const u of units) {
    if (unitIds.has(u.id)) fail(`[重复ID] unit: ${u.id}`);
    unitIds.add(u.id);
    if (!factionIds.has(u.factionId)) fail(`[引用错误] unit:${u.id} factionId=${u.factionId}`);
    if (!regionIds.has(u.initialRegionId)) fail(`[引用错误] unit:${u.id} initialRegionId=${u.initialRegionId}`);
    if (!DATE_RE.test(u.activeFrom || '') || !DATE_RE.test(u.activeUntil || '')) {
      fail(`[生命周期] unit:${u.id} 必须填写有效的 YYYY-MM-DD activeFrom 与 activeUntil`);
    } else if (u.activeFrom > u.activeUntil) {
      fail(`[生命周期] unit:${u.id} activeFrom (${u.activeFrom}) 晚于 activeUntil (${u.activeUntil})`);
    }
    if (u.commandGroup && !VALID_COMMAND_SYMBOLS.has(u.commandGroup.symbol)) {
      fail(`[枚举错误] unit:${u.id} commandGroup.symbol=${u.commandGroup.symbol}`);
    }
    if (u.outcome && !VALID_OUTCOMES.has(u.outcome)) fail(`[枚举错误] unit:${u.id} outcome=${u.outcome}`);
    if (u.resolvedAt && !DATE_RE.test(u.resolvedAt)) fail(`[日期格式] unit:${u.id} resolvedAt=${u.resolvedAt}`);
    if (!VALID_CONFIDENCE.has(u.confidence)) fail(`[枚举错误] unit:${u.id} confidence=${u.confidence}`);
    checkSources(u.sources, `unit:${u.id}`);
  }
  const railIds = new Set();
  for (const line of railways) {
    if (railIds.has(line.id)) fail(`[重复ID] railway: ${line.id}`);
    railIds.add(line.id);
    if (!line.strategicNote || typeof line.strategicNote !== 'string') {
      fail(`[铁路字段] railway:${line.id} 缺少 strategicNote`);
    }
    for (const seg of line.segments || []) {
      if (!regionIds.has(seg.fromRegionId)) fail(`[引用错误] railway:${seg.id} fromRegionId=${seg.fromRegionId}`);
      if (!regionIds.has(seg.toRegionId)) fail(`[引用错误] railway:${seg.id} toRegionId=${seg.toRegionId}`);
      for (const pt of seg.coords || []) checkLonLat(pt, `railway:${seg.id}`);
    }
  }

  for (const u of units) {
    if (u.parentUnitId && !unitIds.has(u.parentUnitId)) {
      fail(`[引用错误] unit:${u.id} parentUnitId=${u.parentUnitId}`);
    }
    if (!Array.isArray(u.keyframes) || u.keyframes.length === 0) {
      fail(`[闲置部队] unit:${u.id} 缺少 keyframes 动画关键帧`);
    }
    for (const kf of u.keyframes || []) {
      if (kf.transferMode && !VALID_TRANSFER_MODES.has(kf.transferMode)) {
        fail(`[枚举错误] unit:${u.id} keyframe.transferMode=${kf.transferMode}`);
      }
      if (kf.railRouteId && !railIds.has(kf.railRouteId)) {
        fail(`[引用错误] unit:${u.id} keyframe.railRouteId=${kf.railRouteId}`);
      }
    }
    for (const ref of u.predecessors || []) {
      if (!unitIds.has(ref.unitId)) fail(`[谱系引用错误] unit:${u.id} predecessor=${ref.unitId}`);
      if (!VALID_LINEAGE_TYPES.has(ref.type)) fail(`[谱系类型错误] unit:${u.id} predecessor.type=${ref.type}`);
    }
    for (const ref of u.successors || []) {
      if (!unitIds.has(ref.unitId)) fail(`[谱系引用错误] unit:${u.id} successor=${ref.unitId}`);
      if (!VALID_LINEAGE_TYPES.has(ref.type)) fail(`[谱系类型错误] unit:${u.id} successor.type=${ref.type}`);
    }
  }

  const charIds = new Set();
  for (const c of characters) {
    if (charIds.has(c.id)) fail(`[重复ID] character: ${c.id}`);
    charIds.add(c.id);
    if (!factionIds.has(c.factionId)) fail(`[引用错误] character:${c.id} factionId=${c.factionId}`);
    const VALID_AVATARS = new Set(['mao', 'zhou', 'chiang', 'liu_deng', 'star', 'scroll']);
    if (c.avatarId != null && !VALID_AVATARS.has(c.avatarId)) fail(`[人物头像] character:${c.id} avatarId=${c.avatarId}`);
  }

  for (const hp of histProvinces) {
    checkLonLat(hp.lonLat, `historicalProvince:${hp.id}`);
  }

  const eventFiles = await collectEventFiles(path.join(DATA_DIR, 'events'));
  const allEvents = [];
  const eventIds = new Set();

  for (const rel of eventFiles) {
    const list = await readJson(path.join('events', rel));
    if (!Array.isArray(list)) {
      fail(`[事件格式] events/${rel} 必须为数组`);
      continue;
    }
    for (const e of list) {
      if (eventIds.has(e.id)) fail(`[重复ID] event: ${e.id}`);
      eventIds.add(e.id);
      allEvents.push(e);
      if (!VALID_CATEGORIES.has(e.category)) fail(`[枚举错误] event:${e.id} category=${e.category}`);
      if (!VALID_EVENT_TYPES.has(e.type)) fail(`[类型枚举错误] event:${e.id} type=${e.type}`);
      if (e.datePrecision && !VALID_DATE_PRECISIONS.has(e.datePrecision)) fail(`[日期精度枚举] event:${e.id} datePrecision=${e.datePrecision}`);
      if (!VALID_CONFIDENCE.has(e.confidence)) fail(`[枚举错误] event:${e.id} confidence=${e.confidence}`);
      checkSources(e.sources, `event:${e.id}`);
      for (const rid of e.regionIds || []) {
        if (!regionIds.has(rid)) fail(`[引用错误] event:${e.id} regionId=${rid}`);
      }
      if (e.theaterCenterLonLat) checkLonLat(e.theaterCenterLonLat, `event:${e.id}:theaterCenterLonLat`);
      for (const st of e.childStages || []) {
        for (const bl of st.blockadeLines || []) {
          if (!bl.id || !bl.label) fail(`[封锁线] event:${e.id}/${st.id} 缺少 id 或 label`);
          if (!Array.isArray(bl.coords) || bl.coords.length < 2) {
            fail(`[封锁线] event:${e.id}/${st.id}/${bl.id} 至少需要 2 个坐标点`);
          } else {
            for (const pt of bl.coords) checkLonLat(pt, `blockadeLine:${bl.id}`);
          }
          if (bl.breakDate && !DATE_RE.test(bl.breakDate)) {
            fail(`[日期格式] blockadeLine:${bl.id} breakDate=${bl.breakDate}`);
          }
        }
      }
      for (const st of e.childStages || []) {
        if (st.regionId && !regionIds.has(st.regionId)) {
          fail(`[引用错误] event:${e.id}:stage:${st.id} regionId=${st.regionId}`);
        }
        for (const uid of st.encircledUnitIds ?? []) {
          if (!unitIds.has(uid) || !st.targetUnitIds?.includes(uid)) fail('[包围对象] ' + st.id + ' / ' + uid);
        }
        if (st.resultDate && (!DATE_RE.test(st.resultDate) || st.resultDate < st.date || st.resultDate > (st.endDate ?? e.endDate ?? st.date))) {
          fail('[阶段结果日期] ' + st.id);
        }
        if (st.blockingPointLonLat) checkLonLat(st.blockingPointLonLat, `event:${e.id}:stage:${st.id}:blockingPoint`);
        for (const cp of st.crossingPoints || []) {
          if (cp.startDate != null && (!/^\d{4}-\d{2}-\d{2}$/.test(cp.startDate) ||
              cp.startDate < st.date || cp.startDate > (st.endDate ?? e.endDate ?? st.date))) {
            fail('渡口启用日期超出阶段范围 ' + cp.id);
          }
          checkLonLat(cp.lonLat, `event:${e.id}:stage:${st.id}:crossing:${cp.id}`);
        }
        if (st.supplyFromRegionId && !regionIds.has(st.supplyFromRegionId)) {
          fail(`[引用错误] event:${e.id}:stage:${st.id} supplyFromRegionId=${st.supplyFromRegionId}`);
        }
        for (const arc of st.arcSegments || []) {
          if (!VALID_ARC_TASKS.has(arc.task)) fail(`[枚举错误] event:${e.id}:stage:${st.id}:arc:${arc.id} task=${arc.task}`);
          if (!unitIds.has(arc.unitId)) fail(`[引用错误] event:${e.id}:stage:${st.id}:arc:${arc.id} unitId=${arc.unitId}`);
        }
      }
      const p = e.patches || {};
      if (p.characterMove) {
        if (!charIds.has(p.characterMove.characterId)) fail(`[引用错误] event:${e.id} characterId=${p.characterMove.characterId}`);
        if (!regionIds.has(p.characterMove.fromRegionId)) fail(`[引用错误] event:${e.id} fromRegionId=${p.characterMove.fromRegionId}`);
        if (!regionIds.has(p.characterMove.toRegionId)) fail(`[引用错误] event:${e.id} toRegionId=${p.characterMove.toRegionId}`);
        for (const wp of p.characterMove.waypointsLonLat || []) checkLonLat(wp, `event:${e.id}:waypoint`);
      }
      if (p.militaryMove) {
        if (!unitIds.has(p.militaryMove.unitId)) fail(`[引用错误] event:${e.id} unitId=${p.militaryMove.unitId}`);
        if (!regionIds.has(p.militaryMove.fromRegionId)) fail(`[引用错误] event:${e.id} fromRegionId=${p.militaryMove.fromRegionId}`);
        if (!regionIds.has(p.militaryMove.toRegionId)) fail(`[引用错误] event:${e.id} toRegionId=${p.militaryMove.toRegionId}`);
      }
      if (p.policy) {
        if (!factionIds.has(p.policy.factionId)) fail(`[引用错误] event:${e.id} policy.factionId=${p.policy.factionId}`);
        for (const rid of p.policy.affectedRegionIds || []) {
          if (!regionIds.has(rid)) fail(`[引用错误] event:${e.id} affectedRegionId=${rid}`);
        }
        for (const d of p.policy.regionDeltas || []) {
          if (!regionIds.has(d.regionId)) fail(`[引用错误] event:${e.id} regionDelta.regionId=${d.regionId}`);
        }
      }
      if (p.encirclement) {
        if (!regionIds.has(p.encirclement.regionId)) {
          fail(`[引用错误] event:${e.id} encirclement.regionId=${p.encirclement.regionId}`);
        }
        for (const cid of p.encirclement.convergingFromRegionIds || []) {
          if (!regionIds.has(cid)) fail(`[引用错误] event:${e.id} convergingFromRegionId=${cid}`);
        }
        if (p.encirclement.blockingPointLonLat) {
          checkLonLat(p.encirclement.blockingPointLonLat, `event:${e.id}:encirclement.blockingPoint`);
        }
      }
    }
  }

  if (!Array.isArray(forceBalance) || forceBalance.length < 2) {
    fail('[兵力态势] forceBalance.json 至少需要 2 个时间节点');
  } else {
    for (const fb of forceBalance) {
      if (!DATE_RE.test(fb.date || '') || typeof fb.kmtWan !== 'number' || typeof fb.cpcWan !== 'number') {
        fail(`[兵力态势] 无效节点: ${JSON.stringify(fb)}`);
      }
    }
  }

  const narratives=await readJson('narratives.json');
  for (const [id,story] of Object.entries(narratives)) {
    const event=allEvents.find(e=>e.id===id);
    if (!event?.endDate || event.title!==story.title || !event.sources.length) {fail('叙事事件或来源无效 '+id);continue}
    const valid=d=>/^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
    if (!story.background?.trim() || !story.objectives?.trim() || !story.impact?.trim() || !story.limit?.trim()) fail('缺少叙事字段 '+id);
    for (const link of story.relations) {
      const target=allEvents.find(e=>e.id===link.target);
      if (!target || target.id===id || !link.note?.trim() || !valid(link.unlock) || link.unlock<target.date || link.unlock<event.date) fail('事件关系提前解锁 '+id);
    }
    for (const t of story.turns) {
      if (!valid(t.date)||t.date<event.date||t.date>event.endDate||!Number.isInteger(t.priority)||
          (t.region ? !regionIds.has(t.region) : !event.childStages.some(s=>s.crossingPoints?.some(p=>p.id===t.crossing)))) fail('无效转折 '+id);
    }
    for (let day=event.date;day<=event.endDate;day=new Date(Date.parse(day)+86400000).toISOString().slice(0,10)) {
      const review=projectStory(event,story,allEvents,day,true);
      const card=projectStory(event,story,allEvents,day,false);
      if (day===event.endDate && !card.result) fail('结果到期未解锁 '+id);
      if (!review.result || review.links.length!==story.relations.length ||
          card.links.some(l=>l.unlock>day||l.date>day) || card.turns.some(t=>t.date>day) ||
          (day<event.endDate && [story.impact,event.summary].some(value=>JSON.stringify(card).includes(value)))) fail('回顾切回进程时锁定失败 '+id);

      if (day<event.endDate && (card.result || /全歼|战果|战役胜利/.test(card.title))) fail('提前显示战果 '+id);
      for (const link of story.relations) {
        const target=allEvents.find(e=>e.id===link.target);
        if (target && day<link.unlock && [target.title,target.milestoneLabel].filter(Boolean).some(name=>JSON.stringify(card).includes(name))) fail('提前透露关联标题 '+id+' '+day);
      }
    }
  }
  for (const e of allEvents) {
    if (e.parentEventId) {
      if (e.parentEventId === e.id) fail(`[父事件自环] event:${e.id} parentEventId 指向自身`);
      else if (!eventIds.has(e.parentEventId)) fail(`[父事件引用] event:${e.id} parentEventId=${e.parentEventId}`);
    }
    if (e.parentId && !eventIds.has(e.parentId)) {
      fail(`[引用错误] event:${e.id} parentId=${e.parentId}`);
    }
    for (const rid of e.relatedEventIds || []) {
      if (!eventIds.has(rid)) fail(`[引用错误] event:${e.id} relatedEventId=${rid}`);
    }
  }


  const garrisonIds = new Set();
  for (const g of garrisons || []) {
    if (!g.id || garrisonIds.has(g.id)) fail(`[驻军] 重复或缺失 id: ${g.id}`);
    garrisonIds.add(g.id);
    if (!regionIds.has(g.regionId)) fail(`[驻军引用] garrison:${g.id} regionId=${g.regionId}`);
    if (!factionIds.has(g.factionId)) fail(`[驻军引用] garrison:${g.id} factionId=${g.factionId}`);
    if (!DATE_RE.test(g.from) || !DATE_RE.test(g.to) || g.from > g.to) {
      fail(`[驻军日期] garrison:${g.id} ${g.from}..${g.to}`);
    }
    if (!Array.isArray(g.leaders) || g.leaders.length === 0) {
      fail(`[驻军] garrison:${g.id} 缺少 leaders`);
    }
  }

  for (const hq of hqTimelines || []) {
    if (!hq.id || !hq.name || !factionIds.has(hq.factionId)) {
      fail(`[中枢] hq:${hq.id} 字段异常`);
    }
    if (!Array.isArray(hq.stages) || hq.stages.length === 0) {
      fail(`[中枢] hq:${hq.id} 缺少 stages`);
    }
    for (const st of hq.stages || []) {
      if (!regionIds.has(st.regionId)) fail(`[中枢引用] hq:${hq.id} regionId=${st.regionId}`);
      if (!DATE_RE.test(st.from) || !DATE_RE.test(st.to) || st.from > st.to) {
        fail(`[中枢日期] hq:${hq.id} ${st.from}..${st.to}`);
      }
    }
  }


  // v12: Strict event-stage battleMarker & date-window alignment check
  const VALID_BATTLE_KINDS = new Set(['landing', 'arrival', 'ambush', 'siege', 'supply', 'victory', 'retreat', 'peaceful']);
  let battleMarkerCount = 0;
  for (const evt of allEvents) {
    const evtEnd = evt.endDate || evt.date;
    for (const st of evt.childStages || []) {
      const stEnd = st.endDate || evtEnd;
      if (st.date < evt.date || stEnd > evtEnd) {
        fail(`[阶段日期越界] ${evt.id}/${st.id}: ${st.date}..${stEnd} 超出事件 ${evt.date}..${evtEnd}`);
      }
      if (st.battleMarker) {
        battleMarkerCount++;
        const bm = st.battleMarker;
        if (bm.lonLat) checkLonLat(bm.lonLat, st.id);
        for (const uid of st.unitIds || []) {
        if (!unitIds.has(uid)) fail(`[阶段部队引用] ${evt.id}/${st.id}: unitId=${uid} 不存在`);
      }
      for (const tuid of st.targetUnitIds || []) {
        if (!unitIds.has(tuid)) fail(`[阶段目标部队引用] ${evt.id}/${st.id}: targetUnitId=${tuid} 不存在`);
      }
      if (!VALID_BATTLE_KINDS.has(bm.kind)) {
          fail(`[战斗脉冲枚举] ${evt.id}/${st.id}: 无效 battleMarker.kind=${bm.kind}`);
        }
        if (!bm.label || !bm.label.trim()) {
          fail(`[战斗脉冲标签] ${evt.id}/${st.id}: 缺少 battleMarker.label`);
        }
        if (!bm.lonLat && (!st.regionId || !regionIds.has(st.regionId))) {
          fail(`[战斗脉冲坐标] ${evt.id}/${st.id}: 既无 lonLat 也无有效 regionId`);
        }
      }
    }
  }


  // v12: Validate ordersOfBattle.json foreign keys & required strengthBasis
  const oobIds = new Set();
  for (const o of ordersOfBattle || []) {
    if (!o.id || oobIds.has(o.id)) fail(`[OOB重复] id=${o.id}`);
    oobIds.add(o.id);
    for (const word of [o.displayName,o.role,o.subUnitsNote,o.strengthBasis].join(' ').match(/[a-zA-Z0-9]+(?:_[a-zA-Z0-9]+)+/g)??[]) {
      if(unitIds.has(word)) fail('战斗序列文案含内部编号 '+o.id+' '+word);
    }
    for (const link of o.commandLinks??[]) {
      const event=allEvents.find(e=>e.id===o.eventId);
      const scope=o.stageId ? event?.childStages?.find(s=>s.id===o.stageId) : event;
      const from=link.from??scope?.date, to=link.to??scope?.endDate??scope?.date;
      if (!scope || !o.sources?.length || !link.units.length || link.units.some(id=>!unitIds.has(id)) ||
        !['战役指挥','临时配属','协同作战'].includes(link.kind) || from>to || from<scope.date ||
        to>(scope.endDate??scope.date)) fail('指挥关系范围或来源有误 '+o.id);
    }
    if (!eventIds.has(o.eventId)) fail(`[OOB引用] oob:${o.id} eventId=${o.eventId}`);
    if (!factionIds.has(o.sideFactionId)) fail(`[OOB引用] oob:${o.id} sideFactionId=${o.sideFactionId}`);
    if (o.formationUnitId && !unitIds.has(o.formationUnitId)) fail(`[OOB引用] oob:${o.id} formationUnitId=${o.formationUnitId}`);
    if (o.formationUnitId) {
      const unit = (units || []).find(u => u.id === o.formationUnitId);
      const hay = `${unit?.fullName ?? ''} ${unit?.shortLabel ?? ''}`;
      const designations = [...String(o.displayName || '').matchAll(/整编第(\d+)师|第(\d+)兵团/g)];
      for (const m of designations) {
        const token = m[1] ? `整编第${m[1]}师` : `第${m[2]}兵团`;
        if (unit && !hay.includes(token) && !hay.includes(m[1] || m[2])) {
          fail(`[OOB番号] oob:${o.id} 显示名含 ${token}，但 formationUnitId=${o.formationUnitId} 名称未对应`);
        }
      }
    }
    if (!o.strengthBasis || !String(o.strengthBasis).trim()) fail(`[OOB口径] oob:${o.id} 缺少 strengthBasis`);
    if (o.strengthWan !== null && o.strengthWan !== undefined && typeof o.strengthWan !== 'number') {
      fail(`[OOB兵力] oob:${o.id} strengthWan 应为数字或 null`);
    }
    if (!VALID_CONFIDENCE.has(o.confidence)) fail(`[OOB置信度] oob:${o.id} confidence=${o.confidence}`);
    checkSources(o.sources, `oob:${o.id}`);
  }


  // v12: Ghost-unit check (eliminated/defected/withdrew units lingering >12 days past last keyframe)
  const MS_DAY = 86400000;
  for (const u of units || []) {
    if (u.outcome === 'eliminated' || u.outcome === 'defected' || u.outcome === 'withdrew') {
      const kfs = u.keyframes || [];
      if (kfs.length > 0 && DATE_RE.test(u.activeUntil)) {
        const lastDate = kfs[kfs.length - 1].date;
        const diffDays = Math.round((Date.parse(u.activeUntil + 'T00:00:00Z') - Date.parse(lastDate + 'T00:00:00Z')) / MS_DAY);
        if (diffDays > 12) {
          warn(`[幽灵单位] unit:${u.id} outcome=${u.outcome} lastKf=${lastDate} activeUntil=${u.activeUntil} (+${diffDays}天)`);
        }
      }
    }
  }


  // v12: Final ownership sanity check at 1951-11-01 (all mainland regions must be cpc except taipei)
  const finalState = new Map();
  for (const r of regions || []) {
    finalState.set(r.id, { pt: r.initialPointOwner, sf: r.initialSurfaceOwner });
  }
  const sortedEvts = [...allEvents].sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id));
  for (const e of sortedEvts) {
    for (const ru of e.patches?.regionUpdates || []) {
      if (!DATE_RE.test(ru.effectiveDate ?? '') || ru.effectiveDate < e.date || ru.effectiveDate > (e.endDate ?? e.date)) {
        fail('[区域生效日期] ' + e.id + '/' + ru.regionId + ' ' + ru.effectiveDate);
      }
      const st = finalState.get(ru.regionId);
      if (st) {
        if (ru.pointOwner) st.pt = ru.pointOwner;
        if (ru.surfaceOwner) st.sf = ru.surfaceOwner;
      }
    }
  }
  for (const [rid, st] of finalState.entries()) {
    if (rid === 'taipei') continue;
    if (st.pt !== 'cpc' || st.sf !== 'cpc') {
      warn(`[终点归属] region:${rid} 1951-11-01 仍为 ${st.pt}/${st.sf}`);
    }
  }


  // v12: Validate ordersOfBattle[].stageId & campaignSnapshots.json
  const stagesByEvent = new Map();
  for (const evt of allEvents) {
    stagesByEvent.set(evt.id, new Set((evt.childStages || []).map((s) => s.id)));
  }
  for (const o of ordersOfBattle || []) {
    if (o.stageId) {
      const sids = stagesByEvent.get(o.eventId);
      if (!sids || !sids.has(o.stageId)) {
        fail(`[OOB阶段引用] oob:${o.id} stageId=${o.stageId} 不属于 ${o.eventId}`);
      }
    }
  }
  const VALID_PHASES = new Set(['pre', 'mid', 'post']);
  const METRIC_KEYS = ['engagedWan', 'casualtiesWan', 'capturedWan', 'uprisingWan', 'reorganizedWan'];
  const snapIds = new Set();
  for (const sn of campaignSnapshots || []) {
    if (!sn.id || snapIds.has(sn.id)) fail(`[快照重复] id=${sn.id}`);
    snapIds.add(sn.id);
    if (!eventIds.has(sn.eventId)) fail(`[快照引用] snap:${sn.id} eventId=${sn.eventId}`);
    if (sn.stageId && !stagesByEvent.get(sn.eventId)?.has(sn.stageId)) {
      fail(`[快照阶段引用] snap:${sn.id} stageId=${sn.stageId}`);
    }
    if (!VALID_PHASES.has(sn.phase)) fail(`[快照阶段枚举] snap:${sn.id} phase=${sn.phase}`);
    if (!DATE_RE.test(sn.date || '')) fail(`[快照日期] snap:${sn.id} date=${sn.date}`);
    if (!sn.strengthBasis || !String(sn.strengthBasis).trim()) fail(`[快照口径] snap:${sn.id} 缺少 strengthBasis`);
    if (!VALID_CONFIDENCE.has(sn.confidence)) fail(`[快照置信度] snap:${sn.id} confidence=${sn.confidence}`);
    for (const side of ['cpc', 'kmt']) {
      for (const mk of METRIC_KEYS) {
        const val = sn[side]?.[mk];
        if (val !== null && val !== undefined && typeof val !== 'number') {
          fail(`[快照数值] snap:${sn.id} ${side}.${mk}=${val} 应为数字或 null`);
        }
      }
    }
    checkSources(sn.sources, `snap:${sn.id}`);
  }


  // v12: Validate formations.json (required fields, foreign keys, dates, cycle detection)
  const VALID_FM_LEVELS = new Set(['hq', 'field_army', 'army_group', 'military_region', 'column', 'corps', 'division']);
  const fmMap = new Map();
  for (const f of formations || []) {
    if (!f.id || fmMap.has(f.id)) fail(`[编制重复] id=${f.id}`);
    fmMap.set(f.id, f);
  }
  for (const f of formations || []) {
    if (!f.name || !String(f.name).trim()) fail(`[编制字段] fm:${f.id} 缺少 name`);
    if (!factionIds.has(f.factionId)) fail(`[编制引用] fm:${f.id} factionId=${f.factionId}`);
    if (!VALID_FM_LEVELS.has(f.level)) fail(`[编制层级] fm:${f.id} level=${f.level}`);
    if (!DATE_RE.test(f.validFrom || '') || !DATE_RE.test(f.validUntil || '') || f.validFrom > f.validUntil) {
      fail(`[编制日期] fm:${f.id} ${f.validFrom}..${f.validUntil}`);
    }
    const parent = fmMap.get(f.parentFormationId);
    if (parent && (parent.validFrom > f.validFrom || parent.validUntil < f.validUntil)) {
      fail('[编制上级有效期] ' + f.id + ' / ' + parent.id);
    }
    if (f.parentFormationId && !fmMap.has(f.parentFormationId)) {
      fail(`[编制上级引用] fm:${f.id} parentFormationId=${f.parentFormationId}`);
    }
    for (const uid of f.linkedUnitIds || []) {
      if (!unitIds.has(uid)) fail(`[编制部队引用] fm:${f.id} linkedUnitId=${uid}`);
    }
    if (!VALID_CONFIDENCE.has(f.confidence)) fail(`[编制置信度] fm:${f.id} confidence=${f.confidence}`);
    checkSources(f.sources, `fm:${f.id}`);
    // Cycle detection
    const seen = new Set([f.id]);
    let cur = f.parentFormationId;
    while (cur) {
      if (seen.has(cur)) { fail(`[编制循环引用] fm:${f.id} 存在父级环路 -> ${cur}`); break; }
      seen.add(cur);
      cur = fmMap.get(cur)?.parentFormationId;
    }
  }


  // v18: Non-fatal data-quality WARNING / INFO telemetry
  const regNoSources = regions.filter((r) => !Array.isArray(r.sources) || r.sources.length === 0).length;
  const regNoConf = regions.filter((r) => !r.confidence).length;
  if (regNoSources > 0 || regNoConf > 0) {
    info(`[区域元数据] 缺 sources=${regNoSources}/${regions.length}, 缺 confidence=${regNoConf}/${regions.length}`);
  }
  const nullTroopUnits = units.filter((u) => u.initialTroopsWan === null || u.initialTroopsWan === undefined).length;
  if (nullTroopUnits > 0) {
    info(`[未量化兵力] units 中 initialTroopsWan 为 null 的单位=${nullTroopUnits}/${units.length}`);
  }
  const directed = new Set();
  for (const r of regions) {
    for (const n of r.neighbors || []) directed.add(`${r.id}->${n}`);
  }
  let asymCount = 0;
  for (const edge of directed) {
    const [a, b] = edge.split('->');
    if (!directed.has(`${b}->${a}`)) asymCount++;
  }
  if (asymCount > 0) {
    info(`[邻接对称性] ${directed.size} 条有向邻接中 ${asymCount} 条无反向边`);
  }
  const modernPolys = geoModern.features.filter((f) => f.geometry?.type === 'Polygon' || f.geometry?.type === 'MultiPolygon').length;
  const histPolys = geo1947.features.filter((f) => f.geometry?.type === 'Polygon' || f.geometry?.type === 'MultiPolygon').length;
  if (geoModern.features.length < 30 || modernPolys < 20) {
    info(`[底图示意提醒] chinaProvinces.geojson 含 ${geoModern.features.length} 要素（${modernPolys} Polygon），建议本地运行 npm run update-map；chinaProvinces1947.geojson 含 ${geo1947.features.length} 要素（${histPolys} Polygon）`);
  }
  let unboundBattleStages = 0;
  for (const evt of allEvents) {
    for (const st of evt.childStages || []) {
      if (st.battleMarker && (!st.unitIds || st.unitIds.length === 0) && (!st.targetUnitIds || st.targetUnitIds.length === 0)) {
        unboundBattleStages++;
      }
    }
  }
  if (unboundBattleStages > 0) {
    info(`[战斗脉冲绑定] ${unboundBattleStages} 个次要 battleMarker 阶段尚未显式绑定 unitIds/targetUnitIds`);
  }
  // Check hqTimelines waypoint dates stay within stage bounds
  for (const hq of hqTimelines || []) {
    for (const st of hq.stages || []) {
      for (const wp of st.waypoints || []) {
        if (wp.date < st.from || wp.date > st.to) {
          fail(`[中枢轨迹越界] hq:${hq.id} waypoint=${wp.date} 超出阶段 ${st.from}..${st.to}`);
        }
      }
    }
  }
  // Check duplicate crossingPoints coordinates
  const cpCoordMap = new Map();
  for (const evt of allEvents) {
    for (const st of evt.childStages || []) {
      for (const cp of st.crossingPoints || []) {
        const key = (cp.lonLat || []).join(',');
        if (!cpCoordMap.has(key)) cpCoordMap.set(key, []);
        cpCoordMap.get(key).push(`${evt.id}/${st.id}/${cp.id}`);
      }
    }
  }
  for (const [key, list] of cpCoordMap.entries()) {
    if (list.length > 1) {
      fail(`[重复渡河点] 坐标 [${key}] 重复挂载: ${list.join(', ')}`);
    }
  }

  if (infos.length > 0) {
    console.log(`ℹ INFO (${infos.length}):`);
    for (const msg of infos) console.log('  -', msg);
  }

  if (warnings.length > 0) {
    console.warn(`⚠ 警告 (${warnings.length}):`);
    for (const w of warnings) console.warn('  -', w);
  }

  

// --- v29 新增校验：keyframe 非递减顺序、重复谱系、双向一致性(INFO)、零 hu_huaihai_zhongye<-chenxie 残留 ---
const unitByIdMap = new Map(units.map((u) => [u.id, u]));
const oneWayLineage = [];
for (const u of units) {
  if (Array.isArray(u.keyframes) && u.keyframes.length > 1) {
    for (let i = 1; i < u.keyframes.length; i++) {
      if (u.keyframes[i].date < u.keyframes[i - 1].date) {
        fail(`[关键帧乱序] 部队 ${u.id}: ${u.keyframes[i - 1].date} -> ${u.keyframes[i].date}`);
      }
    }
  }
  const seenPred = new Set();
  for (const p of u.predecessors || []) {
    if (seenPred.has(p.unitId)) fail(`[重复前驱] ${u.id} -> ${p.unitId}`);
    seenPred.add(p.unitId);
    if (u.id === 'hu_huaihai_zhongye' && p.unitId === 'chenxie_bingtuan') {
      fail(`[残留关系] hu_huaihai_zhongye.predecessors 仍包含 chenxie_bingtuan`);
    }
    const target = unitByIdMap.get(p.unitId);
    if (target && !(target.successors || []).some((s) => s.unitId === u.id)) {
      oneWayLineage.push(`${p.unitId} -> ${u.id} (缺 successor)`);
    }
  }
  const seenSucc = new Set();
  for (const s of u.successors || []) {
    if (seenSucc.has(s.unitId)) fail(`[重复后继] ${u.id} -> ${s.unitId}`);
    seenSucc.add(s.unitId);
    const target = unitByIdMap.get(s.unitId);
    if (target && !(target.predecessors || []).some((p) => p.unitId === u.id)) {
      oneWayLineage.push(`${u.id} -> ${s.unitId} (缺 predecessor)`);
    }
  }
}
if (oneWayLineage.length > 0) {
  info(`[谱系单向] ${oneWayLineage.length} 条历史既有单向记录: ${oneWayLineage.join('; ')}`);
}


// --- v32 新增校验：characters.commandUnitIds 零悬空 ---
for (const c of characters) {
  for (const uid of c.commandUnitIds || []) {
    if (!unitByIdMap.has(uid)) fail(`[人物部队引用] ${c.id} -> 未知部队 ${uid}`);
  }
}

// --- v25 新增校验：nameTransitions 合法性 & 零 hn_4ye_crossing 悬空引用 ---
for (const u of units) {
  if (u.id === 'hn_4ye_crossing' || u.id === 'sh_kmt_surrender' || u.id === 'km_kmt_8_26') {
    fail(`发现已废弃旧ID: ${u.id}`);
  }
  if (Array.isArray(u.nameTransitions)) {
    for (const nt of u.nameTransitions) {
      if (!nt.date || !/^\d{4}-\d{2}-\d{2}$/.test(nt.date)) {
        fail(`[番号转换] 部队 ${u.id} 日期格式非法: ${nt.date}`);
      } else if (u.activeFrom && u.activeUntil && (nt.date < u.activeFrom || nt.date > u.activeUntil)) {
        fail(`[番号转换] 部队 ${u.id} 日期 ${nt.date} 超出 [${u.activeFrom}, ${u.activeUntil}]`);
      }
      if (!nt.name) fail(`[番号转换] 部队 ${u.id} 缺少 name 字段`);
    }
  }
}

// v36: validate characters.roles (from <= to)
for (const c of characters) {
  for (const r of c.roles || []) {
    if (!DATE_RE.test(r.from) || !DATE_RE.test(r.to)) {
      fail(`[人物任期格式] character:${c.id} from=${r.from} to=${r.to}`);
    } else if (r.from > r.to) {
      fail(`[人物任期倒置] character:${c.id} from=${r.from} > to=${r.to} (${r.title})`);
    }
  }
}
// v36: validate parallel_operation stages truly overlap with another stage in the same parallelGroup
for (const evt of allEvents) {
  const groups = new Map();
  for (const st of evt.childStages || []) {
    if (!st.parallelGroup) continue;
    if (!groups.has(st.parallelGroup)) groups.set(st.parallelGroup, []);
    groups.get(st.parallelGroup).push(st);
  }
  for (const [gid, stages] of groups.entries()) {
    for (const st of stages) {
      if (st.operationType !== 'parallel_operation') continue;
      const s1 = st.date;
      const e1 = st.endDate || st.date;
      const hasOverlap = stages.some((other) => {
        if (other.id === st.id) return false;
        const s2 = other.date;
        const e2 = other.endDate || other.date;
        return s1 <= e2 && s2 <= e1;
      });
      if (!hasOverlap) {
        fail(`[并行阶段无重叠] ${evt.id}/${st.id} (${gid}): ${s1}..${e1} 与同组其他阶段无时间重叠`);
      }
    }
  }
}

if (errors.length > 0) {
    console.error(`✖ 数据校验失败 (${errors.length} 个错误):`);
    for (const err of errors) console.error('  -', err);
    process.exit(1);
  }

  console.log(
    `汇总: ERROR=${errors.length} | WARNING=${warnings.length} | INFO=${infos.length}\n` +
    `✔ 数据校验通过: 兵力态势=${forceBalance.length}节点, GeoJSON(现代=${geoModern.features.length}, 1947=${geo1947.features.length}), ` +
      `地形(河流=${terrain.rivers.length}, 山脉=${terrain.mountains.length}), ` +
      `阵营=${factions.length}, 控制区=${regions.length}, 部队=${units.length}, 驻军=${garrisons.length}, 中枢=${hqTimelines.length}, 人物=${characters.length}, ` +
      `铁路=${railways.length}, 历史省名=${histProvinces.length}, 事件文件=${eventFiles.length} (${allEvents.length}条), 战斗脉冲=${battleMarkerCount}个, OOB=${ordersOfBattle.length}条, 兵力快照=${campaignSnapshots.length}条, 编制沿革=${formations.length}条`
  );
}

main().catch((err) => {
  console.error('✖ 执行校验脚本失败:', err);
  process.exit(1);
});
