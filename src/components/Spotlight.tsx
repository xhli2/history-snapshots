import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import './spotlight.css';

export const ceremonyDay='1949-10-01';
const preference='history-snapshots:spotlight';
export function useSpotlight(day:string){
  const [automatic,enable]=useState(()=>{
    try{return localStorage.getItem(preference)!=='off'}catch{return true}
  });
  const [shown,show]=useState('');
  useEffect(()=>{if(shown && shown!==day)show('')},[shown,day]);
  function change(value:boolean){
    enable(value);
    if(!value)show('');
    try{localStorage.setItem(preference,value?'on':'off')}catch{/* session only */}
  }
  return {automatic,change,open:shown===day,show,close:()=>show('')};
}
export type SpotlightState=ReturnType<typeof useSpotlight>;

function Flag(){
  // Star centres in the 30 by 20 construction grid. One tip of each small star faces the large star.
  return <svg viewBox="0 0 280 107" aria-label="天安门城楼与五星红旗升起示意" role="img">
    <defs>
      <linearGradient id="sky21" x2="0" y2="1"><stop stopColor="#a6bdc5"/><stop offset="1" stopColor="#f7deb2"/></linearGradient>
      <linearGradient id="silk21"><stop stopColor="#a81519"/><stop offset=".35" stopColor="#e82a24"/><stop offset=".7" stopColor="#ba1c1a"/><stop offset="1" stopColor="#e33122"/></linearGradient>
    </defs>
    <rect width="280" height="107" fill="url(#sky21)"/>
    <circle cx="223" cy="34" r="19" fill="#ffedc5" opacity=".83"/>
    <path d="M0 95V82Q8 65 16 82Q24 52 35 79Q49 64 55 84H230Q245 62 250 81Q258 55 271 76L280 72V101Z" fill="#435554"/>
    <g fill="#90392d">
      <path d="M0 93H98L103 76H230L235 93H280V107H0Z"/>
      <rect x="117" y="62" width="100" height="17"/>
    </g>
    {[0,10].map(y=><g transform={'translate(167 '+(55+y)+') scale('+(y?1.15:1)+' 1)'} key={y}>
      <path d="M-54 5Q-38 7 -30 -3L30 -3Q39 7 54 5L45 11H-45Z" fill="#885423" stroke="#f5c46e"/>
      <path d="M-51 9H51M-40 12H40" stroke="#2d373b" strokeWidth="2"/>
    </g>)}
    <path d="M105 81H228M0 94H280" stroke="#f8d5a3" strokeWidth="2"/>
    {[-2,-1,0,1,2].map(k=><path key={k} transform={'translate('+(167+k*23)+' 107)'} d="M-6 0V-8A6 6 0 0 1 6 -8V0" fill="#49292a"/>)}
    <path d="M59 106V8" stroke="#374448" strokeWidth="2"/><circle cx="59" cy="7" r="2.3" fill="#c38c3d"/>
    <g className="hs-hoist"><g transform="translate(60 10) scale(1.65)">
      <path className="hs-cloth" fill="url(#silk21)" d="M0 0 Q8 -1 15 0 T30 0 L30 20 Q22 21 15 20 T0 20Z"/>
      {[[5,5],[10,2],[12,4],[12,7],[10,9]].map(([x,y],i)=>
        <path key={i} transform={'translate('+x+' '+y+') rotate('+(i?90+Math.atan2(5-y,5-x)*180/Math.PI:0)+') scale('+(i?1:3)+')'}
          fill="#ffda46" d="M0 -1 .225 -.31 .951 -.309 .364 .118 .588 .809 0 .382 -.588 .809 -.364 .118 -.951 -.309 -.225 -.31Z"/>)}
    </g></g>
  </svg>
}

type Props={state:SpotlightState;day:string;resume:()=>void;clause?:number;choose?:(i:number)=>void};
export function Spotlight({state,day,resume,clause,choose}:Props){
  const [host,setHost]=useState<Element|null>(null);
  const [take,replay]=useState(0);
  const [left,move]=useState(false);
  const badge=useRef<HTMLButtonElement>(null);
  const treaty=!!choose;
  useEffect(()=>{setHost(document.querySelector(treaty?'.sea':'.map-viewport'))},[treaty]);
  useEffect(()=>{
    if(!host)return;
    function position(){
      if(!host)return;
      const box=host.getBoundingClientRect();
      const bottom=box.bottom-(treaty?30:114);
      const width=state.open?286:98, height=state.open?186:34;
      const marks=host.querySelectorAll(treaty?'.coast-site':'.map-svg text,[data-city]');
      let a=0,b=0;
      for(const mark of marks){
        const p=mark.getBoundingClientRect();
        if(!p.width || p.top>bottom || p.bottom<bottom-height || p.left>box.right || p.right<box.left)continue;
        const weight=mark.matches('[data-city="beiping"],[aria-label="江宁"]')?1000:1;
        if(p.left<box.left+14+width)a+=weight;
        if(p.right>box.right-14-width)b+=weight;
      }
      move(a<b);
    }
    const timer=window.setTimeout(position,350);
    position();
    const observer=new ResizeObserver(position);
    observer.observe(host);
    host.addEventListener('transitionend',position);
    return ()=>{window.clearTimeout(timer);observer.disconnect();host.removeEventListener('transitionend',position)};
  },[host,treaty,state.open,clause]);
  function close(){state.close();requestAnimationFrame(()=>badge.current?.focus())}
  useEffect(()=>{
    if(!state.open)return;
    function hide(e:KeyboardEvent){if(e.key==='Escape')close()}
    window.addEventListener('keydown',hide);
    return ()=>window.removeEventListener('keydown',hide);
  },[state.open]);
  if(!host)return null;
  return createPortal(<div className={'hs-window '+(treaty?'hs-coast ':'')+(left?'hs-left':'')}>
    {!state.open?<button ref={badge} onClick={()=>state.show(day)}>◇ 历史特写</button>:
      <div className="hs-frame" role="group" aria-label="历史特写">
        <div className="hs-title"><b>{treaty?'江宁 · 条约提要':'北京 · 开国大典'}</b><button onClick={close}>收起 ×</button></div>
        <div className="hs-art" key={take}>
          {treaty?<div className="hs-paper">
            {['五口列名','香港岛','赔款约定','另订税则'].map((v,i)=>
              <button key={v} aria-pressed={clause===i} style={{animationDelay:i*.65+'s'}} onClick={()=>choose(i)}>
                <small>{['第二条','第三条','第四至七条','第十条'][i]}</small>{v}
              </button>)}
          </div>:<Flag/>}
        </div>
        <div className="hs-actions"><span>{treaty?'点条款联动地图':<a href="https://www.szdag.gov.cn/gzdt/gzdt/content/post_1115179.html" target="_blank" rel="noreferrer">升旗依据 ↗</a>} · 已暂停</span>
          <button onClick={()=>replay(t=>t+1)}>重播</button><button onClick={()=>{state.close();resume()}}>继续 ▶</button>
        </div>
      </div>}
  </div>,host);
}
