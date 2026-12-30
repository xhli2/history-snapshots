import {points,type LinkState} from '../data/coast1840';
import {smoothPath} from '../engine/civic';
import type {LonLat,Point} from '../types/schema';

const labels={
  voyage:'首航方向',partial:'分段通车',closed:'停驶',full:'全线通车',
  removed:'退出运营',built:'竣工',public:'开放营业'
};
export function linkLabel(link:LinkState){
  return (link.kind==='rail'?'吴淞铁路':link.kind==='wire'?'津沪电报':'沪港航运')+' · '+labels[link.state];
}

export function CoastNetwork({link,project,symbol,animate}:{
  link:LinkState;project:(p:LonLat)=>Point;symbol:number;animate:boolean
}){
  const {state}=link;
  const {x,y}=project(points.上海);
  if(link.kind==='rail'){
    const closed=state==='closed',removed=state==='removed',full=state==='full';
    const stops=full||removed?['上海','江湾','吴淞']:['上海','江湾'];
    const color=closed?'#ffab85':removed?'#abb7bf':'#ffd078';
    return <g data-network={state} transform={`translate(${x} ${y}) scale(${symbol})`}>
      <path d="M0 0L36 43H49" fill="none" stroke="#6a4a29" strokeWidth="1.6"/>
      <g transform="translate(47 26)">
        <rect width="190" height={removed?103:80} fill="#112837" stroke="#9fb8c8" rx="6"/>
        <text x="12" y="18" fill="#ccdde2" fontSize="11">吴淞铁路 · 分段示意</text>
        {!removed && stops.slice(1).map((stop,i)=><path key={stop} data-section={stop}
          d={`M${27+68*i} 39h68`} stroke={color} strokeWidth="4" pathLength="1"
          strokeDasharray={closed?'.08 .06':undefined}
          className={animate&&!closed?'network-draw':undefined}/>)}
        {closed && <path d="M55 32l12 14m0 -14L55 46" stroke="#ff9977" strokeWidth="3"/>}
        {stops.map((name,i)=><g key={name} transform={`translate(${27+i*68} 39)`}>
          <circle r="5" fill="#132533" stroke={color} strokeWidth="2"/>
          <text y="24" textAnchor="middle" fill={color} fontSize="13">{name}</text>
        </g>)}
        {!full && <text x={removed?95:161} y={removed?91:44} textAnchor="middle" fill={color} fontSize="12">{labels[state]}</text>}
      </g>
    </g>;
  }
  const sea=link.kind==='steam';
  // Control points indicate direction only. No surveyed track or pole positions.
  const anchors:LonLat[]=sea?[points.上海,points.吴淞口,[122.7,31.4],[123,29.5],[120.5,25],[116,22.1],points.香港岛]:
    [points.天津,[117.0,35.5],points.镇江,points.上海];
  const path=smoothPath(anchors.map(project));
  const ink=sea?'#81f2df':'#77326e';
  return <g data-network={state} clipPath={sea?'url(#offshore)':undefined} pointerEvents="none">
    <path d={path} fill="none" stroke={sea?'#143949':'#fff6db'} strokeWidth={5*symbol}/>
    <path d={path} fill="none" stroke={ink} strokeWidth={2.6*symbol}
      strokeDasharray={state==='built'?'5 4':undefined}/>
    {animate && state!=='built' && <circle r={5*symbol} fill="#fff7a8" stroke={ink}
      className="network-signal" style={{offsetPath:'path("'+path+'")'}}/>}
  </g>;
}
