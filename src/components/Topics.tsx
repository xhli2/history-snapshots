import { useContext } from 'react';
import { Reading } from './Story';
import { topicsAt } from '../engine/topics';
import type { LifeEntry } from '../engine/life';
import type { HistoricalEvent } from '../types/schema';

export function Topics({events,date,onLifeEntry,eventId}:{events:HistoricalEvent[];date:string;onLifeEntry:(entry:LifeEntry)=>void;eventId?:string}) {
  const session=useContext(Reading);
  const paths=topicsAt(events,date).filter(c=>!eventId || c.steps.some(s=>s.event?.id===eventId));
  if (!paths.length) return null;
  return <div className="topic-paths">
    {!eventId && <div className="topic-section">历史脉络 · 截至 {date}</div>}
    {paths.map(({title,steps})=><details key={title} className="life-notes">
      <summary>{eventId && '关联专题 · '}{title} · {steps.length}</summary>
      <div className="life-dates">
        {steps.map(({event,entry,label,why,date:day})=><div key={label}>
          <button type="button" disabled={!!eventId && event?.id===eventId} onClick={()=>{
            if(event) session.jump(event.id,day);
            else if(entry) onLifeEntry(entry);
          }}><time>{day}</time>{label}{eventId && event?.id===eventId ? ' · 当前' : ' ↗'}</button>
          <p>{why}</p>
        </div>)}
      </div>
    </details>)}
  </div>;
}
