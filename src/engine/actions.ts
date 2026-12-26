import {projectLonLat, type ProjectionConfig} from './geoProjection';
import plans from '../data/actionTemplates.json';
import type { HistoricalEvent, UnitState, Point } from '../types/schema';

interface Action {
  template: 'march'|'pursuit'|'withdraw'|'engage'|'point'|'cross'|'blocking'|'assault'|'siege'|'handover';
  from?: string;
  to?: string;
  previousUnit?: string;
  trailFrom?: string;
  units: string[];
  targets?: string[];
  points?: string[];
  label?: string;
  region?: string;
}

interface Plan { eventId: string; stageId?: string; actions: Action[] }

const stagePlans = new Map((plans as Plan[]).filter(p=>p.stageId).map(p=>[p.eventId+'/'+p.stageId,p.actions]));

// An empty list means a configured stage is between actions. Undefined keeps legacy rendering.
export function stageActions(eventId:string, stageId:string, date:string) {
  const entries = stagePlans.get(eventId+'/'+stageId)?.filter(a=>a.template !== 'cross' && a.template !== 'march' && a.template !== 'pursuit');
  if (!entries?.length) return undefined;
  return entries.filter(a=>(!a.from || date>=a.from) && (!a.to || date<=a.to));
}

// Each frame is reconstructed from the date. Scrubbing doesn't depend on previous frames.
export function applyActions(events: HistoricalEvent[], units: Record<string,UnitState>, date: string, projection: ProjectionConfig) {
  const crossingWindows = new Map<string,boolean>();
  for (const plan of plans as Plan[]) {
    const event = events.find(e => e.id === plan.eventId);
    if (!event) continue;
    const stage = event.childStages?.find(s=>s.id===plan.stageId);
    if (plan.stageId && !stage) continue;
    for (const action of plan.actions) {
      const from = action.from ?? stage?.date ?? event.date;
      const to = action.to ?? stage?.endDate ?? event.endDate ?? from;
      const active = date >= from && date <= to;
      if (action.template === 'cross') {
        for (const id of action.points ?? []) {
          const key = [event.id,stage?.id,id].join('/');
          crossingWindows.set(key,active || !!crossingWindows.get(key));
        }
        continue;
      }
      if (!active || (action.template !== 'march' && action.template !== 'pursuit' && action.template !== 'withdraw')) continue;
      for (const id of action.units) {
        const u = units[id];
        if (!u?.active) continue;
        // An upcoming keyframe can name a result that has not happened yet.
        const reached = u.unit.keyframes?.filter(frame=>frame.date<=date).pop();
        if (reached?.mission) u.mission = reached.mission;
        const previous = action.previousUnit ? units[action.previousUnit] : undefined;
        // Scope this trail to this action. Include the nearest departure anchor,
        // never an earlier campaign by the same formation.
        const reachedFrames = (u.unit.keyframes ?? []).filter(k=>k.date<=date && k.lonLat);
        const start = action.trailFrom ?? from;
        const anchor = reachedFrames.filter(k=>k.date<=start).pop();
        const current = reachedFrames.filter(k=>k.date>=start || k===anchor)
          .map(k=>projectLonLat(k.lonLat!,projection));
        const points: Point[] = [];
        for (const p of [...(previous?.trailPoints ?? []),...current,{x:u.x,y:u.y}]) {
          const last = points[points.length-1];
          if (!last || Math.hypot(last.x-p.x,last.y-p.y)>0.001) points.push(p);
        }
        u.actionTrail = {kind:action.template,points, label:action.label,
          targets: (action.targets ?? []).filter(target=>units[target]?.active)};
      }
    }
  }
  return crossingWindows;
}
