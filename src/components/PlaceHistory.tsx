import {useEffect,useState} from 'react';
import {placeIndex} from '../data/placeIndex';
import './placeHistory.css';

export function PlaceHistory({place,day}:{place:string;day:string}){
  const city=placeIndex.find(c=>c.id===place||c.name===place);
  const [review,setReview]=useState(false);
  useEffect(()=>{
    if(!review)return;
    const lock=()=>setReview(false);
    window.addEventListener('pageshow',lock);
    return ()=>window.removeEventListener('pageshow',lock);
  },[review]);
  if(!city){
    const notes:Record<string,string>={
      '下关':'滇缅公路沿线的下关，与马关条目中的日本下关分列。',
      '马关':'此处指日本下关，与滇缅公路沿线的下关分列。',
      '汉阳':'汉阳单列，未将武汉市域或汉口的记录并入此点。',
      '武汉':'此处按武汉城市范围定位，不自动对应汉阳或汉口。',
      wuhan:'此点沿用主线的历史称谓，未合并汉阳与武汉市域记录。',
      '江宁':'江宁为本专题地名，未将其他年代的政区范围套用到此处。',
      nanjing:'与清代江宁的行政范围分开记录。'
    };
    return notes[place]?<p className="place-history">{notes[place]}</p>:null;
  }
  const rows=city.rows.filter(row=>review||row[2]<=day);
  return <details className="place-history" onToggle={e=>{if(!e.currentTarget.open)setReview(false)}}>
    <summary>{city.name} · 其他年代</summary>
    <button type="button" onClick={()=>setReview(!review)}>{review?'返回历史进程':'完整回顾'}</button>
    <p>{review?'回顾模式 · 含后续记录':'历史进程 · 截至当前日期'}。仅定位城市，不推定厂址、港界或行政范围。</p>
    {!rows.length && <p>截至当日暂无可查记录。</p>}
    {rows.map(([era,date,,title])=><a key={era+date}
      href={era==='1945'?'?date='+date+'&region='+city.id:'?era='+era+'&date='+date+'&place='+city.id}
      onClick={e=>{
        if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
        setReview(false);
        window.dispatchEvent(new Event('place-depart'));
        try{sessionStorage.setItem('place-arrival',e.currentTarget.search)}catch{/* Native back still works. */}
      }}>{date}　{title}</a>)}
  </details>
}

export function cityQuery(name:string|null,date:string){
  const city=placeIndex.find(c=>c.name===name && c.rows.some(row=>row[1]===date));
  return city?'&place='+city.id:'';
}

export function initialCity(date:string){
  if(typeof window==='undefined')return null;
  const query=new URLSearchParams(location.search);
  if(query.get('date')!==date)return null;
  return placeIndex.find(c=>c.id===query.get('place') &&
    c.rows.some(row=>row[0]===query.get('era')&&row[1]===date))?.name??null;
}
