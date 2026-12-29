import {useId} from 'react';
import type {Point,LonLat} from '../types/schema';
import {smoothPath,templates,type CivicKind,type CivicField} from '../engine/civic';

const shapes:Record<CivicKind,string>={
  treaty:'M-3 -4H3V4H-3Z M-1 -1H1M-1 1H1',
  rights:'M-4 0L0 -4L4 0M-3 -1V4H3V-1M0 4V1',
  institution:'M-4 -1L0 -4L4 -1Z M-3 0V3M0 0V3M3 0V3M-4 4H4',
  finance:'M-4 0A4 4 0 1 0 4 0A4 4 0 1 0 -4 0M-1 -1H1V1H-1Z',
  transport:'M-2 -4V4M2 -4V4M-4 -2H4M-4 2H4',
  meeting:'M-4 -3H4V2H0L-3 4V2H-4Z',
  transition:'M-3 4V-4L4 -2L-3 0'
};

const facilities={
  school:'M-4 -3L0 -2L4 -3V3L0 4L-4 3Z M0 -2V4',
  factory:'M-4 4V-1L-1 -3V-1L2 -3V-1H3V-4H4V4Z',
  customs:'M-4 4V-3H4V4M-4 -1H4M0 4V-1'
};
export function CivicMark({kind,animate=false,delay=0,facility}:{
  kind:CivicKind;animate?:boolean;delay?:number;facility?:CivicField['facility']
}){
  const {name,color}=templates[kind];
  return <g data-template={kind} pointerEvents="none" stroke={color} fill="none" strokeLinejoin="round">
    <title>{name}</title>
    {animate && <circle className="civic-flash" r="7" style={{animationDelay:delay+'ms'}}/>}
    <rect x="-6" y="-6" width="12" height="12" rx="3" fill="#152833"/>
    <path d={facility?facilities[facility]:shapes[kind]} strokeWidth="1.25"/>
  </g>;
}

export function CivicDetails({kind,fields,active,choose}:{
  kind:CivicKind;fields:readonly CivicField[];active:number;choose:(i:number)=>void
}){
  return <div className="clauses" data-template={kind}>
    {fields.map(({title,body},i)=><div key={title}>
      <button aria-expanded={active===i} onClick={()=>choose(active===i?-1:i)}>{title}　{active===i?'−':'＋'}</button>
      {active===i && <p>{body}
        {fields[i].geometry?.source && <a href={fields[i].geometry?.source} target="_blank" rel="noreferrer">地图依据 ↗</a>}
      </p>}
    </div>)}
  </div>;
}

// A field can identify sites without providing evidence for a connecting line.
export function CivicGeometry({kind,field,project,animate}:{
  kind:CivicKind;field:CivicField;project:(p:LonLat)=>Point;animate:boolean
}){
  const id=useId().replace(/:/g,'');
  const geo=field.geometry;
  if(!geo?.source.trim())return null;
  const pts=geo.coords.map(p=>project(p));
  const boundary=geo.type==='boundary';
  if(pts.length<(boundary?3:2)||pts.some(p=>!Number.isFinite(p.x+p.y)))return null;
  const color=geo.type==='cut'?'#b02d24':templates[kind].color;
  const path=boundary?'M'+pts.map(p=>p.x+','+p.y).join('L')+'Z':smoothPath(pts);
  return <g data-geometry={geo.type} pointerEvents="none">
    <defs>
      {boundary && <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <path d="M0 0V6" stroke={color} strokeWidth="3"/>
      </pattern>}
      {geo.type==='flow' && <marker id={id} markerWidth="4" markerHeight="4" refX="4" refY="2" orient="auto">
        <path d="M0 0L4 2L0 4Z" fill={color}/>
      </marker>}
    </defs>
    <path pathLength="1" d={path} stroke={color} fill={boundary?'url(#'+id+')':'none'} fillOpacity=".55"
      markerEnd={geo.type==='flow'?'url(#'+id+')':undefined} strokeWidth="2" vectorEffect="non-scaling-stroke"
      className={animate && !boundary && geo.type!=='cut'?'civic-trace':''} strokeDasharray={geo.type==='cut'?'.08 .04':undefined}/>
  </g>;
}

export function CivicSite({kind,field,site,animate}:{
  kind:CivicKind;field:CivicField;site:string;animate:boolean
}){
  const order=field.sites?.indexOf(site)??-1;
  if(order<0)return null;
  const delay=order*Math.min(520,2800/Math.max(1,(field.sites?.length??1)-1));
  if(field.effect==='ports')return <circle data-port={site} className={animate?'civic-port':undefined}
    style={{animationDelay:delay+'ms'}} r="9" stroke="#193e42" strokeWidth="2" fill={templates[kind].color}/>;
  if(field.effect==='focus')return <circle r="10" fill="none" stroke="#ffe298" strokeWidth="3"/>;
  return <CivicMark kind={kind} facility={field.facility} animate={animate} delay={delay}/>;
}
