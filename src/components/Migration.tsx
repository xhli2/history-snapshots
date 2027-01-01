import {useSheetZoom} from './mapGesture';
import {PlaceHistory,initialCity,cityQuery} from './PlaceHistory';
import {EraMenu} from './EraMenu';
import {currentVisit,restoreLayers} from '../engine/eraVisit';
import {useEffect,useRef,useState} from 'react';
import {smoothPath} from '../engine/civic';
import land from '../data/coastLand.geojson?raw';
import rivers from '../data/migrationRivers.json';
import {dates,indexAt,places,roadSites,sources,stops,tracks,type Place,type Track} from '../data/migration';
import {geoJsonGeometryToPath,lineToSvgPath,projectLonLat} from '../engine/geoProjection';
import type {LonLat} from '../types/schema';
import './coast1840.css';
import './migration.css';

const frame={width:900,height:540,lonMin:95.5,lonMax:124,latMin:20,latMax:35,padding:10};
const outline=geoJsonGeometryToPath(JSON.parse(land).features[0].geometry,frame);
const water=rivers.map(line=>smoothPath((line as LonLat[]).map(p=>projectLonLat(p,frame)))).join(' ');
const point=(name:Place)=>projectLonLat(places[name],frame);
const offsets:Record<Place,[number,number]>={
  上海:[22,-19],武汉:[24,-12],长沙:[23,15],重庆:[-21,-20],沅陵:[-20,18],昆明:[28,18],
  腊戍:[20,24],下关:[11,-30],畹町:[-24,16],龙陵:[19,20],惠通桥:[-18,-29]
};
const colors={school:'#136d63',factory:'#a33f24',road:'#594389'};
const keys=Object.keys(tracks) as Track[];
const last=stops.length-1;
const base:Place[]=['上海','武汉','重庆','长沙','昆明'];
const roadStatus={open:'贯通',embargo:'跨境关闭',reopen:'恢复通行',cut:'断桥中断'};

export default function Migration({initial,initialZoom=1}:{initial?:number;initialZoom?:number}){
  const [saved]=useState(()=>currentVisit('1937'));
  const [index,setIndex]=useState(()=>initial??indexAt(new URLSearchParams(window.location.search).get('date')??''));
  const [playing,play]=useState(false);
  const [paused,pause]=useState(false);
  const [scale,zoom]=useState(saved?.zoom??(initialCity(stops[index].date)?2:initialZoom));
  const [city,select]=useState<Place|null>(()=>saved?.focus && Object.prototype.hasOwnProperty.call(places,saved.focus)?saved.focus as Place:initialCity(stops[index].date));
  const [enabled,toggle]=useState(()=>restoreLayers({factory:true,school:true,road:true},saved));
  const panel=useRef<HTMLDivElement>(null);
  const current=stops[index];
  const past=stops.slice(0,index+1);
  const road=past.slice().reverse().find(s=>s.road)?.road;
  const focus=city??current.at;
  const center=point(focus);
  const width=900/scale,height=540/scale;
  const sheetZoom=useSheetZoom(scale,zoom,900,540,Math.max(0,Math.min(900-width,center.x-width/2)),Math.max(0,Math.min(540-height,center.y-height/2)),index+':'+focus);
  const {left,top}=sheetZoom;
  const symbol=scale**-.8;
  const showRoad=road && enabled.road;
  const closed=road==='embargo'||road==='cut';
  const recent=keys.map(k=>past.slice().reverse().find(s=>s.track===k));
  const pins=new Set([...base,...past.filter(s=>enabled[s.track]).map(s=>s.at),...(showRoad?roadSites:[])]);
  function jump(i:number,auto=false){
    setIndex(i);select(null);pause(false);play(auto && i<last);panel.current?.scrollTo(0,0);
  }
  useEffect(()=>{
    document.title='历史切片 · '+current.title+' · '+current.date;
    window.history.replaceState(window.history.state,'','?era=1937&date='+current.date+cityQuery(city,current.date));
  },[current,city]);
  useEffect(()=>{
    if(!playing)return;
    const timer=setTimeout(()=>jump(index+1,true),4800);
    return ()=>clearTimeout(timer);
  },[playing,index]);
  function inspect(name:Place){
    select(name);if(playing){pause(true);play(false)}
    panel.current?.scrollTo(0,0);
  }
  return <main className={'coast migration'+(paused?' frozen':'')}>
    <header><EraMenu era="1937" pause={()=>{if(playing){pause(true);play(false)}}} visit={()=>({query:'?era=1937&date='+current.date+cityQuery(city,current.date),focus:city??undefined,zoom:scale,layers:enabled})}/>
      <b>历史切片　/　战时迁移与国际通道</b><span>{current.date}</span></header>
    <section className="sea">
      <div className="coast-tools">
        <div role="group" aria-label="历史图层">{keys.map(k=><label key={k}>
          <input type="checkbox" checked={enabled[k]} onChange={()=>{toggle({...enabled,[k]:!enabled[k]})}}/>{tracks[k]}
        </label>)}</div>
        <div className="coast-key">{enabled.factory && <b>■ 设备</b>}{enabled.school && <span>● 师生</span>}
          {showRoad && <strong>滇缅公路 · {roadStatus[road]}</strong>}<span>金圈 本站　空心 早期节点　灰点 地理参考</span></div>
      </div>
      <select className="coast-zoom" aria-label="专题地图缩放" value={scale} onChange={e=>sheetZoom.choose(+e.target.value)}>
        {![1,1.4,2,2.8].includes(scale) && <option disabled value={scale}>当前 · {Math.round(scale*100)}%</option>}
        {[1,1.4,2,2.8].map(n=><option key={n} value={n}>{n===1?'全览':'局部'} · {Math.round(n*100)}%</option>)}
      </select>
      <svg ref={sheetZoom.ref} viewBox={[left,top,width,height].join(' ')} role="group" aria-label="长江流域与西南通道">
        <defs><pattern id="mesh" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M0 36V0H36" fill="none" stroke="#83acb9" opacity=".15"/></pattern></defs>
        <rect width="900" height="540" fill="url(#mesh)"/>
        <path d={outline} fill="#dfd3ba" stroke="#86795f" fillRule="evenodd"/>
        <path d={water} fill="none" stroke="#659ab0" strokeWidth={2.6*symbol}/>
        <g className="geo-names" fontSize={17*symbol}>
          {([[378,127,'四川'],[509,141,'湖北'],[505,333,'湖南'],[317,304,'贵州'],[240,439,'云南'],[34,480,'缅甸']] as const)
            .map(([x,y,text])=>x>=left && x+48*symbol<left+width && y>top+20*symbol && y<top+height-6*symbol &&
              <text key={text} x={x} y={y}>{text}</text>)}
        </g>
        {showRoad && <g key={road} data-road={road} fill="none" strokeLinejoin="round">
          {roadSites.slice(1).map((to,i)=>{
            const blocked=(road==='embargo' && i===0)||(road==='cut' && i===2);
            const d=lineToSvgPath([places[roadSites[i]],places[to]],frame);
            return <path key={to} d={d} stroke={blocked?'#ae3827':colors.road} strokeWidth={4*symbol}
              opacity={closed && !blocked ? .48 : 1} strokeDasharray={blocked?'3 3':undefined}/>;
          })}
          {!closed && <path d={lineToSvgPath(roadSites.map(p=>places[p]),frame)} className={current.track==="road"?"route-dash":undefined} strokeDasharray="6 5" strokeWidth={2*symbol} stroke="#fff2aa"/>}
        </g>}
        {Array.from(pins).map(name=>{
          if(name==='龙陵' && scale<2)return null;
          const {x,y}=point(name);
          const entries=past.filter(s=>s.at===name && enabled[s.track]);
          const kinds=keys.filter(k=>entries.some(s=>s.track===k)||(k==='road'&&showRoad&&roadSites.includes(name)));
          const active=name===current.at && enabled[current.track];
          const [dx,dy]=offsets[name];
          const extent=(name.length*15+5)*symbol;
          if(x<left||x>left+width||y<top||y>top+height)return null;
          const side=x+dx*symbol+(dx<0?-extent:extent);
          const tx=side<left||side>left+width?-dx:dx;
          const ty=y+dy*symbol<top+10*symbol||y+dy*symbol>top+height-10*symbol?-dy:dy;
          const cut=showRoad && ((road==='cut'&&name==='惠通桥')||(road==='embargo'&&name==='畹町'));
          return <g key={name} className="coast-site" transform={`translate(${x} ${y}) scale(${symbol})`}
            role="button" tabIndex={0} aria-label={name} onClick={()=>inspect(name)}
            onKeyDown={e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();inspect(name)}}}>
            <line x2={tx} y2={ty} stroke="#635e50"/>
            {active && <circle key={index} className="migration-pulse" r="12" fill="#ffc357" stroke="#fff5c5" strokeWidth="2"/>}
            {!kinds.length && <circle r="4" fill="#646b6d" stroke="white"/>}
            {kinds.map((k,i)=><g key={k} data-track={k} opacity={active && k!==current.track?0.72:1} transform={`translate(${i*13-(kinds.length-1)*6.5} 0)`} fill={k==='road'||recent.some(s=>s?.track===k && s.at===name)?colors[k]:'#fff6e3'} stroke={k==='road'?'#fff6e3':colors[k]} strokeWidth="1.6">
              {k==='factory'?<rect x="-7" y="-7" width="14" height="14" rx="2"/>:<circle r={k==='school'?7:4.8}/>}
            </g>)}
            {cut && <path d="M-7 -7L7 7M-7 7L7 -7" stroke="#ac2317" strokeWidth="4"/>}
            <text x={tx+Math.sign(tx)*3} y={ty+5} textAnchor={tx<0?'end':'start'} fontSize="15" fill={active?'#9f391c':'#223947'}>{name}</text>
          </g>;
        })}
      </svg>
      <div className="coast-credit">自然地理参考 · Natural Earth　未绘国界及控制区</div>
    </section>
    <aside>
      <div className="coast-title"><small>第 {index+1} 站 / {stops.length}　·　{tracks[current.track]}</small><h1>{current.title}</h1></div>
      <div className="coast-scroll" ref={panel}>
        {city && <div className="coast-read"><button onClick={()=>select(null)}>关闭</button><b>{city} · 已发生</b><PlaceHistory key={city+index} place={city} day={dates[index]}/>
          {keys.map(k=>{
            const rows=past.filter(s=>(s.at===city || (k==='road' && roadSites.includes(city))) && s.track===k);
            if(!rows.length)return null;
            return <div key={k}><h3>{tracks[k]}</h3>{rows.map(s=><button key={s.date} className="log-entry" onClick={()=>jump(stops.indexOf(s))}>{s.date}　{s.title}</button>)}</div>;
          })}
          {!past.some(s=>s.at===city || (s.road && roadSites.includes(city)))&&<p>本专题暂无该城独立节点。</p>}
        </div>}
        <p>{current.text}</p>
        <a href={sources[current.source][1]} target="_blank" rel="noreferrer">{sources[current.source][0]} ↗</a>
        {current.road && <a href={sources.road[1]} target="_blank" rel="noreferrer">{sources.road[0]} ↗</a>}
        <h3>三条线索 · 最近记录</h3>
        {keys.map(k=>{
          const row=recent.find(s=>s?.track===k);
          return row && <button key={k} className="log-entry" aria-pressed={current===row} onClick={()=>jump(stops.indexOf(row))}>
            <small>{tracks[k]} · {row.date}</small><br/>{row.title}</button>;
        })}
        <p className="note">图上只标有记录的迁移节点。公路线按沿途地名连示，虚线或红叉表示受阻，不能据此推算每日通行量。年、月级资料按期末解锁。点城市可回看记录。</p>
        {index>0 && <h3>此前节点</h3>}
        {past.slice(0,-1).reverse().map(s=><button className="log-entry" key={s.date} onClick={()=>jump(stops.indexOf(s))}>{s.date}　{s.title}</button>)}
      </div>
    </aside>
    <footer>
      <button disabled={!index} onClick={()=>jump(index-1)}>上一站</button>
      <button className="primary" onClick={()=>{if(index===last)jump(0,true);else{pause(playing);play(!playing)}}}>{index===last?'重播':playing?'暂停':paused?'继续':'播放'}</button>
      <button disabled={index===last} onClick={()=>jump(index+1)}>下一站</button>
      <div className="coast-days"><input type="range" min={0} max={last} value={index} aria-label="迁移节点" aria-valuetext={current.date} onChange={e=>jump(+e.target.value)}/>
        <div className="years">{stops.map((s,i)=><i key={s.date} title={i<=index?s.date+' · '+s.title:'后续节点'} style={{left:100*i/last+'%'}}/>)}{stops.map((s,i)=>i===0||s.date.slice(0,4)!==stops[i-1].date.slice(0,4)?<span key={i} style={{left:100*i/last+'%'}}>{s.date.slice(0,4)}</span>:null)}</div>
      </div><small>按站排列 · 1937–42</small>
    </footer>
  </main>;
}
