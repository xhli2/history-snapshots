import type { HistoricalEvent, OrderOfBattleEntry, FormationRecord, UnitState } from '../types/schema';

export function activeParent(child: UnitState, candidate?: UnitState) {
  if (!child.active || !candidate?.active || candidate.unit.id === child.unit.id ||
      child.unit.parentUnitId !== candidate.unit.id) return undefined;
  return (child.currentFactionId ?? child.unit.factionId) ===
    (candidate.currentFactionId ?? candidate.unit.factionId) ? candidate : undefined;
}

export function formationParent(child: FormationRecord, records: FormationRecord[], date: string) {
  if (date < child.validFrom || date > child.validUntil) return undefined;
  return records.find(p => p.id === child.parentFormationId && p.id !== child.id &&
    p.factionId === child.factionId && p.validFrom <= date && date <= p.validUntil);
}

export function commandAt(id:string,faction:string,date:string,orders:OrderOfBattleEntry[],events:HistoricalEvent[]) {
  return orders.flatMap(o=>{
    if (!o.commandLinks || o.sideFactionId!==faction) return [];
    const event=events.find(e=>e.id===o.eventId);
    const scope=o.stageId ? event?.childStages?.find(s=>s.id===o.stageId) : event;
    if (!scope) return [];
    return o.commandLinks.flatMap(link=>{
      const from=link.from ?? scope.date;
      const to=link.to ?? scope.endDate ?? scope.date;
      return link.units.includes(id) && from<=date && date<=to
        ? [{...link,from,source:o.sources[0],order:o.id}] : [];
    });
  });
}
