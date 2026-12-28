import type { RailwayLine,WorldState } from '../types/schema';
import {corridor} from '../engine/historicalContext';
import {lifeEntries, type LifeEntry, type railwayProgress} from '../engine/life';

interface Props {
  line:RailwayLine;
  world:WorldState;
  progress:ReturnType<typeof railwayProgress>;
  visit:(record:LifeEntry)=>void;
}

export function RailSegments({line,world,progress,visit}:Props){
  const reports=lifeEntries.filter(r=>r.railway===line.id && r.date<=world.date);
  function name(id:string){
    if(line.id==='rail_jinpu' && id==='nanjing')return '浦口';
    return world.regions[id]?.region.historicalShortName??'待核';
  }
  return <div className="rail-segments">
    {line.segments.map(s=>{
      const a=world.regions[s.fromRegionId]?.pointOwner,b=world.regions[s.toRegionId]?.pointOwner;
      const state=corridor(s.id)?'direction':s.disruption?.date===world.date?'cut':
        progress.segments.has(s.id)?'repair':'unknown';
      const label={direction:'方向示意',cut:'军事联系中断',repair:'有修通记录',unknown:'通行待核'}[state];
      return <div key={s.id}>
        {s.id==='jp_bengbu_nanjing' && progress.bridge &&
          <div className="bridge-state" data-bridge={progress.bridge}>
            蚌埠淮河大桥 · {progress.bridge==='open'?'已有通车记录':'尚未接通，南北不能直通'}
          </div>}
        <div className="rail-row" data-state={state}>
          <span>{name(s.fromRegionId)}—{name(s.toRegionId)}</span>
          {a && b && a!==b && <small>跨阵营</small>}
          <b>{label}</b>
        </div>
      </div>;
    })}
    {reports.length>0 && <nav aria-label="已发生的铁路记录">
      {reports.map(r=><button key={r.date} type="button" onClick={()=>visit(r)}
        title={r.title} aria-label={r.date+' '+r.title}>{r.date}</button>)}
    </nav>}
  </div>;
}
