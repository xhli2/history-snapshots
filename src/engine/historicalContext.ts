import context from '../data/historicalContext.json';
import type {FormationRecord, RailwayLine, RailwaySegment, Region} from '../types/schema';

type Period={from?:string;until?:string};
export const inPeriod=(date:string,row:Period)=>
  (!row.from||row.from<=date) && (!row.until||date<=row.until);

export const evidence=(id:string)=>(context.sources as Record<string,string[]>)[id];
export const governmentsAt=(date:string)=>context.polities.filter(g=>inPeriod(date,g));

export function provinceVisible(id:string,date:string){
  const periods=context.provinceLabels.filter(p=>p.id===id);
  return periods.length===0 || periods.some(p=>inPeriod(date,p));
}
export function placeAt(region:Region,date:string){
  const name=region.names?.filter(n=>n.date<=date).pop();
  const division=provinceRecord(region.id,date);
  if(!name && !division) return region;
  return {...region,historicalName:name?.full??region.historicalName,
    historicalShortName:name?.short??region.historicalShortName,
    historicalProvince:division?.name??region.historicalProvince};
}

// Show predecessors only after the successor has entered the record.
export function predecessors(id:string,date:string,formations:FormationRecord[]){
  const current=formations.find(f=>f.id===id);
  if(!current || current.validFrom>date) return [];
  return context.successions.filter(e=>e.toId===id).flatMap(e=>{
    const prior=formations.find(f=>f.id===e.fromId);
    return prior && prior.validUntil<current.validFrom?[prior]:[];
  });
}

export const railwayEvidence=(line:string)=>context.railwayEvidence.find(r=>r.line===line);
export const corridor=(segment:string)=>context.corridors.includes(segment);

// Month/year evidence cannot justify selecting the first day of that period.
export function segmentVisible(line:string,segment:RailwaySegment,date:string){
  if(segment.service) return segment.service.some(p=>inPeriod(date,p));
  const record=railwayEvidence(line);
  if(!record) return date>=context.coverage.from && date<=context.coverage.until;
  const opened=record.opened;
  return date<=context.coverage.until && (opened.length===10
    ? date>=opened : date.slice(0,opened.length)>opened);
}
export function railsAt(lines:RailwayLine[],date:string){
  return lines.flatMap(line=>{
    const segments=line.segments.filter(s=>segmentVisible(line.id,s,date));
    return segments.length?[{...line,segments}]:[];
  });
}
export function canTraceRail(lines:RailwayLine[],id:string,date:string){
  const line=lines.find(l=>l.id===id);
  return !!line?.segments.length && line.segments.every((s,i)=>
    !corridor(s.id) && segmentVisible(id,s,date) &&
    (!i || line.segments[i-1].toRegionId===s.fromRegionId));
}

export function institutionAt(id:string,date:string){
  return context.institutions.find(r=>r.id===id && inPeriod(date,r));
}
export function armyLabel(id:string,date:string,records:FormationRecord[]):string {
  const record=records.find(f=>f.id===id);
  const link=context.successions.find(r=>r.toId===id);
  if(!record || !link) return '';
  if(date>=record.validFrom) return date<=record.validUntil ? link.after : '';
  const prior=records.find(r=>r.id===link.fromId);
  if(!prior) return '';
  if(date<prior.validFrom){
    return context.successions.some(r=>r.toId===prior.id) ? armyLabel(prior.id,date,records) : '';
  }
  if(prior.id==='fm_cpc_zhongye' && date<'1948-05-09') return '晋冀鲁豫野战军';
  return link.before;
}
export function provinceRecord(id:string,date:string){
  return context.administration.find(d=>d.region===id && inPeriod(date,d));
}
