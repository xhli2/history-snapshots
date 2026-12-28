import rules from '../data/control.json';
import type {RegionState,WorldState} from '../types/schema';
import {governmentsAt,inPeriod} from './historicalContext';

export function sideName(id:string){
  return (rules.sides as Record<string,string>)[id]??'待核';
}
export function controlRecord(r:RegionState,date:string){
  return rules.records.find(row=>row.region===r.region.id && row.point===r.pointOwner && inPeriod(date,row));
}

// A cell without a radius still clips its neighbours. Never fill its unbounded area.
export function hasFootprint(r:RegionState){
  return !r.region.theaterOnly && (r.region.maxInfluenceRadius??0)>0;
}
export function hasInfluence(r:RegionState){
  return hasFootprint(r) && r.surfaceOwner!=='neutral' && sideName(r.surfaceOwner)!=='待核';
}

export function contactsOn(date:string){
  return rules.contacts.filter(row=>inPeriod(date,row));
}

export function governmentSeats(world:WorldState){
  return governmentsAt(world.date).flatMap(g=>{
    const seat=rules.seats.find(s=>s.id===g.id);
    if(!seat)return [];
    const hq=seat.timeline ? world.activeHqs.find(h=>h.timeline.id===seat.timeline) : undefined;
    const id=seat.region??hq?.currentStage.regionId;
    const city=id && world.regions[id];
    if(!city)return [];
    return [{id:g.id,name:g.name,city,label:seat.label??hq?.timeline.shortLabel??g.name,
      accent:seat.accent,source:g.source}];
  });
}
