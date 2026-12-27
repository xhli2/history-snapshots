import type { HistoricalEvent, MilitaryUnit } from '../types/schema';

// Stop on each boundary even when a single tick spans several days.
export function buildPlaybackIndex(events: HistoricalEvent[], units: MilitaryUnit[] = []) {
  const messages = new Map<string, Set<string>>();
  function mark(date: string, text?: string) {
    const group = messages.get(date) ?? new Set<string>();
    if (text) group.add(text);
    messages.set(date, group);
  }
  for (const event of events) {
    mark(event.date, event.date === event.endDate ? event.title : undefined);
    if (event.endDate) mark(event.endDate);
    for (const delta of event.patches.regionUpdates ?? []) {
      mark(delta.effectiveDate ?? event.date, delta.label);
    }
    for (const stage of event.childStages ?? []) {
      const end = stage.endDate ?? event.endDate ?? stage.date;
      const result = stage.resultDate ?? end;
      const marker = stage.battleMarker;
      const label = marker?.label ?? stage.title;
      mark(stage.date, result > stage.date ? stage.actionLabel ?? label : marker?.eliminatedNote ? undefined : label);
      if (stage.actionLabel && !marker?.eliminatedNote && marker) mark(result, label);
      mark(end);
      if (marker?.eliminatedNote) mark(result, label + ' · ' + marker.eliminatedNote);
    }
  }
  for (const u of units) {
    if (u.resolvedAt && u.outcome) mark(u.resolvedAt, u.outcomeLabel ? u.shortLabel + ' · ' + u.outcomeLabel : undefined);
    for (const t of u.nameTransitions ?? []) {
      if (t.date > u.activeFrom) mark(t.date, u.shortLabel + ' → ' + t.name);
    }
    for (const t of u.factionTransitions ?? []) mark(t.date);
  }
  const dates = [...messages.keys()].sort();
  return {
    next(from: string, proposed: string) {
      return dates.find(date => from < date && date <= proposed) ?? proposed;
    },
    message(date: string) {
      return [...(messages.get(date) ?? [])].join(' ／ ');
    },
  };
}

export function stagePacing(events: HistoricalEvent[], date: string) {
  let action: string | null = null;
  for (const e of events) {
    if (date < e.date || date > (e.endDate ?? e.date)) continue;
    for (const s of e.childStages ?? []) {
      if (!s.battleMarker || date < s.date || date > (s.endDate ?? e.endDate ?? s.date)) continue;
      switch (s.battleMarker.kind) {
        case 'peaceful': action ??= '和平进程'; break;
        case 'arrival': action = '进驻'; break;
        case 'retreat': action = '撤离'; break;
        case 'landing': return '渡海作战';
        default: return '交战';
      }
    }
  }
  return action;
}

export type TurningPoint = import('./locks.mjs').Turn & {eventId:string};
export function selectTurn(points:TurningPoint[],from:string,to:string,focus?:string) {
  let best:TurningPoint|undefined;
  for (const p of points) {
    if (p.date<=from || p.date>to || (focus && p.eventId!==focus)) continue;
    if (!best || p.priority>best.priority || (p.priority===best.priority && p.date>best.date)) best=p;
  }
  return best;
}
