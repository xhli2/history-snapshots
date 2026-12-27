import { dataset } from '../data';
import type { MilitaryUnit, UnitLineageRef } from '../types/schema';

const {units, characters, events, ordersOfBattle} = dataset;
const byId = new Map(units.map(u=>[u.id,u]));

export function displayDate(unit: MilitaryUnit, date: string) {
  return date < unit.activeFrom ? unit.activeFrom : date > unit.activeUntil ? unit.activeUntil : date;
}

// Match complete names in the recorded roster only. Parentheses may mention other people.
function personnel(unit: MilitaryUnit) {
  const names = (unit.commander ?? '').replace(/（[^）]*）|\([^)]*\)/g,'')
    .replace(/等$/, '').split(/[、，,·/\s]+/);
  return characters.filter(c=>names.includes(c.name) || c.commandUnitIds?.includes(unit.id))
    .map(person=>({person, listed:names.includes(person.name)}));
}

function campaigns(unit: MilitaryUnit) {
  return events.flatMap(event=>{
    if (event.category !== 'campaign') return [];
    const orders = ordersOfBattle.filter(o=>o.eventId===event.id && o.formationUnitId===unit.id);
    const stages = (event.childStages ?? []).filter(s=>
      s.unitIds?.includes(unit.id) || s.targetUnitIds?.includes(unit.id) ||
      s.arcSegments?.some(a=>a.unitId===unit.id) || orders.some(o=>o.stageId===s.id));
    const direct = event.patches.militaryMove?.unitId===unit.id ||
      event.patches.encirclement?.unitIds?.includes(unit.id);
    if (!direct && !orders.length && !stages.length) return [];
    return [{event, stages, orders}];
  });
}

export const records = new Map(units.map(unit=>[unit.id, {
  unit, people:personnel(unit), campaigns:campaigns(unit),
}]));

export function linkedRecords(personId:string) {
  return [...records.values()].filter(r=>r.people.some(p=>p.person.id===personId))
    .sort((a,b)=>a.unit.activeFrom.localeCompare(b.unit.activeFrom));
}

export function lineage(unit: MilitaryUnit) {
  const links = new Map<string, {unit:MilitaryUnit; label:string; note?:string}>();
  function add(ref:UnitLineageRef, before:boolean) {
    const other = byId.get(ref.unitId);
    if (!other || links.has(other.id)) return;
    const overlaps = other.activeFrom < unit.activeUntil && unit.activeFrom < other.activeUntil;
    const label = overlaps ? '同期关联' : before ? '此前记录' : '后续记录';
    links.set(other.id,{unit:other,label,note:ref.note});
  }
  unit.predecessors?.forEach(r=>add(r,true));
  unit.successors?.forEach(r=>add(r,false));
  for (const other of units) {
    const from = other.predecessors?.find(r=>r.unitId===unit.id);
    const to = other.successors?.find(r=>r.unitId===unit.id);
    if (from) add({...from,unitId:other.id},false);
    else if (to) add({...to,unitId:other.id},true);
  }
  return [...links.values()].sort((a,b)=>a.unit.activeFrom.localeCompare(b.unit.activeFrom));
}

// Filter before counting: a later posting must not leak even through a badge.
export function campaignsAt(unitId:string,date:string) {
  const record=records.get(unitId);
  if (!record || date<record.unit.activeFrom) return [];
  return record.campaigns.flatMap(({event,stages,orders})=>{
    if (event.date>date) return [];
    const started=stages.filter(s=>s.date<=date);
    if (stages.length && !started.length) return [];
    return [{event,stages:started,orders:date>=(event.endDate??event.date) ? orders : []}];
  });
}
