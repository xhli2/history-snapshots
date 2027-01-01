export const eras = [
  {id:'1840', years:'1840–1897', title:'清代专题', detail:'沿海战争、通商、船政、交通与产业金融', start:'?era=1840'},
  {id:'1937', years:'1937–1942', title:'战时迁移与国际通道', detail:'工厂、高校内迁与滇缅公路', start:'?era=1937'},
  {id:'1945', years:'1945–1951', title:'历史主线', detail:'逐日推演与六场战役导览', start:'?date=1945-08-01'},
] as const;
export type Era = typeof eras[number]['id'];
export type Visit = {query:string; layers:object; focus?:string; zoom?:number; camera?:{zoom:number;pan:{x:number;y:number}}};
const key=(era:Era)=>'history-snapshots:visit:'+era;

export function validateVisit(era:Era, value?:Visit):Visit|undefined {
  if(typeof value?.query!=='string'|| !value.query.startsWith('?'))return;
  const params=new URLSearchParams(value.query);
  if((params.get('era')??'1945')!==era || !/^\d{4}(-\d{2}){0,2}$/.test(params.get('date')??''))return;
  const camera=value.camera;
  const valid=camera && camera.zoom>=1 && camera.zoom<=10 &&
    [camera.zoom,camera.pan?.x,camera.pan?.y].every(Number.isFinite);
  return {focus:typeof value.focus==='string'?value.focus:undefined,query:'?'+params, layers:value.layers??{},
    zoom:typeof value.zoom==="number" && value.zoom>=1 && value.zoom<=6?value.zoom:undefined,camera:valid?camera:undefined};
}

export function savedVisit(era:Era){
  try{return validateVisit(era,JSON.parse(sessionStorage.getItem(key(era))??'null'))}
  catch{return undefined}
}

export function remember(era:Era,visit:Visit){
  try{sessionStorage.setItem(key(era),JSON.stringify(visit))}catch{/* Storage may be disabled. */}
  history.replaceState({...history.state,visit},'',visit.query);
}

// Only explicit resume links inherit view settings. Shared URLs stay portable.
export function prepareVisit(era:Era){
  const params=new URLSearchParams(location.search);
  if(!params.has('resume'))return;
  params.delete('resume');
  const visit=savedVisit(era);
  const query='?'+params;
  history.replaceState({visit:visit?.query===query?visit:undefined},'',query);
}

export function currentVisit(era:Era){
  if(typeof window==='undefined')return;
  const visit=validateVisit(era,window.history.state?.visit);
  return visit?.query===window.location.search?visit:undefined;
}

export function restoreLayers<T extends object>(defaults:T,visit?:Visit):T {
  const layers=visit?.layers as Record<string,unknown>|undefined;
  return Object.fromEntries(Object.entries(defaults).map(([k,v])=>
    [k,typeof layers?.[k]==='boolean'?layers[k]:v])) as T;
}
