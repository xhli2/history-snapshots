import type { GuideStop } from '../engine/guide';

export interface GuideControls {
  date:string;
  activity:string[];
  index:number;
  playing:boolean;
  follow:boolean;
  title:string;
  stops: GuideStop[];
  onFollow:(value:boolean)=>void;
  onStep:(index:number)=>void;
  onPlay:()=>void;
  onExit:()=>void;
}

export function CampaignGuide({date,activity,index,playing,follow,title,stops,onStep,onFollow,onPlay,onExit}: GuideControls) {
  const stop = stops[index];
  return <aside className="campaign-guide" aria-label={title + '导览'}>
    <div className="guide-heading">
      <span>{title}　{index+1} / {stops.length}</span>
      <button onClick={onExit}>退出导览</button>
    </div>
    <div className="guide-steps">
      {stops.map((s,i)=><button key={s.date} title={s.date+' · '+s.title} aria-label={s.date+' · '+s.title}
        aria-current={index===i?'step':undefined} onClick={()=>onStep(i)} />)}
    </div>
    <div aria-live="polite">
      <small>{date===stop.date?'本站':'回顾'} · {stop.date} · {follow ? '跟随镜头' : '自由浏览'}</small>
      <h3>{stop.title}</h3>
      <p>{stop.text}</p>
      {date!==stop.date && <div className="guide-today">
        <strong>当日 · {date}</strong>
        <div>{activity.length ? activity.join(' · ') : '时间推进中，地图按当前日期更新。'}</div>
      </div>}
    </div>
    <div className="guide-buttons">
      <button disabled={!index} onClick={()=>onStep(index-1)}>上一步</button>
      <button onClick={onPlay}>{playing?'暂停':index===stops.length-1?'重播':'继续'}</button>
      <button disabled={index===stops.length-1} onClick={()=>onStep(index+1)}>下一步</button>
      <button aria-pressed={follow} onClick={()=>onFollow(!follow)}>{follow?'自动镜头':'恢复跟随'}</button>
    </div>
  </aside>;
}
