import {useEffect,useState} from 'react';
import {chapters,lookupPeriod,ruler,scales,validSelection} from '../engine/overview';
import './overview.css';

type Props={initial:string;leave?:()=>void};
export default function Overview({initial,leave}:Props){
  const [value,setValue]=useState(validSelection(initial)?initial:'1840');
  const [draft,setDraft]=useState(initial||value);
  const [error,setError]=useState(!!initial&&!validSelection(initial));
  const [level,setLevel]=useState(0);
  const [hover,setHover]=useState('');
  const {count,index,at,position}=ruler(value,level);
  const {chapter,before,after,matches,daily}=lookupPeriod(value);
  const href='?overview='+value;
  useEffect(()=>{
    if(leave)return;
    document.title='历史切片 · 百年通览 · '+value;
    if(error)return;
    const timer=setTimeout(()=>history.replaceState(null,'',href),150);
    return ()=>clearTimeout(timer);
  },[value,leave,href,error]);
  function select(next:string){
    setDraft(next);
    setHover('');
    setError(!validSelection(next));
    if(validSelection(next))setValue(next);
  }
  const percent=(n:number)=>100*n/(count-1)+'%';
  const ticks=Array.from({length:count},(_,i)=>i).filter(i=>i===0||i===count-1||
    (i%(level===0?20:level===1?24:level===2?2:5)===0 && count-1-i>count/14));
  const hint=hover && lookupPeriod(hover);
  return <div className="century">
    <div className="century-head">
      <div><small>历史切片　/　1840–1951</small><h2 id="overview-title">百年通览</h2></div>
      {leave?<a href={href} target="_blank" rel="noreferrer">单独打开 ↗</a>:<a href="?">返回主线</a>}
    </div>
    <div className="century-tools">
      <div role="group" aria-label="时间刻度">{scales.map((scale,i)=><button key={scale} aria-pressed={level===i} onClick={()=>{
          setLevel(i);
          const axis=ruler(value,i);
          if(i>0 && value.length<(i===3?10:7))select(axis.at(axis.index));
          else setHover('');
        }}>{scale}</button>)}</div>
      <form onSubmit={e=>{e.preventDefault();select(draft.trim())}}>
        <input aria-label="输入年份、年月或日期" placeholder="1900 或 1948-11-06" value={draft} onChange={e=>setDraft(e.target.value)}/>
        <button>定位</button>
      </form>
    </div>
    {error && <div role="alert">请输入 1840–1951 年间的有效年份、年月或日期，如 1842-08-29。</div>}
    <div className="century-ruler">
      <div className="century-track">
        {chapters.map(c=>{
          const left=Math.max(0,position(c.first.day)),right=Math.min(count-1,position(c.last.day));
          if(left>right)return null;
          return <div key={c.title} className={c.daily?'daily':'selected-period'} style={{left:percent(left),width:percent(right-left)}}/>;
        })}
        {chapters.filter(c=>!c.daily).flatMap(c=>c.points.map(p=>{
          const n=position(p.day);
          return n>=0 && n<count?<i key={p.date} style={{left:percent(Math.min(n,count-1))}}/>:null;
        }))}
        {ticks.map(i=><span key={i} style={{left:percent(i)}}>{level===0?at(i):level===1?at(i).slice(0,4):at(i).slice(-2)+(level===2?'月':'日')}</span>)}
        <input type="range" min={0} max={count-1} value={index} aria-label="百年时间轴" aria-valuetext={at(index)}
          onChange={e=>select(at(+e.target.value))}
          onPointerMove={e=>{const b=e.currentTarget.getBoundingClientRect();setHover(at(Math.round((count-1)*Math.min(1,Math.max(0,(e.clientX-b.left-8)/(b.width-16))))))}}
          onPointerLeave={()=>setHover('')}/>
      </div>
    </div>
    <div className="century-key">
      <span>▏专题站点</span><span>━ 逐日主线</span><span>灰色为未衔接时段</span>
      {!hint && level>0 && <strong>{at(0)} 至 {at(count-1)}</strong>}
      {hint && <strong>{hover} · {hint.daily?'逐日可查':hint.matches.length?'有选录':hint.chapter?'暂无站点':'资料空档'}</strong>}
    </div>
    <div className="century-result" aria-live="polite">
      <div className="century-caption"><b>{value}</b> {daily?'逐日主线':matches.length?chapter?.title:chapter?'专题内暂无该时段站点':'资料空档'}</div>
      {daily?<div className="century-links">
        <a href={'?date='+daily.from} onClick={leave}>进入主线 · {daily.from} →</a>
        {daily.from!==daily.until && <span>可逐日查看至 {daily.until}</span>}
      </div>:matches.length?<div className="century-links">{matches.map(p=>
        <a key={p.date} href={p.href} onClick={leave}>{p.date}{p.date.length===4?" 年内":p.date.length===7?" 月内":""} ↗</a>)}</div>:
        <div className="century-links">
          {before && <a href={before.href} onClick={leave}>← 前一记录 · {before.date}</a>}
          {after && <a href={after.href} onClick={leave}>后一记录 · {after.date} →</a>}
        </div>}
    </div>
    <div className="century-grid">{chapters.map(c=>
      <button key={c.title} aria-pressed={chapter===c} onClick={()=>{setLevel(0);select(c.first.date.slice(0,4))}}>
        <small>{c.first.date.slice(0,4)}–{c.last.date.slice(0,4)}　{c.daily?'逐日':c.points.length+' 站'}</small>
        {c.title}{(c.daily||c.first.date==='1840-06') && <small>◇ 含历史特写</small>}
      </button>)}</div>
    <small>拖动定位，点击日期进入地图。专题按站选录，只有年或月的记录按期末排序。空档内不推算历史状态。</small>
  </div>
}
