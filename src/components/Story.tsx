import { createContext,useContext } from 'react';
import index from '../data/narratives.json';
import { projectStory,type Story } from '../engine/locks.mjs';
import type { HistoricalEvent } from '../types/schema';

export const stories:Record<string,Story>=index;
export const Reading = createContext({
  compare:(event:HistoricalEvent)=>{void event},jump:(id:string,date:string)=>{void id;void date},reviewId:'', review: (id:string)=>{void id},
});
export function StoryCard({event,date,events}:{event:HistoricalEvent;date:string;events:HistoricalEvent[]}) {
  const session=useContext(Reading);
  const review=session.reviewId===event.id;
  const card=projectStory(event,stories[event.id],events,date,review);
  if (!card) return null;
  return <section className="story" data-story={event.id}>
    <button className="related-btn" aria-pressed={review} onClick={()=>session.review(review?'':event.id)}>
      {review?'返回历史进程':'完整回顾（含后续）'}
    </button>
    {card.links.length>0 && <nav aria-label="历史关联"><strong>历史关联</strong>{card.links.map(link=>
      <div key={link.target}><button className="related-btn" onClick={()=>session.jump(link.target,link.date)}>
        {link.kind} · {link.title} ↗
      </button><div>{link.note}</div></div>)}</nav>}
    <details><summary>背景与双方目标</summary><p>{card.background}</p><p>{card.objectives}</p></details>
    {card.turns.map(t=><div key={t.date}>{t.date<=date ? '✓' : '回顾'} {t.date} · {t.label}</div>)}
    {card.ended && <button className="related-btn" onClick={()=>session.compare(event)}>战前战后对比</button>}
    {card.result ? <details key={review?'review':'ended'} open={review}>
      <summary>战果、影响与资料说明</summary>
      <p>{card.result.summary}</p><p>{card.result.impact}</p><p>{card.result.limit}</p>
      {event.sources.map((s,i)=><div key={i}>{s.url?<a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>:s.title}</div>)}
    </details> : <small>战果与后续影响 · 结束后展开</small>}
  </section>
}
