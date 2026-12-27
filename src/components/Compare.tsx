import { useLayoutEffect, useRef } from 'react';
import type { HistoricalEvent,RegionState } from '../types/schema';

export type CompareMode='before'|'changes'|'after';
export function Compare({event,mode,before,after,choose,exit}:{
  event:HistoricalEvent;mode:CompareMode;
  before:{date:string;regions:Record<string,RegionState>};
  after:{date:string;regions:Record<string,RegionState>};
  choose:(m:CompareMode)=>void;exit:()=>void;
}) {
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  const changed=Object.values(after.regions).filter(r=>{
    const old=before.regions[r.region.id];
    return old && (old.pointOwner!==r.pointOwner || old.surfaceOwner!==r.surfaceOwner);
  });
  const scope=new Set([...(event.regionIds??[]),...(event.childStages??[]).map(s=>s.regionId)]);
  const local=changed.filter(r=>scope.has(r.region.id));
  return <dialog className="compare" ref={ref} aria-label="战前战后对比" onCancel={e=>{e.preventDefault();exit()}}>
    <strong>{event.title} · 态势对比</strong>
    <p>{before.date} 至 {after.date}</p>
    <div>{(['before','changes','after'] as const).map((value,i)=>
      <button className="pixel-btn" key={value} aria-pressed={mode===value} onClick={()=>choose(value)}>
        {['战前','变化','战后'][i]}</button>)}</div>
    <p>{mode==='changes'?'以战后为底，金框标示影响范围变化，金圈标示城点易手。':mode==='before'?before.date:after.date}</p>
    <p>本战役关联地点中有 {local.length} 处记录变化。{local.map(r=>r.region.historicalShortName).join('、')}</p>
    <small>全图显示同期记录，不能把所有变化都归因于本战役。色块为影响范围示意。</small>
    <p><button className="pixel-btn" onClick={exit}>退出对比</button></p>
  </dialog>
}
