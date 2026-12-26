import {useState} from 'react';
const key = 'history-snapshots:intro-seen';
const steps = [
  ['先选一个日期','拖动下方时间轴，或点播放。右侧会列出当日正在发生的事件。'],
  ['再看部队往哪里走','滚轮放大，拖动地图。星标表示中共中央驻地，虚线表示概略行程。'],
  ['跟随一场战役','在右侧「专题导览」选择淮海、辽沈、平津或渡江，随时可以暂停。'],
];
export function FirstVisit({start}:{start:()=>void}) {
  const [step,setStep] = useState(()=>{
    if (['date','event','person','region','unit'].some(k=>new URLSearchParams(location.search).has(k))) return -1;
    try { if (localStorage.getItem(key)) return -1; } catch { /* storage optional */ }
    return 0;
  });
  function close() {
    try { localStorage.setItem(key,'1'); } catch { /* storage optional */ }
    setStep(-1);
  }
  if (step<0) return null;
  return <aside className="first-visit" aria-label="初次使用" onKeyDown={e=>{if(e.key==='Escape')close()}}>
    <button className="intro-close" type="button" aria-label="关闭提示" onClick={close}>×</button>
    <div aria-live="polite"><strong>{step+1} / 3　{steps[step][0]}</strong><p>{steps[step][1]}</p></div>
    <button type="button" className="pixel-btn" onClick={close}>自己探索</button>
    <button type="button" className="pixel-btn active" onClick={()=>{
      if (step<2) setStep(step+1); else {close();start()}
    }}>{step<2?'下一步':'开始淮海导览'}</button>
  </aside>
}
