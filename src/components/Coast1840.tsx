import {useSheetZoom} from './mapGesture';
import {Spotlight,useSpotlight} from './Spotlight';
import {PlaceHistory,initialCity,cityQuery} from './PlaceHistory';
import {EraMenu} from './EraMenu';
import {currentVisit,restoreLayers} from '../engine/eraVisit';
import {CoastNetwork,linkLabel} from './CoastNetwork';
import {NortheastReview} from './NortheastReview';
import {useEffect,useState,useRef} from 'react';
import {readingAt,riverContext,river,silkYears,stationLabels,coast,events,chapters,milestones,points,portStatus,ports,scenes,type Site} from '../data/coast1840';
import {geoJsonGeometryToPath,projectLonLat} from '../engine/geoProjection';
import type {LonLat} from '../types/schema';
import {institutionsAt,civicAt,firstStop,smoothPath} from '../engine/civic';
import {CivicMark,CivicDetails,CivicSite,CivicGeometry} from './Civic';
import {addDays,daysBetween} from '../engine/timelineEngine';
import './coast1840.css';

const frame={width:720,height:620,lonMin:103,lonMax:134,latMin:20,latMax:42,padding:12};
const land=coast.sheets[0].land.features.map(f=>geoJsonGeometryToPath(f.geometry,frame)).join(' ');
const curve=(coords:LonLat[])=>smoothPath(coords.map(p=>projectLonLat(p,frame)));
const waters=coast.dataset.terrain.rivers.map(r=>({...r,path:curve(r.coords)}));
function direction(date:string,axis:Site[]){
  if(date==='1862-04-05')return curve([...river.slice(2,-1),points.上海]);
  if(date==='1862-05')return curve(river.slice(2,7));
  return curve(axis.map(id=>points[id]));
}
const routes=scenes.map(s=>s.route && curve(s.route));
// Draw the close neighbours last so the five port highlights never hide them.
const names=(Object.keys(points) as Site[]).sort((a,b)=>Number(ports.includes(b))-Number(ports.includes(a)));
const northernSites:Site[]=['铜瓦厢','济阳','永城','雉河集','曹州','许州','茌平','扬州'];
// Reference corridors, not dated channel surveys or an inundation polygon.
const southChannel=curve([points.铜瓦厢,[115.6,34.55],[116.4,34.44],[117.18,34.27],[117.94,34.01],[118.32,33.95],[119.03,33.6],[119.65,33.81],[120.29,34.01]]);
const northChannel=curve([points.铜瓦厢,[115.2,35.25],[115.64,35.54],[116.03,36.12],[116.48,36.43],[116.98,36.72],points.济阳,[117.75,37.22],[118.26,37.5],[118.65,37.86],[118.91,38.1]]);
const canalNorth=curve([[119.02,33.59],[118.17,34.16],[117.67,34.45],[117.14,34.84],[116.59,35.42],[116.03,36.12],[115.98,36.45],[116.35,37.45],[116.82,38.31],points.天津]);
const offsets:Record<Site,[number,number]>={
  铜瓦厢:[-22,-13],济阳:[-25,-22],扬州:[28,-17],永城:[30,-24],雉河集:[-26,10],曹州:[-26,-12],许州:[-20,19],茌平:[-23,-22],
  西樵:[-45,27],苏州:[-8,34],长沙:[-19,12],金田:[-22,15],永安:[-17,-12],武昌:[-20,-12],九江:[1,27],安庆:[5,-23],
  汉阳:[-27,14],大冶铁矿:[18,27],马关:[-30,-19],天津:[21,-17],北京:[-14,-8],大沽口:[16,10],定海:[42,9],镇海:[-34,-9],宁波:[-29,13],广州:[-29,-10],虎门:[-34,11],
  香港岛:[37,19],珠江口:[-23,32],厦门:[20,13],福州:[-21,-7],吴淞口:[35,-18],上海:[42,1],镇江:[-11,-26],江宁:[-24,-7]
};
const layerNames={yellow:'黄河',funding:'筹饷',economy:'产业金融',network:'交通通信',war:'战事',rights:'条约权益',institutions:'机构建设',transport:'运河',provinces:'历史省名'};
type Layer=keyof typeof layerNames;
const defaults={yellow:true,funding:true,economy:true,network:true,war:true,rights:true,institutions:true,transport:true,provinces:true};
function OreSupply({symbol,animate}:{symbol:number;animate:boolean}){
  const a=projectLonLat(points.大冶铁矿,frame), b=projectLonLat(points.汉阳,frame);
  const d='M'+a.x+' '+a.y+'q'+(16*symbol)+' '+(-39*symbol)+' '+(b.x-a.x)+' '+(b.y-a.y);
  return <g data-supply="ore" fill="none" pointerEvents="none">
    <path d={d} stroke="#fff1b5" strokeWidth={5*symbol}/>
    <path d={d} stroke="#903b21" strokeWidth={2.4*symbol} pathLength="1" className={animate?'network-draw':undefined}/>
  </g>;
}
const last=scenes.length-1;
const stops=events.map((e,i)=>{
  const plan=scenes[i].civic;
  return {date:e.date,stop:scenes[i].stop??(plan && civicAt(plan,e.date)?.stop)};
});
export function startIndex(query:string){
  const date=new URLSearchParams(query).get('date')??'';
  const exact=scenes.findIndex(s=>s.date===date);
  if(exact>=0)return exact;
  if(!coast.covers(date))return 0;
  return Math.max(0,events.filter(e=>e.date<=date).length-1);
}
const occupationDate=events.find(event=>event.id==='coast-1841-01-26')!.date;


export default function Coast1840({initial,initialScale=1,initialLayers}:{initial?:number;initialScale?:number;initialLayers?:Partial<typeof defaults>}){
  const [saved]=useState(()=>currentVisit('1840'));
  const [day,setDay]=useState(()=>{
    if(initial!=null)return events[initial].date;
    const query=window.location.search;
    const date=new URLSearchParams(query).get('date')??'';
    return coast.covers(date) && chapters.some(row=>row.start<=date && date<=row.end)?date:events[startIndex(query)].date;
  });
  const spot=useSpotlight(day);
  const index=events.filter(e=>e.date<=day).length-1;
  const panel=useRef<HTMLDivElement>(null);
  const [layers,setLayers]=useState(()=>({...restoreLayers(defaults,saved),...initialLayers}));
  const showInstitutions=layers.institutions;
  const [scale,zoom]=useState(saved?.zoom??(initialCity(scenes[index].date)?2:initialScale));
  const dialog=useRef<HTMLDialogElement>(null);
  const [view,setView]=useState<'north'>();
  const [resume,setResume]=useState(false);
  function openPanel(next:'north'){
    if(playing){play(false);setPaused(true);setResume(true)}
    setView(next);
    dialog.current?.showModal();
  }
  const [playing,play]=useState(false);
  const [hold,setHold]=useState(true);
  const [manualClause,setManualClause]=useState(false);
  const [clause,setClause]=useState(0);
  const [paused,setPaused]=useState(false);
  const scene=scenes[index],event=events[index];
  const {references}=coast.dataset;
  const stamp=day===event.date ? scene.date : day;
  const civic=scene.civic && civicAt(scene.civic,day);
  const field=layers.rights?civic?.fields[clause]:undefined;
  const building=!!scene.change;
  const institutions=building?institutionsAt(milestones,day):[];
  const {start,end,first,years}=chapters.find(row=>row.start<=day && day<=row.end)!;
  const economy=layers.economy && scene.economy;
  const duration=daysBetween(start,end);
  const transport=scene.link && layers.network?scene.link:undefined;
  const percent=(date:string)=>100*daysBetween(start,date)/duration+'%';
  const mill=scene.change?.id==='silk-mill';
  const {note,links}=readingAt(index);
  const [origin,remember]=useState<{index:number;day:string;scale:number;selected:Site|null;clause:number}>();
  const chapter=mill?'民间实业':scene.front??(scene.economy?'产业与金融':scene.link?'交通与通信':building?'海关与船政':scene.supplement?'通商与地方社会':scene.trade?'五口通商':'第一次鸦片战争');
  const ledger=scene.trade?portStatus(day):[];
  const occupied=day>=occupationDate;
  const context=riverContext(index);
  const diplomatic=(!!scene.treatyStep && scene.site!=='大沽口') || scene.date==='1860-10';
  const flood=scene.front==='黄河改道';
  const finance=scene.front==='战争财政';
  const northern=scene.front==='捻军'||flood;
  const shifted=day>='1855-08-01';
  const [formerOnly,compareRiver]=useState(false);
  const former=formerOnly && flood;
  const warPeriod=!finance && !flood && !diplomatic && !scene.economy && !scene.link && !building && !scene.trade;
  const treatyPeriod=diplomatic || !building && (!!scene.trade || !!scene.civic);
  const showWar=warPeriod && layers.war;
  const showHK=!scene.front && occupied && (treatyPeriod?layers.rights:showWar);
  const activeLayers:Layer[]=['transport','provinces'];
  if(northern)activeLayers.unshift('yellow');
  if(finance||scene.date==='1853')activeLayers.unshift('funding');
  if(scene.economy)activeLayers.unshift('economy');
  if(scene.link)activeLayers.unshift('network');
  if(building)activeLayers.unshift('institutions');
  if(treatyPeriod)activeLayers.unshift('rights');
  if(warPeriod)activeLayers.unshift('war');
  const treatyPorts=field?.effect==='ports';
  const [selected,select]=useState<Site|null>(()=>saved?.focus && Object.prototype.hasOwnProperty.call(points,saved.focus)?saved.focus as Site:initialCity(stamp)==='上海'?'上海':null);
  const groupedAt=(site:Site,count:number)=>count>2 || (count>1 && scale<2 && selected!==site);
  const hasGroup=institutions.some(m=>groupedAt(m.site,institutions.filter(r=>r.site===m.site).length));
  const selectedPort=ledger.find(p=>p.site===selected);
  const detail=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(selected)detail.current?.scrollIntoView({block:'nearest'});
  },[selected]);
  function inspect(id:Site){
    select(id);
    if(playing){setPaused(true);setResume(true)}
    play(false);
  }
  const focus=selected??scene.site;
  function follow(i:number){
    if(!origin)remember({index,day,scale,selected,clause});
    jump(i,false,events[i].date,true);
  }
  function jump(i:number,automatic=false,date=events[i].date,following=false){
    compareRiver(false);
    if(!following)remember(undefined);
    select(null);setManualClause(false);setClause(0);setPaused(false);sheetZoom.choose(1);panel.current?.scrollTo(0,0);
    setDay(date);
    const atBoundary=chapters.some(row=>row.first===i+1);
    const stop=automatic && !atBoundary && i<last && !!firstStop(stops,day,date,hold);
    spot.show(stop && spot.automatic && scenes[i].civic?.kind==='treaty'?date:'');
    setResume(stop);
    play(automatic && i<last && !stop && !atBoundary);
  }
  useEffect(()=>{
    document.title='历史切片 · '+chapter+' · '+stamp;
    const sync=()=>window.history.replaceState(window.history.state,'','?era=1840&date='+stamp+cityQuery(selected,stamp));
    if(day===event.date){sync();return}
    const timer=window.setTimeout(sync,160);
    return ()=>window.clearTimeout(timer);
  },[stamp,day,event.date,chapter,selected]);
  useEffect(()=>{
    if(!playing)return;
    const timer=window.setTimeout(()=>jump(index+1,true),4800);
    return ()=>window.clearTimeout(timer);
  },[playing,hold,index,spot.automatic]);
  const chapterEnd=chapters.some(row=>row.first===index+1);
  const govt=references.history.governmentsAt(day)[0];
  const dual=day>='1853-03-31' && day<'1864-07-19';
  const conflict=!!context;
  const linked=scene.date==='1853' && !layers.funding?[]:scene.related??[];
  const showLinked=flood?layers.yellow:finance||scene.date==='1853'?layers.funding:diplomatic?layers.rights:showWar;
  const siteName=(id:Site)=>dual && id==='江宁'?'天京':id;
  const frontPoints:Site[]=['苏州','长沙','金田','永安','武昌','九江','安庆'];
  const splitPoint=projectLonLat(points.许州,frame);
  const north=projectLonLat(points.江宁,frame);
  const center=projectLonLat(points[focus],frame);
  const halfW=360/scale,halfH=310/scale;
  const sheetZoom=useSheetZoom(scale,zoom,720,620,scale>1?center.x-halfW:0,Math.min(620-2*halfH,Math.max(0,center.y-halfH)),index+':'+focus);
  const {left,top}=sheetZoom;
  const box=[left,top,halfW*2,halfH*2].join(' ');
  const fits=(x:number,y:number,w:number,h=10)=>x-w>=left && x+w<=left+2*halfW && y-h>=top && y+h<=top+2*halfH;
  const symbol=1/Math.pow(scale,.78);
  return <main className={'coast'+(paused?' frozen':'')}>
    <header><EraMenu spotlight={spot} era="1840" pause={()=>{if(playing){play(false);setPaused(true);setResume(true)}}} visit={()=>({query:'?era=1840&date='+stamp+cityQuery(selected,stamp),focus:selected??undefined,zoom:scale,layers})}/><b>历史切片　/　{chapter}</b><select className="chapter-select" aria-label="清代专题" value={first} onChange={e=>jump(+e.target.value)}>
        {chapters.map(row=><option key={row.first} value={row.first}>{row.label}</option>)}
      </select><button className="chapter-switch" onClick={()=>openPanel('north')}>东北回顾</button><span>公历　·　{stamp}</span></header>
    <dialog className="coast-dialog" ref={dialog} aria-label="东北东段对照" onClose={()=>setView(undefined)}>
      <button className="close-panel" onClick={()=>dialog.current?.close()}>关闭 ×</button>
      {view==='north' && <NortheastReview day={day}/>}
    </dialog>
    <section className="sea">
      {!playing && civic?.kind==='treaty' && day===event.date && <Spotlight state={spot} day={day} clause={clause}
        choose={i=>{setManualClause(true);select(null);sheetZoom.choose(1);setClause(i);setLayers(old=>({...old,rights:true}))}}
        resume={()=>{setPaused(false);play(true)}}/>}
      <select className="coast-zoom" aria-label="沿海地图缩放" value={scale} onChange={e=>sheetZoom.choose(+e.target.value)}>
        {![1,1.4,2,2.8].includes(scale) && <option disabled value={scale}>当前 · {Math.round(scale*100)}%</option>}
        <option value="1">沿海全览 · 100%</option><option value="1.4">区域 · 140%</option>
        <option value="2">局部 · 200%</option><option value="2.8">近看 · 280%</option>
      </select>
      <svg ref={sheetZoom.ref} viewBox={box} role="group" aria-label="清代东部沿海与长江下游">
        <defs>
          <clipPath id="offshore"><path d={'M0 0H720V620H0Z '+land} clipRule="evenodd"/></clipPath>
          <pattern id="seaGrid" width="45" height="45" patternUnits="userSpaceOnUse"><path d="M45 0H0V45" fill="none" stroke="#88c6d9" opacity=".12"/></pattern>
          <pattern id="hk" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><rect width="4" height="4" fill="#192f40"/><path d="M0 0V4" stroke="#ffc56a" strokeWidth="3"/></pattern>
          <marker id="head" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path fill="#b1392c" d="M0 0L5 2.5L0 5Z"/></marker>
        </defs>
        <rect width="720" height="620" fill="url(#seaGrid)"/>
        <path d={land} fill="#dbd0b5" stroke="#867b67" strokeWidth="1.2" fillRule="evenodd"/>
        {waters.filter(r=>layers.transport || r.id!=='canal').map(r=><path key={r.id} data-water={r.id} d={r.path} fill="none" stroke={r.id==='canal'?'#226b70':'#4988a6'}
          strokeWidth={(r.id==='yangtze'?3.6:2)*symbol} strokeDasharray={r.id==='canal'?'4 2':undefined} strokeLinecap="round"/>)}
        {northern && layers.transport && <path d={canalNorth} fill="none" stroke="#226b70" strokeWidth={2*symbol} strokeDasharray="4 3"/>}
        {northern && layers.yellow && <g fill="none" strokeLinecap="round" pointerEvents="none">
          {(!shifted || flood || former) && <path data-yellow="south" d={southChannel} stroke={shifted&&!former?'#806449':'#186396'}
            strokeWidth={3*symbol} strokeDasharray={shifted&&!former?'5 4':undefined}/>}
          {shifted && !former && <path data-yellow="north" d={northChannel} stroke="#186396" strokeWidth={3.2*symbol}
            pathLength="1" className={flood && day===event.date?'network-draw':undefined}/>}
        </g>}
        <g className="water" textAnchor="middle">
          {northern && fits(402,119,16) && <text x="402" y="119" fontSize={12*symbol}>渤海</text>}
          {([[439,226,'黄　海'],[532,395,'东　海'],[397,599,'南　海']] as const).map(([x,y,label])=>
            fits(x,y,26) && <text key={label} x={x} y={y}>{label}</text>)}
        </g>
        {scale===1 && <text x="572" y="151" fill="#685e4a" fontSize="12" textAnchor="middle" transform="rotate(68 572 151)">朝鲜半岛</text>}
        {scale===1 && !conflict && <text x="91" y="204" fill="#79674b" fontSize="30" letterSpacing="16">{govt.name}</text>}
        {!conflict && fits(343,331,18) && <text x="343" y="331" paintOrder="stroke" stroke="#efe2c8" strokeWidth={3*symbol} fontSize={13*symbol} textAnchor="middle" fill="#225777">长江</text>}
        {fits(268,496,18) && <text x="268" y="496" fill="#225777" textAnchor="middle" fontSize={11*symbol}>珠江</text>}
        {!northern && layers.transport && (scale>1 || scene.site==='镇江') && fits(340,231,36) &&
          <text x="366" y="231" fontSize={11*symbol} fill="#145658" textAnchor="end">京杭大运河</text>}
        {layers.provinces && references.provinces.map(p=>{
          const {x,y}=projectLonLat(p.lonLat,frame);
          if(northern && (p.name==='山东'||p.name==='江苏'))return null;
          if(conflict && (p.name==='直隶'||p.name==='广东'))return null;
          if(!fits(x,y,19))return null;
          return <text key={p.id} x={x} y={y} textAnchor="middle" fontSize={12*symbol} fill="#725c43" letterSpacing="3">{p.name}</text>;
        })}
        {conflict && <path d={curve([points.武昌,[114.88,30.43],[115.39,30.19],[115.68,29.85],[115.99,29.72]])} fill="none" stroke="#4988a6" strokeWidth={3.6*symbol}/>}
        {showWar && scene.front && <g key={scene.date} data-front={scene.front} fill="none" stroke="#943e26" strokeWidth={2.6*symbol}>
          {context?.prior.map(row=>row.axes?.map((axis,i)=><path key={row.date+i} data-earlier={row.front}
            d={direction(scenes[row.index].date,axis)} stroke="#683121" strokeWidth={2.4*symbol}
            strokeDasharray={4*symbol+' '+3*symbol} opacity=".8" markerEnd="url(#head)"/>))}
          {scene.axes?.map((axis,i)=><path key={i} d={direction(scene.date,axis)} pathLength="1" className="network-draw" markerEnd="url(#head)"/>)}
          {scene.date==='1866' && <g transform={'translate('+splitPoint.x+' '+splitPoint.y+')'} data-split-nian="true">
            <path d="M-5 0 Q-45 -4 -82 -6" markerEnd="url(#head)" pathLength="1" className="network-draw"/>
            <path d="M5 0 Q36 5 65 18" markerEnd="url(#head)" pathLength="1" className="network-draw"/>
            <g stroke="#f6e9cf" strokeWidth="3" paintOrder="stroke" fill="#85331c" textAnchor="middle" fontSize={13*symbol}>
              <text x="-67" y="-17">西捻</text><text x="47" y="-5">东捻</text>
            </g>
          </g>}
          {scene.date==='1853' && <g transform={'translate('+north.x+' '+north.y+')'}>
            <path d="M-3 -6 Q-18 -41 -43 -72" markerEnd="url(#head)" pathLength="1" className="network-draw"/>
            <text x="-54" y="-84" stroke="#f6e9cf" strokeWidth="3" paintOrder="stroke" fill="#85331c" fontSize={13*symbol}>北伐</text>
            <text x="-36" y="54" stroke="#f6e9cf" strokeWidth="3" paintOrder="stroke" fill="#85331c" fontSize={13*symbol}>西征</text>
          </g>}
        </g>}
        {showWar && scene.front && ['长沙','安庆','大沽口','广州'].includes(scene.site) && !scene.axes && scene.date!=='1853' && <circle key={scene.date} cx={projectLonLat(points[scene.site],frame).x} cy={projectLonLat(points[scene.site],frame).y} r={15*symbol} fill="none" stroke="#963f30" strokeWidth={2*symbol} strokeDasharray="4 3"/>}
        {showWar && !scene.front && scenes.slice(0,index+1).map((s,i)=>{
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
        {civic && field?.geometry && <CivicGeometry kind={civic.kind} field={field} project={p=>projectLonLat(p,frame)} animate/>}
        {transport && (transport.kind!=='rail' || fits(projectLonLat(points.上海,frame).x+119*symbol,projectLonLat(points.上海,frame).y+53*symbol,120*symbol,54*symbol)) && <CoastNetwork key={scene.date} link={transport} symbol={symbol}
          animate={day===event.date} project={p=>projectLonLat(p,frame)}/>}
        {economy && economy!=='prepare' && <OreSupply symbol={symbol} animate={economy==='smelt' && day===event.date}/>}
        {names.map(id=>{
          if(northern && ['大沽口','金田','永安','广州','苏州'].includes(id))return null;
          if(id==='西樵' && !mill)return null;
          if(id==='苏州' && day<'1860-06-30')return null;
          if(frontPoints.includes(id) && !scene.front)return null;
          if(northernSites.includes(id) && scene.site!==id && !linked.includes(id))return null;
          if(scene.front && scene.site!==id && !linked.includes(id) && ![...frontPoints,'北京','江宁','大沽口','天津','广州','上海'].includes(id))return null;
          if(!scene.economy && ['汉阳','大冶铁矿','马关'].includes(id))return null;
          if(scene.economy && !['上海','广州','香港岛','福州','北京','江宁','汉阳','大冶铁矿','马关'].includes(id))return null;
          if(id==='马关' && (!economy || !['obligation','bank'].includes(economy)))return null;
          if(!economy && (id==='汉阳'||id==='大冶铁矿'))return null;
          if(!scene.front && id==='天津' && scene.link?.kind!=='wire')return null;
          if(scene.link && !['上海','福州','广州','香港岛','北京','天津','镇江','厦门','大沽口'].includes(id))return null;
          const {x,y}=projectLonLat(points[id],frame);
          if(!fits(x,y,4*symbol,4*symbol))return null;
          if(building && id!=='西樵' && !(dual && id==='江宁') && !['上海','吴淞口','福州','宁波','厦门','广州','北京'].includes(id))return null;
          const marks=institutions.filter(row=>row.site===id);
          const grouped=groupedAt(id,marks.length);
          const visibleMarks=grouped?[marks.find(m=>m.date===event.date)??marks[0]]:marks;
          const markRoom=visibleMarks.length*18+6;
          const [preferred,dy]=mill && id==='广州'?[37,8]:conflict && id==='镇江'?[27,-19]:conflict && id==='江宁'?[-14,-21]:conflict && id==='天津'?[-18,14]:scene.link && id==='厦门'?[-23,11]:
            scene.link && id==='镇江'?[-32,1]:building && id==='福州'?[-Math.max(34,markRoom+8),-7]:offsets[id];
          const width=14*id.length+5;
          const room=(dx:number)=>fits(x+(dx+Math.sign(dx)*width/2)*symbol,y+dy*symbol,width*symbol/2,9*symbol);
          const dx=room(preferred)?preferred:-preferred;
          const badge=field && (!field.effect || field.effect==='badge') && field.sites?.includes(id);
          const highlight=focus===id && (selected!==null || (flood?layers.yellow:finance?layers.funding:scene.economy?layers.economy:scene.link?layers.network:building?showInstitutions:treatyPeriod?layers.rights:showWar));
          const active=highlight || (field?.effect==='focus' && field.sites?.includes(id));
          const port=layers.rights?ledger.find(p=>p.site===id):undefined;
          const hk=showHK && id==='香港岛';
          // Keep the city at its coordinates. Use its leader for symbols near the estuary.
          const inset=(port || (showInstitutions && marks.length>0)) && room(dx) && (id==='上海'||id==='宁波');
          const offset=inset?Math.sign(dx)*16:0;
          return <g key={id} transform={'translate('+x+' '+y+') scale('+symbol+')'} className="coast-site" role="button" tabIndex={0}
            aria-label={siteName(id)} onClick={()=>inspect(id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inspect(id)}}}>
            {showLinked && linked.includes(id) && <circle data-reference={id} r={id==='镇江'||id==='雉河集'?6:11} fill="none" stroke="#0b6968" strokeWidth="2.5" strokeDasharray="4 3"/>}
            {dual && (id==='北京'||id==='江宁') && <circle data-seat={siteName(id)} r="9" fill="none" stroke={id==='北京'?'#425987':'#9a3a21'} strokeWidth="2.5"/>}
            {room(dx) && <line x2={dx} y2={dy} stroke="#574e43" strokeWidth="1.2"/>}
            <g transform={'translate('+offset+' '+(inset?dy*16/Math.abs(dx):0)+')'}>
            {scene.trade==='silk' && layers.rights && (id==='广州'||id==='上海') && <circle r="12" fill="none" stroke={id==='上海'?'#176582':'#9e5024'} strokeWidth="2.4" strokeDasharray="4 2"/>}
            {highlight && !marks.length && <circle r={port?.status==='disputed'?13:id==='江宁'?7:id==='永城'?5:10} stroke="#ffe298" strokeWidth="3" fill="#cf8627" fillOpacity=".4"/>}
            {room(dx) && showInstitutions && visibleMarks.map(({change,date},i)=><g key={date} data-phase={change.phase}
              transform={'translate('+Math.sign(dx)*(16+18*i-offset)+' 0)'}>
              <title>{grouped?marks.map(m=>m.change.name).join('、'):change.name+' · '+change.phase}</title>
              {date===event.date && <circle className={date===day?'institution-ring':undefined} r="9" fill="none" pathLength="1" stroke="#ffe080" strokeWidth="2.4"/>}
              <g className={date===day?'institution-arrival':undefined}>
                <CivicMark kind="institution" facility={change.facility} animate={date===day} delay={0}/>
              </g>
              {grouped && <g data-institution-count={marks.length} transform="translate(7 -8)">
                <circle r="7" fill="#ffd37e" stroke="#192c38"/>
                <text textAnchor="middle" y="3.6" fontSize="11" style={{stroke:'none',fill:'#132431'}}>{marks.length}</text>
              </g>}
              {['筹设','施工'].includes(change.phase) && <rect x="-7" y="-7" width="14" height="14" fill="none" stroke="#ffcf70" strokeDasharray="3 2"/>}
            </g>)}
            {economy && id==='汉阳' && <CivicMark kind="institution" facility="factory" animate={highlight && day===event.date}/>}
            {economy && id==='大冶铁矿' && <path d="M0 -6L6 0L0 6L-6 0Z" fill="#7c3821" stroke="#fff1b5"/>}
            {economy==='bank' && id==='上海' && <CivicMark kind="finance" animate={day===event.date}/>}
            {port && <circle key={port.status} r="7" data-opening={port.status==='open'?id:undefined}
              data-disputed={port.status==='disputed'?id:undefined}
              className={port.status==='open' && scene.trade==='open' && scene.site===id?'civic-port':undefined}
              stroke={port.status==='disputed'?'#ffbf54':port.status==='listed'?'#fff9df':'#153442'} strokeWidth="2"
              strokeDasharray={port.status==='disputed'?'5 3':undefined}
              fill={port.status==='open'?'#50ebcf':'#253a4a'}/>}
            {field && civic && <CivicSite kind={civic.kind} field={field} site={id} animate={!manualClause}/>}
            </g>
            {!(economy && (id==='汉阳'||id==='大冶铁矿'||(economy==='bank' && id==='上海'))) && (inset || (!badge && !port)) && <circle r={hk?7:scale===1 && ['上海','镇海','宁波','吴淞口'].includes(id)?2.4:3.8} fill={hk?'url(#hk)':active?'#b1392c':'#293744'} stroke="#fff9df" strokeWidth="1.4"/>}
            {showWar && scene.defense && scene.site===id && <path key={index} className="defend" d="M-11 -12 Q-23 0 -11 12" stroke="#106269" fill="none" strokeWidth="5"/>}
            {room(dx) && <text x={dx+(dx<0?-3:3)} y={dy+4} textAnchor={dx<0?'end':'start'} fill={active?'#992f1c':'#152b34'}>{siteName(id)}</text>}
          </g>;
        })}
      </svg>
      <a className="coast-credit" href="https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/" target="_blank" rel="noreferrer">陆地同色 · 未绘国界　Natural Earth ↗</a>
      <div className="coast-tools">
        <div role="group" aria-label="地图图层">
          {activeLayers.map(key=><label key={key}><input type="checkbox" checked={layers[key]} data-layer={key}
            onChange={()=>setLayers(prev=>({...prev,[key]:!prev[key]}))}/>{layerNames[key]}</label>)}
          {activeLayers.some(key=>!layers[key]) && <button onClick={()=>setLayers(defaults)}>恢复全部</button>}
        </div>
        <div className="coast-key" aria-label="当前图例">
          {northern && layers.yellow && <span>{!shifted||former?'黄河 · 夺淮入黄海':flood?'黄河 · 蓝线北徙方向，褐虚线故道':'黄河 · 北徙后大势'}</span>}
          {showWar && scene.date==='1866' && <span>箭头 · 分兵方向</span>}
          {showLinked && linked.length>0 && <span>青色虚圈 · 对照地点</span>}
          {dual && <span>◎ 清朝 · 北京　◎ 太平天国 · 天京</span>}
          {showWar && scene.front && !scene.axes && ['长沙','安庆','大沽口','广州'].includes(scene.site) && <span>虚圈 · 战事地点</span>}
          {showWar && context && context.prior.length>0 && <span>虚箭头 · 此前{context.prior.map(row=>row.front).join('、')}行动</span>}
          {showWar && scene.front && scene.axes && <b>➜ 行动方向示意</b>}
          {showWar && !scene.front && <><b>➜ 英军进攻方向</b>{scene.defense && <span>◖ 清军抵抗</span>}{index>0 && <span>┄ 此前行动</span>}</>}
          {showHK && <span>▨ 香港岛{treatyPeriod?'割让':'占领'}</span>}
          {treatyPorts && <span>● 条约五口</span>}
          {scene.trade && layers.rights && <>
            {scene.trade==='silk' && <span>虚圈 · 蚕丝出口对照</span>}
            {ledger.some(p=>p.status==='open') && <span>● 按新例通商</span>}
            {ledger.some(p=>p.status==='listed') && <span>○ 条约列名</span>}
            {ledger.some(p=>p.status==='disputed') && <span>◌ 日期有异说</span>}
            {field?.effect==='badge' && <span>⌂ 租地</span>}
          </>}
          {building && showInstitutions && <>
            {institutions.some(m=>['筹设','施工'].includes(m.change.phase)) && <span>虚框 筹建中</span>}
            <span>金圈 本站</span>{hasGroup && <span>数字 同城机构数</span>}
          </>}
          {economy && <span>◆ 铁矿　▥ 铁厂{economy!=='prepare'?'　弧线 原料供应':''}{economy==='bank'?'　◎ 银行':''}</span>}
          {transport && <span>{linkLabel(transport)}</span>}
          {layers.transport && <span>┄ 运河示意</span>}
        </div>
      </div>
    </section>
    <aside>
      <div className="coast-title">
      <small>第 {stationLabels[index]} 站　/　{scene.date}{day!==event.date?' · 最近节点':''}</small>
      <h1>{scene.title}</h1>
      </div>
      <div className="coast-scroll" ref={panel}>
      {origin && <button className="path-back" onClick={()=>{
        jump(origin.index,false,origin.day);
        sheetZoom.choose(origin.scale);select(origin.selected);setClause(origin.clause);setManualClause(true);
      }}>← 返回出发站</button>}
      <p>{scene.text}</p>
      {flood && <div className="coast-read">
        <strong>黄河下游 · 流向对照</strong>
        <nav className="river-toggle">{['决口前','北徙与故道'].map((label,i)=>
          <button key={label} aria-pressed={layers.yellow && former===(i===0)} onClick={()=>{
            if(playing){play(false);setResume(true)}
            setLayers(old=>({...old,yellow:true}));compareRiver(i===0);
          }}>{label}</button>)}</nav>
        <small>概略流向，不推画逐日河岸和淹没区。切换不改变日期。</small>
      </div>}
      {(finance || scene.date==='1853') && layers.funding && <div className="coast-read">
        <strong>扬州附近 · 早期筹饷</strong>
        <p>米行捐厘 → 地方设局收取 → 江北大营军饷</p>
        <small>厘金向内地商货征收，与上海口岸关税分开记账。未推算金额和运输线。</small>
      </div>}
      {(note || links.length>0) && <section key={index} className="reading-path" aria-label="来龙去脉">
        {note && <><strong>{note.label}</strong><p>{note.why}</p>
          {note.more && <details onToggle={e=>{if(e.currentTarget.open && playing){play(false);setResume(true);setPaused(true)}}}>
            <summary>展开主张、实际影响与代价</summary>
            {note.more.map(([title,body])=><div key={title}><b>{title}</b><p>{body}</p></div>)}
          </details>}
        </>}
        {links.map(link=><nav key={link.name} aria-label={link.name}>
          <span>{link.name}</span>
          {link.first!==index && <button onClick={()=>follow(link.first)}>回看起点</button>}
          {link.next!=null && <button onClick={()=>follow(link.next)}>沿线看下一步 →</button>}
        </nav>)}
      </section>}
      {context && <section className="river-context">
        <b>大势 · {context.phase[1]}</b>
        <p>{context.phase[2]}</p>
        {scene.axes && <small>箭头只示方向，不代表每日位置。</small>}
        {scene.front==='边界交涉' && <button onClick={()=>openPanel('north')}>对照东北东段条约地图</button>}
        {!northern && !finance && context.treaty.length>0 && <nav aria-label="条约与通商回看">
          {context.treaty.map(row=><button key={row.index} aria-current={row.index===index?'step':undefined}
            title={scenes[row.index].date+' · '+row.title} onClick={()=>jump(row.index)}>{row.treatyStep}</button>)}
        </nav>}
        {context.latest.length>0 && <>
          <small>各线最近记录 · 点击回到当时</small>
          {context.latest.slice(0,northern||finance?3:context.latest.length).map(([track,row])=><button className="river-track" key={track} onClick={()=>jump(row.index)}>
            <strong>{track}</strong><span>{scenes[row.index].date} · {row.title}</span>
          </button>)}
        </>}
      </section>}
      {civic && <CivicDetails kind={civic.kind} fields={civic.fields} active={clause}
        choose={i=>{setManualClause(true);select(null);if(civic.fields[i]?.sites?.length)sheetZoom.choose(1);setClause(i)}}/>}
      {scene.economy && <section className="economy-history">
        {scene.economy==='obligation' && <div className="coast-read" data-schedule="1895">
          <strong>第四款 · 库平银二亿两</strong>
          <p>以互换批准书为起点，首两期各五千万两，分别限六个月、十二个月内付清。余下一亿两分六次按年均付。</p>
          <small>本金约定 · 不代表实际支付进度</small>
        </div>}
        {scene.economy==='bank' && <p className="coast-read">开业时实收资本金约 350 万两。这里沿用来源的计量口径，不折算为现代货币。</p>}
        <h3>产业与金融 · 回看</h3>
        {milestones.filter(m=>m.economy && m.date<=day).map(m=>
          <button className="log-entry" key={m.date} aria-pressed={m.index===index} onClick={()=>jump(m.index)}>
            {scenes[m.index].date}　{m.title}
          </button>)}
      </section>}
      {scene.link && <section className="port-list">
        <h3>{linkLabel(scene.link)}</h3>
        <p className="note">{scene.link.kind==='rail'?'车站先后关系示意，不按实际里程缩放。':scene.link.kind==='wire'?'仅连示天津、镇江、上海，未复原沿线杆位。':'首航仅按月份记录。'} 只展示最近一次记录，空档期未逐日复原。</p>
        {milestones.filter(m=>m.link && m.date<=day).map(m=>
          <button key={m.date} aria-pressed={m.index===index} onClick={()=>jump(m.index)}>
            <strong>{m.link?.kind==='rail'?'铁路':m.link?.kind==='wire'?'电报':'航运'}</strong>
            <span>{m.title}</span><time>{scenes[m.index].date}</time>
          </button>)}
      </section>}
      {building && <section className="port-list institutions">
        <h3>{scene.change?.name} · 已发生</h3>
        <nav aria-label="本机构历程">
          {milestones.filter(m=>m.change && m.change.id===scene.change?.id && m.date<=day).map(m=>
            <button key={m.date} aria-current={m.index===index?'step':undefined} onClick={()=>jump(m.index)}>
              {m.change?.phase}<small>{scenes[m.index].date}</small>
            </button>)}
        </nav>
        <h3>各机构最近记录</h3>
        {institutions.map(({change,index:i})=><button key={change.id} aria-pressed={index===i}
          onClick={()=>jump(i)}>
          <svg viewBox="-9 -9 18 18" width="22" height="22" aria-hidden="true"><CivicMark kind="institution" facility={change.facility} delay={0}/></svg>
          <span>{change.name} · {change.phase}<small>{change.location}　{scenes[i].date}</small></span>
        </button>)}
        <p className="note">点选城市或放大到 200% 可分看同城机构。专题选取部分节点，空档期沿用最近记录。图标标在城市旁，未复原厂区或校舍边界。</p>
      </section>}
      {scene.trade==='silk' && <div className="silk-chart">
        <h3>两口蚕丝出口 · 包</h3>
        {silkYears.filter(row=>row.end<=Number(scene.date)).map(row=><div key={row.end}>
          <small>{row.end-1}–{row.end} 贸易年度</small>
          {(['上海','广州'] as const).map(city=><button key={city} aria-pressed={focus===city} onClick={()=>inspect(city)}>
            {city}<span><i style={{width:100*row[city]/(row.上海+row.广州)+'%'}}/></span>
            {row[city].toLocaleString('en-US')}
          </button>)}
        </div>)}
        <p className="note">“包”沿用原文统计单位，未折算重量。条长为该年度两口合计中的占比。站点按贸易年度的末年归档，不代表某一天的装运量。</p>
      </div>}
      {scene.trade && <section className="port-list">
        <h3>五口进展 · 点选查看沿革</h3>
        {ledger.map(({site,status,records})=><button key={site} aria-pressed={focus===site}
          onClick={()=>inspect(site)}>
          <strong>{site}</strong><span>{status==='open'?'按新例通商':status==='disputed'?'日期有异说':'条约列名'}</span>
          <time>{status==='open'?records[0].date:'—'}</time>
        </button>)}
      </section>}
      {selected && <div className="coast-read" ref={detail}><button onClick={()=>select(null)}>关闭</button><b>{siteName(selected)}</b><PlaceHistory key={selected+day} place={selected} day={day}/>
        <p>{building && institutions.some(row=>row.site===selected)?'点选本站已知的机构记录。':selectedPort?selectedPort.status==='listed'?'目前只显示条约列名。':'选择下方记录回看当时的依据。':civic?.fields.some(f=>f.effect==='ports' && f.sites?.includes(selected))?'条约列名口岸。':selected==='香港岛' && occupied?'英军于 1841 年 1 月 26 日占领香港岛。':selected==='北京'?'清廷所在地。':selected==='江宁'?'今南京。':'沿海与长江沿线参考地点。'}</p>
        {scenes.slice(0,index+1).map((s,i)=>s.site===selected && <button className="log-entry" key={i} onClick={()=>jump(i)}>{s.date} · {s.title}</button>)}</div>}
      <h3>本节点依据</h3>
      {event.sources.map(s=><a key={s.url} title={/\.pdf/i.test(s.url??'')?'外部 PDF 文档':'外部网站'} href={s.url} target="_blank" rel="noreferrer">{s.title.slice(0,-2)}<span className="source-end">{s.title.slice(-2)} ↗</span></a>)}
      {index>0 && !context && !scene.link && !scene.economy && <h3>此前节点 · 点击回看</h3>}
      {!context && !scene.link && !scene.economy && scenes.slice(0,index).map((s,i)=><button className="log-entry" key={s.date} onClick={()=>jump(i)}>{s.date}　{s.title}</button>).reverse()}
      <p className="note">海岸采用现代自然地理数据作定位参考。陆地同色，不表示政权管辖范围。城点、河道与航线均为示意，未复原省界、每日船位或实际占领范围。只知年、月的记录在年末、月末显示，不代表实际发生日。</p>
      </div>
    </aside>
    <footer>
      <button disabled={!index} onClick={()=>jump(index-1)}>上一站</button>
      <button className="primary" onClick={()=>{spot.close();if(index===last || chapterEnd){jump(first);play(true)}else{setResume(playing);setPaused(playing);play(!playing)}}}>{index===last || chapterEnd?'重播':playing?'暂停':resume?'继续':'播放'}</button>
      <button disabled={index===last} onClick={()=>jump(index+1)}>{chapterEnd?'下一专题':'下一站'}</button>
      <div className="coast-days" title="按日拖动，播放按节点前进。只有月份的记录在月末显示。">
        <input type="range" onPointerDown={spot.close} aria-label="推演日期" aria-valuetext={stamp} min="0" max={duration} value={daysBetween(start,day)}
          onChange={e=>jump(0,false,addDays(start,+e.target.value))}/>
        <div className="years">{events.filter(e=>e.date>=start && e.date<=end).map(e=><i key={e.id} title={e.date<=day?scenes[events.indexOf(e)].date+' · '+e.title:'后续节点'} style={{left:percent(e.date)}}/>)}
          <span>{start.slice(0,4)}</span>{years.map(year=><span key={year} style={{left:percent(year+'-01-01')}}>{year}</span>)}
        </div>
      </div>
      <label><input type="checkbox" checked={hold} onChange={e=>setHold(e.target.checked)}/> 重大节点停靠</label>
    </footer>
  </main>;
}
