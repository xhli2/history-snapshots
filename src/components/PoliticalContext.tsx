import type {WorldState} from '../types/schema';
import type {Destination} from '../engine/navigation';
import './politicalContext.css';

export function PoliticalContext({world,regionId,navigate}:{world:WorldState;regionId:string;navigate:(d:Destination)=>void}){
  const {actors,past}=world.references.control.politicalContext(world,regionId);
  const locate=(id:string,date=world.date)=>navigate({kind:'region',id,date});
  return <details className="political-context">
    <summary>政权与驻控 · {world.date}</summary>
    <p>中枢标记只说明机构位置。驻军、外围影响和行政隶属分别记录。</p>
    {actors.map(actor=>{
      const current=actor.moves[actor.moves.length-1];
      return <section key={actor.id}>
        <strong>{actor.name}</strong>
        {actor.source && <a href={actor.source[1]} target="_blank" rel="noreferrer" title={actor.source[0]}>背景 ↗</a>}
        {current?<button className="seat-now" onClick={()=>locate(current.region)}>当日中枢 · {world.regions[current.region].region.historicalShortName} ↗</button>:<p>当日驻地待核</p>}
        {actor.moves.length>1 && <details><summary>中枢位置记录</summary>
          {actor.moves.map((m,i)=><button key={m.date} onClick={()=>locate(m.region,m.date)}>{m.date}　{m.name}{i===0?' · 起始记录':''}</button>)}
        </details>}
        {actor.offices.filter(o=>o.region===regionId || o.date===world.date).map(o=><div key={o.date+o.name}>
          <button onClick={()=>locate(o.region,o.date)}>{o.date}　{world.regions[o.region].region.historicalShortName} · {o.name}</button>
          <p>{o.note} <a href={o.source} target="_blank" rel="noreferrer">依据 ↗</a></p>
        </div>)}
      </section>;
    })}
    {!!past.length && <section><strong>本城此前的驻控记录</strong>
      {past.map(row=><button key={row.date} onClick={()=>locate(regionId,row.date)}>{row.date}　{row.label}</button>)}
    </section>}
  </details>;
}
