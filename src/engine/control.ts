import original from '../data/control.json';
import type {RegionState,WorldState} from '../types/schema';
import {defaultHistory,inPeriod} from './historicalContext';

export function createControl(rules:Omit<typeof original,"sides"> & {sides:Record<string,string>},history:typeof defaultHistory){
  function sideName(id:string){
    return (rules.sides as Record<string,string>)[id]??'待核';
  }
  function controlRecord(r:RegionState,date:string){
    return rules.records.find(row=>row.region===r.region.id && row.point===r.pointOwner && inPeriod(date,row));
  }

  // A cell without a radius still clips its neighbours. Never fill its unbounded area.
  function hasFootprint(r:RegionState){
    return !r.region.theaterOnly && (r.region.maxInfluenceRadius??0)>0;
  }
  function hasInfluence(r:RegionState){
    return hasFootprint(r) && r.surfaceOwner!=='neutral' && sideName(r.surfaceOwner)!=='待核';
  }

  function contactsOn(date:string){
    return rules.contacts.filter(row=>inPeriod(date,row));
  }

  function governmentSeats(world:WorldState){
    return history.governmentsAt(world.date).flatMap(g=>{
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
  return {history,sideName,controlRecord,hasFootprint,hasInfluence,contactsOn,governmentSeats};
}

export const defaultControl=createControl(original,defaultHistory);
export const {sideName,controlRecord,hasFootprint,hasInfluence,contactsOn,governmentSeats}=defaultControl;
