import {useEffect,useState,useRef} from 'react';
import {coast,events,points,ports,scenes,type Site} from '../data/coast1840';
import {geoJsonGeometryToPath,projectLonLat} from '../engine/geoProjection';
import type {LonLat} from '../types/schema';
import {addDays,daysBetween} from '../engine/timelineEngine';
import './coast1840.css';

const frame={width:720,height:620,lonMin:103,lonMax:134,latMin:20,latMax:42,padding:12};
const land=coast.sheets[0].land.features.map(f=>geoJsonGeometryToPath(f.geometry,frame)).join(' ');
// Interpolate through each geographic anchor and limit tangent length at tight turns.
function curve(coords:LonLat[]){
  const pts=coords.map(p=>projectLonLat(p,frame));
  function handle(i:number,sign:number){
    const p=pts[i],a=pts[i-1]??p,b=pts[i+1]??p;
    const dx=b.x-a.x,dy=b.y-a.y;
    const k=sign*Math.min(Math.hypot(p.x-a.x,p.y-a.y),Math.hypot(p.x-b.x,p.y-b.y))/(3*(Math.hypot(dx,dy)||1));
    return (p.x+k*dx).toFixed(2)+' '+(p.y+k*dy).toFixed(2);
  }
  return pts.map((p,i)=>(i?'C'+handle(i-1,1)+' '+handle(i,-1)+' ':'M')+p.x.toFixed(2)+' '+p.y.toFixed(2)).join(' ');
}
const waters=coast.dataset.terrain.rivers.map(r=>({...r,path:curve(r.coords)}));
const routes=scenes.map(s=>s.route && curve(s.route));
// Draw the close neighbours last so the five port highlights never hide them.
const names=(Object.keys(points) as Site[]).sort((a,b)=>Number(ports.includes(b))-Number(ports.includes(a)));
const offsets:Record<Site,[number,number]>={
  北京:[-14,-8],大沽口:[16,10],定海:[42,9],镇海:[-34,-9],宁波:[-29,13],广州:[-29,-10],虎门:[-34,11],
  香港岛:[37,19],珠江口:[-23,32],厦门:[20,13],福州:[-21,-7],吴淞口:[35,-18],上海:[42,1],镇江:[-11,-26],江宁:[-24,-7]
};
const last=scenes.length-1;
const clauses=[
  ['通商 · 第二条','广州、厦门、福州、宁波、上海列为通商口岸，准英国派驻领事。点亮表示条约列名，各口另有实际开埠日期。'],
  ['割地 · 第三条','清政府割让香港岛给英国。斜纹只标香港岛所在位置，不包括九龙和新界。'],
  ['赔款 · 第四至七条','共计 2,100 万银元，包括鸦片价款 600 万、商欠 300 万和军费 1,200 万，分期支付。'],
  ['关税 · 第十条','约定另订并公布进出口税则。具体税率未在本条列出。']
];
export function startIndex(query:string){
  const date=new URLSearchParams(query).get('date')??'';
  const exact=scenes.findIndex(s=>s.date===date);
  if(exact>=0)return exact;
  if(!coast.covers(date))return 0;
  return Math.max(0,events.filter(e=>e.date<=date).length-1);
}
const start=events[0].date;
const duration=daysBetween(start,coast.until);
const percent=(date:string)=>100*daysBetween(start,date)/duration+'%';

export default function Coast1840({initial,initialScale=1}:{initial?:number;initialScale?:number}){
  const [day,setDay]=useState(()=>{
    if(initial!=null)return events[initial].date;
    const query=window.location.search;
    const date=new URLSearchParams(query).get('date')??'';
    return coast.covers(date) && date>=start?date:events[startIndex(query)].date;
  });
  const index=events.filter(e=>e.date<=day).length-1;
  const panel=useRef<HTMLDivElement>(null);
  const [scale,zoom]=useState(initialScale);
  const [playing,play]=useState(false);
  const [hold,setHold]=useState(true);
  const [clause,setClause]=useState(0);
  const [paused,setPaused]=useState(false);
  const scene=scenes[index],event=events[index];
  const world=coast.state(day);
  const stamp=day===event.date ? scene.date : day;
  const signed=world.appliedEventIds.includes(events[last].id);
  const occupied=world.appliedEventIds.includes('coast-1841-01-26');
  const treatyPorts=signed && clause===0;
  const [selected,select]=useState<Site|null>(null);
  const focus=selected??scene.site;
  function jump(i:number,automatic=false,date=events[i].date){
    select(null);setClause(0);setPaused(false);zoom(1);panel.current?.scrollTo(0,0);
    setDay(date);
    play(automatic && i<last && !(hold && scenes[i].stop));
  }
  useEffect(()=>{
    document.title='历史切片 · 第一次鸦片战争 · '+stamp;
    const sync=()=>window.history.replaceState(null,'','?era=1840&date='+stamp);
    if(day===event.date){sync();return}
    const timer=window.setTimeout(sync,160);
    return ()=>window.clearTimeout(timer);
  },[stamp,day,event.date]);
  useEffect(()=>{
    if(!playing)return;
    const timer=window.setTimeout(()=>jump(index+1,true),4800);
    return ()=>window.clearTimeout(timer);
  },[playing,hold,index]);
  const govt=world.references.history.governmentsAt(world.date)[0];
  const center=projectLonLat(points[focus],frame);
  const halfW=360/scale,halfH=310/scale;
  const top=Math.min(620-2*halfH,Math.max(0,center.y-halfH));
  const box=scale>1?[center.x-halfW,top,halfW*2,halfH*2].join(' '):'0 0 720 620';
  const left=scale>1?center.x-halfW:0;
  const fits=(x:number,y:number,w:number,h=10)=>x-w>=left && x+w<=left+2*halfW && y-h>=top && y+h<=top+2*halfH;
  const symbol=1/Math.pow(scale,.78);
  return <main className={'coast'+(paused?' frozen':'')}>
    <header><a href="?" title="切换至原有年代">← 1945–1951</a><b>历史切片　/　第一次鸦片战争</b><span>道光年间　·　{stamp}</span></header>
    <section className="sea">
      <select className="coast-zoom" aria-label="沿海地图缩放" value={scale} onChange={e=>zoom(+e.target.value)}>
        <option value="1">沿海全览 · 100%</option><option value="1.4">区域 · 140%</option>
        <option value="2">局部 · 200%</option><option value="2.8">近看 · 280%</option>
      </select>
      <svg viewBox={box} role="group" aria-label="清代东部沿海与长江下游">
        <defs>
          <clipPath id="offshore"><path d={'M0 0H720V620H0Z '+land} clipRule="evenodd"/></clipPath>
          <pattern id="seaGrid" width="45" height="45" patternUnits="userSpaceOnUse"><path d="M45 0H0V45" fill="none" stroke="#88c6d9" opacity=".12"/></pattern>
          <pattern id="hk" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><rect width="4" height="4" fill="#192f40"/><path d="M0 0V4" stroke="#ffc56a" strokeWidth="3"/></pattern>
          <marker id="head" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path fill="#b1392c" d="M0 0L5 2.5L0 5Z"/></marker>
        </defs>
        <rect width="720" height="620" fill="url(#seaGrid)"/>
        <path d={land} fill="#dbd0b5" stroke="#867b67" strokeWidth="1.2" fillRule="evenodd"/>
        {waters.map(r=><path key={r.id} data-water={r.id} d={r.path} fill="none" stroke={r.id==='canal'?'#226b70':'#4988a6'}
          strokeWidth={(r.id==='yangtze'?3.6:2)*symbol} strokeDasharray={r.id==='canal'?'4 2':undefined} strokeLinecap="round"/>)}
        <g className="water" textAnchor="middle">
          {([[540,180,'黄　海'],[532,395,'东　海'],[397,599,'南　海']] as const).map(([x,y,label])=>
            fits(x,y,26) && <text key={label} x={x} y={y}>{label}</text>)}
        </g>
        {scale===1 && <text x="91" y="204" fill="#79674b" fontSize="30" letterSpacing="16">{govt.name}</text>}
        {fits(272,330,18) && <text x="272" y="334" fontSize={13*symbol} textAnchor="middle" fill="#225777">长江</text>}
        {fits(268,496,18) && <text x="268" y="496" fill="#225777" textAnchor="middle" fontSize={11*symbol}>珠江</text>}
        {(scale>1 || scene.site==='镇江') && fits(340,231,36) &&
          <text x="366" y="231" fontSize={11*symbol} fill="#145658" textAnchor="end">京杭大运河</text>}
        {world.references.provinces.map(p=>{
          const {x,y}=projectLonLat(p.lonLat,frame);
          if(!fits(x,y,19))return null;
          return <text key={p.id} x={x} y={y} textAnchor="middle" fontSize={12*symbol} fill="#725c43" letterSpacing="3">{p.name}</text>;
        })}
        {scenes.slice(0,index+1).map((s,i)=>{
          if(!s.route)return null;
          const d=routes[i];
          const offshore=!(['江宁','镇江','虎门'].includes(s.site));
          return i===index?<g key={s.date} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={d} stroke="#ffe9cd" strokeWidth={5*symbol}/>
            <path className="advance" d={d} stroke="#b1392c" strokeWidth={3*symbol} pathLength="1" markerEnd={s.site==='江宁'?undefined:'url(#head)'}/>
            {s.site==='江宁' && <path d="M2.6 0L-2.4 -2.5L-2.4 2.5Z" fill="#942819"
              style={{offsetPath:'path("'+d+'")',offsetDistance:'43%',offsetRotate:'auto'}}/>}
            <path className="ship" d="M9 0L-7 -5L-4 0L-7 5Z" fill="#fff3d0" stroke="#8b231c" strokeWidth="1.5"
              style={{offsetPath:'path("'+d+'")'}}/>
          </g>:<path key={s.date} d={d} clipPath={offshore?'url(#offshore)':undefined} stroke={offshore?'#fbd5ad':'#943e26'} fill="none" strokeDasharray="4 5" strokeWidth={1.8*symbol} opacity=".62"/>;
        })}
        {names.map(id=>{
          const {x,y}=projectLonLat(points[id],frame);
          if(!fits(x,y,4*symbol,4*symbol))return null;
          const [preferred,dy]=offsets[id];
          const width=14*id.length+5;
          const room=(dx:number)=>fits(x+(dx+Math.sign(dx)*width/2)*symbol,y+dy*symbol,width*symbol/2,9*symbol);
          const dx=room(preferred)?preferred:-preferred;
          const port=treatyPorts && ports.includes(id);
          const active=focus===id || (signed && clause===1 && id==='香港岛');
          const hk=occupied && id==='香港岛';
          function inspect(){select(id);if(playing)setPaused(true);play(false)}
          return <g key={id} transform={'translate('+x+' '+y+') scale('+symbol+')'} className="coast-site" role="button" tabIndex={0}
            aria-label={id} onClick={inspect} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inspect()}}}>
            {room(dx) && <line x2={dx} y2={dy} stroke="#574e43" strokeWidth="1.2"/>}
            {active && <circle r={id==='江宁'?7:10} stroke="#ffe298" strokeWidth="3" fill="#cf8627" fillOpacity=".4"/>}
            {port && <circle data-port={id} className="port" style={{animationDelay:ports.indexOf(id)*.52+'s'}} r="9" stroke="#193e42" strokeWidth="2" fill="#7ef3dc"/>}
            <circle r={hk?7:scale===1 && ['上海','镇海','宁波','吴淞口'].includes(id)?2.4:3.8} fill={hk?'url(#hk)':active?'#b1392c':'#293744'} stroke="#fff9df" strokeWidth="1.4"/>
            {scene.defense && scene.site===id && <path key={index} className="defend" d="M-11 -12 Q-23 0 -11 12" stroke="#106269" fill="none" strokeWidth="5"/>}
            {room(dx) && <text x={dx+(dx<0?-3:3)} y={dy+4} textAnchor={dx<0?'end':'start'} fill={active?'#992f1c':'#152b34'}>{id}</text>}
          </g>;
        })}
      </svg>
      <div className="coast-key"><b>➜ 英军进攻方向</b>　<span>◖ 清军抵抗</span>　┄ 此前行动 {occupied?'　▨ 香港岛':''}{treatyPorts?'　● 条约五口':''}</div>
    </section>
    <aside>
      <div className="coast-title">
      <small>第 {index+1} 站　/　{scene.date}{day!==event.date?' · 最近节点':''}</small>
      <h1>{scene.title}</h1>
      </div>
      <div className="coast-scroll" ref={panel}>
      <p>{scene.text}</p>
      {signed && <div className="clauses">{clauses.map(([title,body],i)=><div key={title}>
        <button aria-expanded={clause===i} onClick={()=>{select(null);zoom(1);setClause(i)}}>{title}　{clause===i?'−':'＋'}</button>
        {clause===i && <p>{body}</p>}
      </div>)}</div>}
      {selected && <div className="coast-read"><button onClick={()=>select(null)}>关闭</button><b>{selected}</b>
        <p>{signed && ports.includes(selected)?'条约列名口岸。':selected==='香港岛' && occupied?'英军于 1841 年 1 月 26 日占领香港岛。':selected==='北京'?'清廷所在地。':selected==='江宁'?'今南京。':'沿海与长江沿线参考地点。'}</p>
        {scenes.slice(0,index+1).map((s,i)=>s.site===selected && <button key={i} onClick={()=>jump(i)}>{s.date} · {s.title}</button>)}</div>}
      <h3>本节点依据</h3>
      {event.sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.title} ↗</a>)}
      {index>0 && <h3>此前节点 · 点击回看</h3>}
      {scenes.slice(0,index).map((s,i)=><button className="log-entry" key={s.date} onClick={()=>jump(i)}>{s.date}　{s.title}</button>).reverse()}
      <p className="note">海岸采用现代轮廓参考。城点、河道与航线均为示意，未复原省界、每日船位或实际占领范围。只知月份的节点在月末显示，月末不代表实际发生日。</p>
      </div>
    </aside>
    <footer>
      <button disabled={!index} onClick={()=>jump(index-1)}>上一站</button>
      <button className="primary" onClick={()=>{if(index===last){jump(0);play(true)}else{setPaused(playing);play(!playing)}}}>{index===last?'重播':playing?'暂停':index?'继续':'播放'}</button>
      <button disabled={index===last} onClick={()=>jump(index+1)}>下一站</button>
      <div className="coast-days" title="按日拖动，播放按节点前进。只有月份的记录在月末显示。">
        <input type="range" aria-label="推演日期" aria-valuetext={stamp} min="0" max={duration} value={daysBetween(start,day)}
          onChange={e=>jump(0,false,addDays(start,+e.target.value))}/>
        <div className="years">{events.map(e=><i key={e.id} style={{left:percent(e.date)}}/>)}
          <span>1840</span><span style={{left:percent('1841-01-01')}}>1841</span><span style={{left:percent('1842-01-01')}}>1842</span>
        </div>
      </div>
      <label><input type="checkbox" checked={hold} onChange={e=>setHold(e.target.checked)}/> 重大节点停靠</label>
    </footer>
  </main>;
}
