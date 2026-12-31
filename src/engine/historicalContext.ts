import original from '../data/historicalContext.json';
import type {FormationRecord, RailwayLine, RailwaySegment, Region} from '../types/schema';

type Period={from?:string;until?:string};
export const inPeriod=(date:string,row:Period)=>
  (!row.from||row.from<=date) && (!row.until||date<=row.until);

export function createHistory(context:Omit<typeof original,"sources"> & {sources:Record<string,string[]>}){
  // Only reproject administrative boundaries when a visibility window changes.
  const changes=context.provinceLabels.flatMap(row=>{
    const days=row.from?[row.from]:[];
    if(row.until)days.push(new Date(Date.parse(row.until)+86400000).toISOString().slice(0,10));
    return days;
  }).sort().reverse();
  const divisionDate=(date:string)=>changes.find(day=>day<=date)??context.coverage.from;
  const evidence=(id:string)=>(context.sources as Record<string,string[]>)[id];
  const governmentsAt=(date:string)=>context.polities.filter(g=>inPeriod(date,g));

  function provinceVisible(id:string,date:string){
    const periods=context.provinceLabels.filter(p=>p.id===id);
    return periods.length===0 || periods.some(p=>inPeriod(date,p));
  }
  function placeAt(region:Region,date:string){
    const name=region.names?.filter(n=>n.date<=date).pop();
    const division=provinceRecord(region.id,date);
    if(!name && !division) return region;
    return {...region,historicalName:name?.full??region.historicalName,
      historicalShortName:name?.short??region.historicalShortName,
      historicalProvince:division?.name??(name && name.short!==region.historicalShortName && region.historicalProvince?.includes(region.historicalShortName) ? "更名后的行政隶属待核" : region.historicalProvince)};
  }

  // Show predecessors only after the successor has entered the record.
  function predecessors(id:string,date:string,formations:FormationRecord[]){
    const current=formations.find(f=>f.id===id);
    if(!current || current.validFrom>date) return [];
    return context.successions.filter(e=>e.toId===id).flatMap(e=>{
      const prior=formations.find(f=>f.id===e.fromId);
      return prior && prior.validUntil<current.validFrom?[prior]:[];
    });
  }

  const railwayEvidence=(line:string)=>context.railwayEvidence.find(r=>r.line===line);
  const corridor=(segment:string)=>context.corridors.includes(segment);

  // Month/year evidence cannot justify selecting the first day of that period.
  function segmentVisible(line:string,segment:RailwaySegment,date:string){
    if(segment.service) return segment.service.some(p=>inPeriod(date,p));
    const record=railwayEvidence(line);
    if(!record) return context.baselineRailways.includes(line) && inPeriod(date,context.coverage);
    const opened=record.opened;
    return date<=context.coverage.until && (opened.length===10
      ? date>=opened : date.slice(0,opened.length)>opened);
  }
  function railsAt(lines:RailwayLine[],date:string){
    return lines.flatMap(line=>{
      const segments=line.segments.filter(s=>segmentVisible(line.id,s,date));
      return segments.length?[{...line,segments}]:[];
    });
  }
  function canTraceRail(lines:RailwayLine[],id:string,date:string){
    const line=lines.find(l=>l.id===id);
    return !!line?.segments.length && line.segments.every((s,i)=>
      !corridor(s.id) && segmentVisible(id,s,date) &&
      (!i || line.segments[i-1].toRegionId===s.fromRegionId));
  }

  function institutionAt(id:string,date:string){
    return context.institutions.find(r=>r.id===id && inPeriod(date,r));
  }
  function armyLabel(id:string,date:string,records:FormationRecord[]):string {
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
  function provinceRecord(id:string,date:string){
    return context.administration.find(d=>d.region===id && inPeriod(date,d));
  }
  return {coverage:context.coverage,divisionDate,evidence,governmentsAt,provinceVisible,placeAt,predecessors,railwayEvidence,corridor,segmentVisible,railsAt,canTraceRail,institutionAt,armyLabel,provinceRecord};
}

export const defaultHistory=createHistory(original);
export const {evidence,governmentsAt,provinceVisible,placeAt,predecessors,railwayEvidence,corridor,segmentVisible,railsAt,canTraceRail,institutionAt,armyLabel,provinceRecord}=defaultHistory;
