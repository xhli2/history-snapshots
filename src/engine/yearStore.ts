import type {HistoricalEvent,HistoryDataset} from '../types/schema';
import {prepare} from './chronology';

type Details=Partial<Pick<HistoricalEvent,'confidenceNote'|'resolutions'|'childStages'|'sources'>>;
export type YearLoaders=Record<string,()=>Promise<{default:Record<string,Details>}>>;

export class YearLoadError extends Error {
  constructor(readonly date:string,readonly original?:unknown){
    super('无法载入 '+date.slice(0,4)+' 年的事件资料。请检查网络后重试。');
  }
}

// Read each requested year independently. An older request resolving late
// may warm the cache, but never changes the selected date or active dataset.
export function yearStore(base:HistoryDataset,loaders:YearLoaders){
  const ready=new Map<string,HistoryDataset>();
  const pending=new Map<string,Promise<void>>();
  const failed=new Map<string,unknown>();
  function load(date:string){
    const year=date.slice(0,4);
    if(!loaders[year]||ready.has(year)||failed.has(year))return;
    const running=pending.get(year);
    if(running)return running;
    const task=loaders[year]().then(({default:rows})=>{
      const events=base.events.map(e=>{
        const detail=rows[e.id];
        if(!detail && e.date.slice(0,4)<=year && (e.endDate??e.date).slice(0,4)>=year)
          throw new Error('Incomplete event pack');
        return detail?{...e,...detail}:e;
      });
      ready.set(year,{...base,events:prepare(events,(a,b)=>a.id.localeCompare(b.id))});
      if(ready.size>4)ready.delete(ready.keys().next().value!);
    }).catch(error=>{failed.set(year,error)}).finally(()=>pending.delete(year));
    pending.set(year,task);
    return task;
  }
  function read(date:string){
    const year=date.slice(0,4);
    if(!loaders[year])return base;
    if(failed.has(year))throw new YearLoadError(date,failed.get(year));
    const value=ready.get(year);
    if(value){
      ready.delete(year);
      ready.set(year,value);
      return value;
    }
    throw load(date);
  }
  function retry(date:string){
    failed.delete(date.slice(0,4));
    return load(date);
  }
  function failure(date:string){
    const year=date.slice(0,4);
    return failed.has(year)?new YearLoadError(date,failed.get(year)):undefined;
  }
  return {read,load,retry,failure,isFailed:(date:string)=>failed.has(date.slice(0,4)),has:(date:string)=>!loaders[date.slice(0,4)]||ready.has(date.slice(0,4))};
}

export function reloadMissingChunk(error:YearLoadError){
  if(!(error.original instanceof Error) || !/Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(error.original.message))return;
  if(!navigator.onLine)return;
  try{
    const key='history:reload:'+error.date.slice(0,4);
    if(sessionStorage.getItem(key))return;
    sessionStorage.setItem(key,'1');
    const url=new URL(location.href);
    if(!url.searchParams.has('stop'))url.searchParams.set('date',error.date);
    history.replaceState(history.state,'',url);
    location.reload();
  }catch{/* storage unavailable: leave retry to the reader */}
}
