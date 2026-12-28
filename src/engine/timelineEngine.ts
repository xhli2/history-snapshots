import { applyActions, stageActions } from './actions';
import type {
  ActiveBlockadeLine,
  ActiveCrossingPoint,
  ActiveStageBattle,
  ActiveHqState,
  CharacterState,
  EconomyBreakdown,
  HistoricalEvent,
  HistoryDataset,
  LonLat,
  Point,
  RegionDeltaPatch,
  RegionState,
  SubUnit,
  UnitKeyframe,
  UnitState,
  WorldState,
} from '../types/schema';
import {
  DEFAULT_CHINA_PROJECTION,
  evaluateCurvedArcPoint,
  interpolateLonLat,
  projectLonLat,
  type ProjectionConfig,
} from './geoProjection';

import { placeAt,canTraceRail,institutionAt } from './historicalContext';
import { chronological } from './chronology';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Only cache immutable UTC values. Scrubbing still rebuilds every dated state.
const parsedDays = new Map<string, number>();
export function parseDateUTC(dateStr: string): number {
  const hit = parsedDays.get(dateStr);
  if (hit !== undefined) return hit;
  const [y, m, d] = dateStr.split('-').map(Number);
  const value = Date.UTC(y, (m || 1) - 1, d || 1);
  if (parsedDays.size >= 4096) parsedDays.clear();
  parsedDays.set(dateStr, value);
  return value;
}

export function daysBetween(startDate: string, endDate: string): number {
  return Math.round((parseDateUTC(endDate) - parseDateUTC(startDate)) / MS_PER_DAY);
}

export function addDays(baseDate: string, offsetDays: number): string {
  const dt = new Date(parseDateUTC(baseDate) + offsetDays * MS_PER_DAY);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatChineseDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  return `${y}年${Number(m)}月${Number(d)}日`;
}

export function formatTroopsWan(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '待核实';
  if (val >= 10) return `${val.toFixed(1).replace(/\.0$/, '')}万`;
  return `${val.toFixed(1)}万`;
}


function computeIntroFlashOpacity(targetMs: number, anchorMs: number, windowDays: number): number {
  const diffDays = (targetMs - anchorMs) / MS_PER_DAY;
  if (diffDays < 0 || diffDays > windowDays) return 0;
  // Smooth fade-in (first 25%) and fade-out (last 45%)
  const t = diffDays / windowDays;
  if (t < 0.25) return Math.min(1, t / 0.25);
  if (t > 0.55) return Math.max(0, (1 - t) / 0.45);
  return 1;
}

function calcEconomyTotal(b: EconomyBreakdown): number {
  return Math.max(0, Math.min(100, Math.round(b.industrial + b.commerceRail + b.agriculture + b.warModifier)));
}


function flattenRailwayCoords(railId: string, railways: HistoryDataset['railways']): LonLat[] {
  const line = railways.find((r) => r.id === railId);
  if (!line) return [];
  const pts: LonLat[] = [];
  for (const seg of line.segments) {
    for (const c of seg.coords) {
      const prev = pts[pts.length - 1];
      if (!prev || Math.hypot(prev[0] - c[0], prev[1] - c[1]) > 1e-4) {
        pts.push(c);
      }
    }
  }
  return pts;
}

function closestVertexIndex(pts: LonLat[], target: LonLat): number {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - target[0], pts[i][1] - target[1]);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

function extractRailPath(
  railId: string,
  railways: HistoryDataset['railways'],
  start: LonLat,
  end: LonLat
): LonLat[] | null {
  const all = flattenRailwayCoords(railId, railways);
  if (all.length < 2) return null;
  const ia = closestVertexIndex(all, start);
  const ib = closestVertexIndex(all, end);
  if (ia === ib) return null;
  const slice = ia < ib ? all.slice(ia, ib + 1) : all.slice(ib, ia + 1).reverse();
  return [start, ...slice, end];
}

function interpolatePolylineLonLat(coords: LonLat[], t: number): LonLat {
  const clamped = Math.max(0, Math.min(1, t));
  if (coords.length === 0) return [110, 35];
  if (coords.length === 1) return coords[0];

  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const dx = coords[i + 1][0] - coords[i][0];
    const dy = coords[i + 1][1] - coords[i][1];
    const len = Math.hypot(dx, dy);
    lengths.push(len);
    total += len;
  }

  if (total === 0) return coords[0];
  let dist = clamped * total;

  for (let i = 0; i < lengths.length; i++) {
    if (dist <= lengths[i] || i === lengths.length - 1) {
      const segT = lengths[i] === 0 ? 1 : dist / lengths[i];
      return interpolateLonLat(coords[i], coords[i + 1], segT);
    }
    dist -= lengths[i];
  }

  return coords[coords.length - 1];
}

function resolveKeyframeLonLat(kf: UnitKeyframe, regions: Record<string, RegionState>): LonLat | null {
  if (kf.lonLat) return kf.lonLat;
  if (kf.regionId && regions[kf.regionId]) return regions[kf.regionId].region.lonLat;
  return null;
}

function applyRegionDelta(state: RegionState, delta: RegionDeltaPatch): void {
  if (delta.owner) {
    state.pointOwner = delta.owner;
    state.surfaceOwner = delta.owner;
  }
  if (delta.pointOwner) {
    state.pointOwner = delta.pointOwner;
  }
  if (delta.surfaceOwner) {
    state.surfaceOwner = delta.surfaceOwner;
  }
  if (typeof delta.troopsWanSet === 'number') {
    state.troopsWan = Math.max(0, Number(delta.troopsWanSet.toFixed(2)));
  } else if (typeof delta.troopsWanDelta === 'number') {
    const curR = typeof state.troopsWan === 'number' && Number.isFinite(state.troopsWan) ? state.troopsWan : 0;
    state.troopsWan = Math.max(0, Number((curR + delta.troopsWanDelta).toFixed(2)));
  }
  if (typeof delta.industrialDelta === 'number') {
    state.economyBreakdown.industrial = Math.max(0, state.economyBreakdown.industrial + delta.industrialDelta);
  }
  if (typeof delta.commerceRailDelta === 'number') {
    state.economyBreakdown.commerceRail = Math.max(0, state.economyBreakdown.commerceRail + delta.commerceRailDelta);
  }
  if (typeof delta.agricultureDelta === 'number') {
    state.economyBreakdown.agriculture = Math.max(0, state.economyBreakdown.agriculture + delta.agricultureDelta);
  }
  if (typeof delta.warModifierDelta === 'number') {
    state.economyBreakdown.warModifier += delta.warModifierDelta;
  }
  state.economyTotal = calcEconomyTotal(state.economyBreakdown);
}

function mergeSubUnits(base: SubUnit[], updates: SubUnit[]): SubUnit[] {
  const result = base.map((s) => ({ ...s }));
  for (const upd of updates) {
    const idx = result.findIndex((s) => s.name === upd.name);
    if (idx >= 0) {
      result[idx] = { ...result[idx], ...upd };
    } else {
      result.push({ ...upd });
    }
  }
  return result;
}

function haversineKm(a: LonLat, b: LonLat): number {
  const R = 6371;
  const dLat = ((b[1] - a[1]) * Math.PI) / 180;
  const dLon = ((b[0] - a[0]) * Math.PI) / 180;
  const lat1 = (a[1] * Math.PI) / 180;
  const lat2 = (b[1] * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function getUnitStrengthTier(troopsWan: number | null | undefined): {
  tier: 'unknown' | 'small' | 'medium' | 'large' | 'huge';
  scale: number;
} {
  if (troopsWan == null || !Number.isFinite(troopsWan)) return { tier: 'unknown', scale: 1.0 };
  if (troopsWan < 3) return { tier: 'small', scale: 0.88 };
  if (troopsWan < 10) return { tier: 'medium', scale: 1.05 };
  if (troopsWan < 25) return { tier: 'large', scale: 1.22 };
  return { tier: 'huge', scale: 1.38 };
}

// Cache persistent city fields only. Unit movements and active campaigns still
// run through the normal date-dependent logic, including on backward seeks.
type CitySnapshot=Pick<RegionState,'pointOwner'|'surfaceOwner'|'troopsWan'|'economyBreakdown'|'economyTotal'>;
type YearIndex={before:number;cities:Map<string,CitySnapshot>; events:HistoricalEvent[]};
const idIndex=new WeakMap<HistoricalEvent[],string[]>();
function eventIds(events:HistoricalEvent[]){
  const ids=idIndex.get(events);
  if(ids) return ids;
  const values=events.map(e=>e.id);
  if(Object.isFrozen(events)) idIndex.set(events,values);
  return values;
}
const annual=new WeakMap<HistoryDataset,Map<string,YearIndex>>();
function indexYear(data:HistoryDataset,events:HistoricalEvent[],year:string){
  const key=year+'-01-01';
  const limit=year+'-12-31';
  const live:HistoricalEvent[]=[];
  for(const event of events){
    if(event.date>limit) break;
    const p=event.patches;
    if((event.endDate??event.date)>=key || p.militaryMove ||
      p.regionUpdates?.some(d=>(d.effectiveDate??event.date)>=key) ||
      p.policy?.regionDeltas.some(d=>(d.effectiveDate??event.date)>=key)) live.push(event);
  }
  const before=events.findIndex(e=>e.date>=key);
  const value:YearIndex={before:before<0?events.length:before,cities:new Map(),events:live};
  let years=annual.get(data);
  if(!years){years=new Map();annual.set(data,years);}
  if(years.size>=4) years.delete(years.keys().next().value!);
  years.set(year,value);
  return value;
}

export function computeWorldState(
  targetDate: string,
  data: HistoryDataset,
  timelineStart = '1945-08-01',
  projection: ProjectionConfig = DEFAULT_CHINA_PROJECTION,
  dayFraction = 0
): WorldState {
  const frac = Number.isFinite(dayFraction) ? Math.max(0, Math.min(0.999, dayFraction)) : 0;
  const targetMs = parseDateUTC(targetDate);
  const clockMs = targetMs + frac * MS_PER_DAY;
  const dayIndex = daysBetween(timelineStart, targetDate);

  const regions: Record<string, RegionState> = {};
  for (const r of data.regions) {
    const pt = projectLonLat(r.lonLat, projection);
    const breakdown: EconomyBreakdown = { ...r.economyBreakdown };
    regions[r.id] = {
      region: placeAt(r,targetDate),
      pointOwner: r.initialPointOwner,
      surfaceOwner: r.initialSurfaceOwner,
      troopsWan: r.initialTroopsWan,
      economyBreakdown: breakdown,
      economyTotal: calcEconomyTotal(breakdown),
      activePolicies: [],
      activeGarrisons: [],
      isHighlighted: false,
      x: pt.x,
      y: pt.y,
    };
  }

  const unitMap: Record<string, UnitState> = {};
  for (const u of data.units) {
    const startReg = regions[u.initialRegionId];
    let curLonLat: LonLat = u.initialLonLat ?? startReg?.region.lonLat ?? [114.0, 35.0];
    const fromMs = parseDateUTC(u.activeFrom);
    const untilMs = parseDateUTC(u.activeUntil);
    const isActiveAtDate = targetMs >= fromMs && targetMs <= untilMs;

    let mission = u.mission;
    let spotted = u.initialSpotted ?? true;
    let encircled = false;
    let troopsWan = u.initialTroopsWan;
    let moving = false;
    let fromPoint: Point | undefined;
    let toPoint: Point | undefined;
    let trailPoints: Point[] | undefined;
    let pathPoints: Point[] | undefined;
    let transferMode = undefined as UnitState['transferMode'];
    let curvedSvgPt: Point | undefined;

    // Smooth multi-leg keyframe interpolation when scrubbing timeline
    if (u.keyframes && u.keyframes.length > 0) {
      const sortedKf = chronological(u.keyframes);
      const firstMs = parseDateUTC(sortedKf[0].date);
      const lastMs = parseDateUTC(sortedKf[sortedKf.length - 1].date);

      trailPoints = sortedKf
        .filter((kf) => parseDateUTC(kf.date) <= targetMs)
        .map((kf) => resolveKeyframeLonLat(kf, regions))
        .filter((ll): ll is LonLat => Boolean(ll))
        .map((ll) => projectLonLat(ll, projection));

      if (clockMs <= firstMs) {
        if (targetMs === firstMs || !u.initialLonLat) {
          const ll = resolveKeyframeLonLat(sortedKf[0], regions);
          if (ll) curLonLat = ll;
        }
        mission = sortedKf[0].mission ?? mission;
        encircled = Boolean(sortedKf[0].encircled);
        if (typeof sortedKf[0].spotted === 'boolean') spotted = sortedKf[0].spotted;
        if (typeof sortedKf[0].troopsWan === 'number') troopsWan = sortedKf[0].troopsWan;
      } else if (clockMs >= lastMs) {
        const last = sortedKf[sortedKf.length - 1];
        const ll = resolveKeyframeLonLat(last, regions);
        if (ll) curLonLat = ll;
        mission = last.mission ?? mission;
        encircled = Boolean(last.encircled);
        if (typeof last.spotted === 'boolean') spotted = last.spotted;
        if (typeof last.troopsWan === 'number') troopsWan = last.troopsWan;
      } else {
        for (let i = 0; i < sortedKf.length - 1; i++) {
          const a = sortedKf[i];
          const b = sortedKf[i + 1];
          const aMs = parseDateUTC(a.date);
          const bMs = parseDateUTC(b.date);
          if (clockMs >= aMs && clockMs <= bMs) {
            const span = Math.max(1, bMs - aMs);
            const t = (clockMs - aMs) / span;
            const llA = resolveKeyframeLonLat(a, regions);
            const llB = resolveKeyframeLonLat(b, regions);
            const segMode = a.transferMode ?? b.transferMode;
            let verifiedRail=false;
            if (llA && llB) {
              const rId = a.railRouteId ?? b.railRouteId;
              const railPath = rId && canTraceRail(data.railways,rId,targetDate) ? extractRailPath(rId, data.railways, llA, llB) : null;
              curLonLat = railPath
                ? interpolatePolylineLonLat(railPath, t)
                : interpolateLonLat(llA, llB, t);
              const pA = projectLonLat(llA, projection);
              const pB = projectLonLat(llB, projection);
              if (segMode === 'sea' || segMode === 'air') {
                curvedSvgPt = evaluateCurvedArcPoint(pA, pB, segMode, t);
              }
              fromPoint = pA;
              toPoint = pB;
              moving = Math.hypot(llB[0] - llA[0], llB[1] - llA[1]) > 0.04;
              if (railPath) {
                verifiedRail=true;
                pathPoints = railPath.map((ll) => projectLonLat(ll, projection));
              } else if (segMode === 'sea' || segMode === 'air') {
                pathPoints = Array.from({ length: 13 }, (_, i) =>
                  evaluateCurvedArcPoint(pA, pB, segMode, i / 12)
                );
              } else if (moving) {
                pathPoints = [pA, pB];
              }
            }
            mission = a.mission ?? sortedKf.filter(k=>k.date<=targetDate && k.mission).pop()?.mission;
            encircled = Boolean(t < 1 ? a.encircled : b.encircled);
            transferMode = segMode==='rail' && !verifiedRail ? undefined : segMode;
            if (typeof a.spotted === 'boolean') spotted = a.spotted;
            if (typeof a.troopsWan === 'number' && typeof b.troopsWan === 'number') {
              troopsWan = Number((a.troopsWan + (b.troopsWan - a.troopsWan) * t).toFixed(1));
            } else if (typeof a.troopsWan === 'number') {
              troopsWan = a.troopsWan;
            }
            break;
          }
        }
      }
    }

    const pt = curvedSvgPt ?? projectLonLat(curLonLat, projection);

    let introLabelOpacity = 0;
    if (isActiveAtDate) {
      introLabelOpacity = Math.max(introLabelOpacity, computeIntroFlashOpacity(targetMs, fromMs, 7));
      if (u.keyframes) {
        for (const kf of u.keyframes) {
          const kfMs = parseDateUTC(kf.date);
          introLabelOpacity = Math.max(introLabelOpacity, computeIntroFlashOpacity(targetMs, kfMs, 5));
        }
      }
    }

    let inResolutionWindow = false;
    let resolutionProgress = 0;
    if (u.outcome && u.resolvedAt) {
      const resolvedMs = parseDateUTC(u.resolvedAt);
      const diffDays = (targetMs - resolvedMs) / MS_PER_DAY;
      const windowDays = Math.max(1, Math.min(u.outcome === 'defected' ? 8 : 7, daysBetween(u.resolvedAt, u.activeUntil)));
      if (diffDays >= 0 && diffDays <= windowDays) {
        inResolutionWindow = true;
        resolutionProgress = Math.max(0, Math.min(1, diffDays / windowDays));
      }
    }

    let currentFactionId = u.factionId;
    let currentTransitionType: UnitState['currentTransitionType'] = undefined;
    let currentTransitionNote: string | undefined = undefined;
    if (u.factionTransitions && u.factionTransitions.length > 0) {
      const sortedFt = chronological(u.factionTransitions);
      for (const ft of sortedFt) {
        if (parseDateUTC(ft.date) <= targetMs) {
          currentFactionId = ft.factionId;
          currentTransitionType = ft.transitionType;
          currentTransitionNote = ft.note;
        }
      }
    }
    let currentName = u.shortLabel;
    let currentFullName = u.fullName;
    if (u.nameTransitions && u.nameTransitions.length > 0) {
      const sortedNt = chronological(u.nameTransitions);
      for (const nt of sortedNt) {
        if (parseDateUTC(nt.date) <= targetMs) {
          currentName = nt.name;
          if (nt.fullName) currentFullName = nt.fullName;
        }
      }
    }
    let nearestRegion = data.regions[0];
    let bestDistKm = Infinity;
    for (const r of data.regions) {
      const km = haversineKm(r.lonLat, curLonLat);
      if (km < bestDistKm) {
        bestDistKm = km;
        nearestRegion = r;
      }
    }
    const nearestName = nearestRegion?.historicalShortName ?? nearestRegion?.id ?? '最近节点';
    const distKmRounded = Math.round(bestDistKm);
    const locationType: 'city' | 'nearby' | 'field' =
      bestDistKm <= 10 ? 'city' : bestDistKm <= 45 ? 'nearby' : 'field';
    const currentRegionId: string | null =
      locationType !== 'field' && nearestRegion ? nearestRegion.id : null;
    const currentLocationLabel =
      locationType === 'city'
        ? nearestName
        : locationType === 'nearby'
        ? `${nearestName}附近（约${distKmRounded}\u00a0km）`
        : `野外机动（距${nearestName}约${distKmRounded}\u00a0km）`;
    // Straight legs already have their reached keyframes. Never append an unreached endpoint.
    if (pathPoints && pathPoints.length > 1 && moving && (transferMode === 'rail' || transferMode === 'air' || transferMode === 'sea')) {
      const travelled: Point[] = [];
      for (const p of pathPoints) {
        travelled.push(p);
        if (Math.hypot(p.x - pt.x, p.y - pt.y) <= 1.5) break;
      }
      trailPoints = [...(trailPoints ?? []).slice(0, Math.max(0, (trailPoints?.length ?? 1) - 1)), ...travelled];
    }
    if (trailPoints && trailPoints.length > 0) {
      const lastTrail = trailPoints[trailPoints.length - 1];
      if (Math.hypot(lastTrail.x - pt.x, lastTrail.y - pt.y) > 0.5) {
        trailPoints.push(pt);
      }
    }

    unitMap[u.id] = {
      unit: u,
      active: isActiveAtDate,
      x: pt.x,
      y: pt.y,
      lonLat: curLonLat,
      troopsWan,
      spotted,
      moving,
      fromPoint,
      toPoint,
      trailPoints,
      pathPoints,
      transferMode,
      progress: 1,
      encircled,
      currentRegionId,
      locationType,
      currentLocationLabel,
      currentName,
      currentFullName,
      currentFactionId,
      currentTransitionType,
      currentTransitionNote,
      mission,
      subUnits: u.subUnits ? u.subUnits.map((s) => ({ ...s })) : [],
      introLabelOpacity: Number(introLabelOpacity.toFixed(2)),
      resolutionProgress: Number(resolutionProgress.toFixed(3)),
      inResolutionWindow,
      ...(() => {
        const st = getUnitStrengthTier(troopsWan);
        const isUprising = currentTransitionType === 'uprising';
        const isResolvedExit = Boolean(inResolutionWindow && u.outcome && !isUprising);
        const lifecycleFadeOpacity = isResolvedExit
          ? Number(Math.max(0.18, 1 - resolutionProgress * 0.82).toFixed(3))
          : 1;
        const lifecycleScale = isResolvedExit
          ? Number((1 - resolutionProgress * (u.outcome === 'eliminated' ? 0.48 : 0.15)).toFixed(3))
          : 1;
        return {
          strengthTier: st.tier,
          strengthScale: st.scale,
          isResolvedExit,
          lifecycleFadeOpacity,
          lifecycleScale,
        };
      })(),
    };
  }

  const charDefMap = new Map(data.characters.map((c) => [c.id, c]));
  const characters: CharacterState[] = [];
  const activeEvents: HistoricalEvent[] = [];

  const activeCrossings: ActiveCrossingPoint[] = [];
  const activeStageBattles: ActiveStageBattle[] = [];
  const activeBlockadeLines: ActiveBlockadeLine[] = [];

  const sortedEvents = chronological(data.events,(a,b)=>a.id.localeCompare(b.id));

  // A campaign can span independent changes in the same city.
  const pending: { date: string; delta: RegionDeltaPatch }[] = [];
  const year=targetDate.slice(0,4);
  const cached=Object.isFrozen(data.events)?annual.get(data)?.get(year):undefined;
  const ids=eventIds(sortedEvents);
  let until=cached?.before??0;
  while(until<sortedEvents.length && sortedEvents[until].date<=targetDate) until++;
  const appliedEventIds=ids.slice(0,until);
  for (const evt of cached?.events ?? sortedEvents) {
    if (evt.date > targetDate) break;

    const hasEnded = targetDate > (evt.endDate ?? evt.date);
    const isActive = !hasEnded;

    if (isActive) activeEvents.push(evt);

    for (const delta of evt.patches.regionUpdates ?? []) {
      const date = delta.effectiveDate ?? evt.date;
      if (date <= targetDate) pending.push({ date, delta });
    }

    if (evt.patches.policy) {
      const pol = evt.patches.policy;
      const deltaLookup = new Map(pol.regionDeltas.map((d) => [d.regionId, d]));

      for (const delta of pol.regionDeltas) {
        const regState = regions[delta.regionId];
        if (!regState) continue;
        pending.push({ date: delta.effectiveDate ?? evt.date, delta });
      }

      if (isActive) {
        for (const regId of pol.affectedRegionIds) {
          const regState = regions[regId];
          if (!regState) continue;
          const d = deltaLookup.get(regId);
          regState.isHighlighted = true;
          regState.activePolicies.push({
            eventId: evt.id,
            policyName: pol.policyName,
            factionId: pol.factionId,
            badgeText: d?.label || pol.badgeText,
            warModifierDelta: d?.warModifierDelta ?? 0,
            troopsWanDelta: d?.troopsWanDelta ?? 0,
            highlightColor: pol.highlightColor,
            endDate: evt.endDate,
          });
          regState.recentDeltaText = d?.label || pol.badgeText;
        }
      }
    }

    if (evt.patches.militaryMove) {
      const move = evt.patches.militaryMove;
      const unitState = unitMap[move.unitId];
      const fromReg = regions[move.fromRegionId];
      const toReg = regions[move.toRegionId];

      if (unitState && fromReg && toReg) {
        const elapsedDays = daysBetween(evt.date, targetDate) + frac;
        const travelDays = Math.max(1, move.travelDays ?? 14);
        const progress = Math.max(0, Math.min(1, elapsedDays / travelDays));
        const arrived = progress >= 1;

        const hasKeyframes = (unitState.unit.keyframes?.length ?? 0) >= 2;
        if (!hasKeyframes) {
          const curLonLat = interpolateLonLat(fromReg.region.lonLat, toReg.region.lonLat, progress);
          const curPt = projectLonLat(curLonLat, projection);
          unitState.lonLat = curLonLat;
          unitState.x = curPt.x;
          unitState.y = curPt.y;
          unitState.fromPoint = { x: fromReg.x, y: fromReg.y };
          unitState.toPoint = { x: toReg.x, y: toReg.y };
        }
        unitState.progress = progress;
        unitState.routeLabel = move.routeLabel;
        unitState.eventId = evt.id;

        if (!arrived) {
          if (!hasKeyframes) {
            unitState.moving = true;
            unitState.spotted = move.spottedDuringMove;
          }
          unitState.encircled = false;
          unitState.currentRegionId = move.fromRegionId;
        } else {
          unitState.moving = false;
          unitState.spotted = move.spottedOnArrival ?? true;
          unitState.encircled = Boolean(move.encirclement && isActive);
          unitState.currentRegionId = move.toRegionId;
          if (typeof move.troopsWanDelta === 'number') {
            const curU = typeof unitState.troopsWan === 'number' && Number.isFinite(unitState.troopsWan) ? unitState.troopsWan : 0;
            unitState.troopsWan = Math.max(0, Number((curU + move.troopsWanDelta).toFixed(2)));
          }
          if (move.missionUpdate) {
            unitState.mission = move.missionUpdate;
          }
          if (move.subUnitUpdates && move.subUnitUpdates.length > 0) {
            unitState.subUnits = mergeSubUnits(unitState.subUnits, move.subUnitUpdates);
          }
          if (move.capturePointOnArrival || move.captureSurfaceOnArrival) {
            pending.push({
              date: addDays(evt.date, travelDays),
              delta: {
                regionId: move.toRegionId,
                pointOwner: move.capturePointOnArrival ? unitState.unit.factionId : undefined,
                surfaceOwner: move.captureSurfaceOnArrival ? unitState.unit.factionId : undefined,
                label: '易手 → ' + unitState.unit.shortLabel,
              },
            });
          }
        }
      }
    }

    if (evt.patches.encirclement && isActive) {
      const enc = evt.patches.encirclement;
      const concurrent = evt.childStages?.filter((st) => {
        const sMs = parseDateUTC(st.date);
        const eMs = st.endDate ? parseDateUTC(st.endDate) : parseDateUTC(evt.endDate || st.date);
        return targetMs >= sMs && targetMs <= eMs;
      });
      // Additional pockets need explicit assignments to avoid copying a campaign's default defenders.
      const stages = concurrent?.length ? concurrent.filter((st,i)=>i===0 || st.encircledUnitIds?.length ||
        stageActions(evt.id,st.id,targetDate)?.some(a=>a.template==='siege')) : [undefined];
      for (const activeStage of stages) {
        const actions = activeStage && stageActions(evt.id,activeStage.id,targetDate);
        const siege = actions?.find(a=>a.template==='siege');
        if (actions && !siege) continue;
        const targetRegionId = activeStage?.regionId || enc.regionId;
        const regState = regions[targetRegionId] || regions[enc.regionId];
        const movePatch = evt.patches.militaryMove;
        const ready =
          Boolean(activeStage) ||
          !movePatch ||
          daysBetween(evt.date, targetDate) >= Math.max(1, movePatch.travelDays ?? 14);

        if (regState && ready && !activeStage?.pursuit) {
          const first = siege?.from ?? activeStage?.date ?? evt.date;
          const last = siege?.to ?? activeStage?.resultDate ?? activeStage?.endDate ?? evt.endDate ?? first;
          const span = daysBetween(first, last);
          regState.siegeProgress = span > 0 ? Math.min(1, daysBetween(first, targetDate) / span) : 1;
          regState.breakoutAngle = activeStage?.breakoutAngle;
          regState.encircledLabel = activeStage
            ? targetDate < (activeStage.resultDate ?? activeStage.endDate ?? evt.endDate ?? activeStage.date)
              ? activeStage.actionLabel ?? activeStage.battleMarker?.label ?? activeStage.title
              : activeStage.title
            : enc.label;
          regState.encircledColor = enc.ringColor || '#f4c95d';
          regState.encirclementStage = activeStage?.encirclementStage ?? enc.stage ?? 2;
          regState.encircledLabelOffset = activeStage?.labelOffset;
          const convIds = activeStage?.convergingFromRegionIds || enc.convergingFromRegionIds;
          if (convIds && convIds.length > 0) {
            regState.convergingFromPoints = convIds
              .map((rid) => regions[rid])
              .filter(Boolean)
              .map((r) => ({ x: r.x, y: r.y }));
          }
          const blockLonLat = activeStage?.blockingPointLonLat ?? (activeStage?.encircledUnitIds && targetRegionId !== enc.regionId ? undefined : enc.blockingPointLonLat);
          if (blockLonLat) {
            regState.blockingPoint = projectLonLat(blockLonLat, projection);
            regState.blockingLabel = activeStage?.blockingLabel || enc.blockingLabel || '阻援线 ×';
          }
          if (activeStage?.arcSegments && activeStage.arcSegments.length > 0) {
            regState.arcSegments = activeStage.arcSegments;
          }
          if (activeStage?.supplyFromRegionId && regions[activeStage.supplyFromRegionId]) {
            const supplyReg = regions[activeStage.supplyFromRegionId];
            regState.supplyFromPoint = { x: supplyReg.x, y: supplyReg.y };
            regState.supplyLabel = activeStage.supplyLabel || '补给切断';
          }
          regState.isHighlighted = true;
          const defenders = siege?.targets ?? activeStage?.encircledUnitIds ?? enc.unitIds;
          regState.siegeTargets = defenders;
          if (siege?.label) regState.encircledLabel = siege.label;
          if (defenders) {
            for (const uid of defenders) {
              if (unitMap[uid]) {
                unitMap[uid].encircled = true;
              }
            }
          }
        }
      }
    }

    if (evt.patches.characterMove && isActive) {
      const cm = evt.patches.characterMove;
      const charDef = charDefMap.get(cm.characterId);
      const fromReg = regions[cm.fromRegionId];
      const toReg = regions[cm.toRegionId];

      if (charDef && fromReg && toReg) {
        const elapsedDays = daysBetween(evt.date, targetDate) + frac;
        const travelDays = Math.max(0, cm.travelDays ?? 5);
        const progress = travelDays === 0 ? 1 : Math.max(0, Math.min(1, elapsedDays / travelDays));

        const lonLatPath: LonLat[] = [
          fromReg.region.lonLat,
          ...(cm.waypointsLonLat ?? []),
          toReg.region.lonLat,
        ];
        const posLonLat = interpolatePolylineLonLat(lonLatPath, progress);
        const posPt = projectLonLat(posLonLat, projection);
        const projectedWaypoints: Point[] | undefined = cm.waypointsLonLat?.map((ll) =>
          projectLonLat(ll, projection)
        );

        let opacity = 1;
        if (elapsedDays === 0) opacity = 0.72;
        if (evt.endDate) {
          const daysRemaining = daysBetween(targetDate, evt.endDate);
          if (daysRemaining <= 2 && daysRemaining >= 0) {
            opacity = Math.max(0.45, (daysRemaining + 1) / 3);
          }
        }

        characters.push({
          character: charDef,
          x: posPt.x,
          y: posPt.y,
          opacity,
          moving: progress < 1,
          fromPoint: { x: fromReg.x, y: fromReg.y },
          toPoint: { x: toReg.x, y: toReg.y },
          waypoints: projectedWaypoints,
          progress,
          badgeText: cm.badgeText || evt.milestoneLabel || evt.title,
          eventTitle: evt.title,
          eventId: evt.id,
        });
      }
    }
  }

  const firstDay=year+'-01-01';
  if(cached) {
    for(const [id,city] of cached.cities)
      Object.assign(regions[id],city,{economyBreakdown:{...city.economyBreakdown}});
  }
  const building=!cached && Object.isFrozen(data.events)?indexYear(data,sortedEvents,year):undefined;
  for (const { date, delta } of pending.sort((a, b) => a.date.localeCompare(b.date))) {
    const region = regions[delta.regionId];
    if (!region || date > targetDate || (cached && date<firstDay)) continue;
    // Capture the first value only, even if several patches land on one day.
    if (date===targetDate && (delta.owner || delta.surfaceOwner)) region.surfaceAtDawn ??= region.surfaceOwner;
    applyRegionDelta(region, delta);
    if(building && date<firstDay){
      const {pointOwner,surfaceOwner,troopsWan,economyTotal,economyBreakdown}=region;
      building.cities.set(delta.regionId,{pointOwner,surfaceOwner,troopsWan,economyTotal,economyBreakdown:{...economyBreakdown}});
    }
    if (date === targetDate && delta.label) {
      region.recentDeltaText = delta.label;
      region.isHighlighted = true;
    }
  }

  const crossingWindows = applyActions(activeEvents, unitMap, targetDate, projection);
  for (const evt of activeEvents) {
    if (!evt.childStages) continue;
    for (const st of evt.childStages) {
      const sMs = parseDateUTC(st.date);
      const eMs = st.endDate ? parseDateUTC(st.endDate) : parseDateUTC(evt.endDate || st.date);
      if (targetMs < sMs || targetMs > eMs) continue;
      const actions = stageActions(evt.id, st.id, targetDate);
      if (actions) {
        for (const action of actions) {
          if (action.template === 'siege' && actions.some(a=>a.template==='assault')) continue;
          const blocking = action.template === 'blocking';
          const region = action.region ?? st.regionId;
          const coords = action.unitAnchor
            ? unitMap[action.units[0]]?.unit.keyframes?.find(k=>k.date===targetDate)?.lonLat
            : blocking ? st.blockingPointLonLat : st.battleMarker?.lonLat;
          if (action.unitAnchor && !coords) continue;
          const pt = coords && !action.region ? projectLonLat(coords,projection) : region && regions[region];
          if (!pt) continue;
          const first = action.from ?? st.date;
          const last = action.to ?? st.endDate ?? evt.endDate ?? first;
          const result = !blocking && targetDate >= (st.resultDate ?? st.endDate ?? evt.endDate ?? st.date);
          const kind = action.template==='objective' ? 'objective' : action.template === 'sail' || action.template === 'landing' ? action.template
            : action.template === 'point' ? action.siteKind ?? st.battleMarker?.kind ?? 'arrival' : action.template === 'engage' ? 'engage'
            : action.template === 'withdraw' ? 'retreat' : action.template === 'handover' ? 'peaceful'
            : blocking ? 'blocking' : action.template === 'assault' ? 'assault' : 'siege';
          activeStageBattles.push({
            id:[evt.id,st.id,action.template,region,action.units[0]].join('__'), eventId:evt.id,stageId:st.id,
            x:pt.x,y:pt.y,kind,date:first,endDate:last,
            label:(result && !action.unitAnchor && st.battleMarker?.label) || action.label || st.actionLabel || st.battleMarker?.label || st.title,
            eliminatedNote:result ? st.battleMarker?.eliminatedNote : undefined,
            factionId:unitMap[action.units[0]]?.currentFactionId ?? evt.factionId,
            progress:Math.min(1,(daysBetween(first,targetDate)+frac)/Math.max(1,daysBetween(first,last))),
            actors:action.units,targets:action.targets,
            siteOnly:action.template==='point' && !st.battleMarker && !action.siteKind,
          });
        }
      } else if (st.battleMarker) {
        const bm = st.battleMarker;
        const reg = st.regionId ? regions[st.regionId] : undefined;
        const pt = bm.lonLat
          ? projectLonLat(bm.lonLat, projection)
          : reg
            ? { x: reg.x, y: reg.y }
            : undefined;
        if (pt) {
          const spanMs = Math.max(86400000, eMs - sMs);
          const progress = Math.max(0, Math.min(1, (clockMs - sMs) / spanMs));
          const resultVisible = targetDate >= (st.resultDate ?? st.endDate ?? evt.endDate ?? st.date);
          activeStageBattles.push({
            id: `${evt.id}__${st.id}`,
            eventId: evt.id,
            stageId: st.id,
            x: pt.x,
            y: pt.y,
            fromMarker:true,
            actors:st.unitIds,
            targets:st.targetUnitIds,
            kind: bm.kind,
            label: resultVisible ? bm.label : st.actionLabel ?? ({
              stage_cc1:'长春作战', stage_cc_fall:'长春撤防', stage_ya_evacuate:'延安方向行动',
              stage_tb_17:'协议磋商', stage_tb_return:'返程途中',stage_gx_pursuit:'桂南追击'
            } as Record<string,string>)[st.id] ?? bm.label,
            eliminatedNote: resultVisible ? bm.eliminatedNote : undefined,
            factionId: bm.factionId ?? evt.factionId,
            date: st.date,
            endDate: st.endDate || evt.endDate || st.date,
            progress,
          });
        }
      }
      if (st.crossingPoints && st.crossingPoints.length > 0) {
        for (const cp of st.crossingPoints) {
          if (crossingWindows.get([evt.id,st.id,cp.id].join('/')) === false) continue;
          if (cp.startDate && targetDate < cp.startDate) continue;
          const p = projectLonLat(cp.lonLat, projection);
          activeCrossings.push({ id: cp.id, x: p.x, y: p.y, label: cp.label });
        }
      }
      if (st.blockadeLines && st.blockadeLines.length > 0) {
        for (const bl of st.blockadeLines) {
          const pts = bl.coords.map((c) => projectLonLat(c, projection));
          const broken = Boolean(bl.breakDate && targetDate >= bl.breakDate);
          let flashIntensity = 0;
          if (bl.breakDate) {
            const diffDays = (targetMs - parseDateUTC(bl.breakDate)) / MS_PER_DAY;
            if (diffDays >= 0 && diffDays <= 4) {
              flashIntensity = Math.max(0, 1 - diffDays / 4);
            }
          }
          activeBlockadeLines.push({
            id: bl.id,
            label: bl.label,
            points: pts,
            broken,
            flashIntensity,
          });
        }
      }
    }
  }

  // Populate dynamic city garrison & local leader records for targetDate
  if (data.garrisons && data.garrisons.length > 0) {
    for (const g of data.garrisons) {
      if (targetDate >= g.from && targetDate <= g.to && regions[g.regionId]) {
        regions[g.regionId].activeGarrisons.push(g);
      }
    }
  }

  // Compute active dual HQ locations
  const activeHqs: ActiveHqState[] = [];
  if (data.hqTimelines && data.hqTimelines.length > 0) {
    for (const tl of data.hqTimelines) {
      const stage = tl.stages.find((s) => targetDate >= s.from && targetDate <= s.to);
      if (stage) {
        activeHqs.push({ timeline: {...tl,shortLabel:institutionAt(tl.id,targetDate)?.title??tl.shortLabel}, currentStage: stage.useRegionName
          ? {...stage,locationLabel:regions[stage.regionId].region.historicalShortName}
          : stage });
      }
    }
  }

  return {
    date: targetDate,
    dayFraction: frac,
    dayIndex,
    regions,
    units: Object.values(unitMap),
    characters,
    activeEvents,
    appliedEventIds,
    activeCrossings,
    activeBlockadeLines,
    activeStageBattles,
    activeHqs,
  };
}
