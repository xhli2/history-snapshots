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

// A formation can be linked to a map unit without being its direct parent.
export function formationName(f:FormationRecord,date:string) {
  if(f.id==='fm_cpc_zhongye') return date<'1948-05-09'?'晋冀鲁豫野战军':'中原野战军';
  const original=f.name.split('（→')[0];
  const change=f.reorganization;
  if(change && date>change.after) {
    if(date.slice(0,7)>change.month) return change.name;
    if(date.slice(0,7)===change.month) return original+'（本月改编，日期待核）';
  }
  if(f.parentFormationId==='fm_cpc_zhongye' && date<'1948-05-09') return original.replace(/^中野/,'晋冀鲁豫野战军');
  return original;
}

export function formationPaths(unit:UnitState,formations:FormationRecord[],date:string) {
  if(!unit.active) return [];
  return formations.filter(f=>f.validFrom<=date && date<=f.validUntil &&
    f.factionId===(unit.currentFactionId??unit.unit.factionId) &&
    (f.linkedUnitIds?.includes(unit.unit.id) || (unit.unit.id==='unit_liu_deng' && f.id==='fm_cpc_zhongye')))
    .map(f=>{
      const path=[f];
      let parent=formationParent(f,formations,date);
      while(parent && !path.includes(parent)) {
        path.unshift(parent);
        parent=formationParent(parent,formations,date);
      }
      return path;
    });
}
