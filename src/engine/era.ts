import type {HistoryDataset} from '../types/schema';
import type {Sheet} from './atlas';
import {yearStore,type YearLoaders} from './yearStore';
import {computeWorldState,addDays} from './timelineEngine';

type EraInput={from:string;until:string;dataset:HistoryDataset;sheets:Sheet[];loaders:YearLoaders};

// Each era owns its initial state, annual cache and wall-clock bounds.
export function createEra({from,until,dataset,sheets,loaders}:EraInput){
  const covers=(date:string)=>date>=from && date<=until && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date;
  if(!covers(from) || !covers(until))throw new RangeError('年代起止日期无效');
  let next=from;
  for(const sheet of sheets){
    if(sheet.from!==next || !covers(sheet.until) || sheet.until<sheet.from)throw new Error('年代底图缺失或重叠');
    next=addDays(sheet.until,1);
  }
  if(!sheets.length || sheets[sheets.length-1].until!==until)throw new Error('底图与年代范围不符');
  if(dataset.events.some(e=>!covers(e.date)) || dataset.units.some(u=>u.activeFrom>until || u.activeUntil<from))
    throw new Error('事件或部队不在当前年代');
  const refs=dataset.references;
  if(!refs || refs.sheets!==sheets || refs.control.history!==refs.history || refs.history.coverage.from!==from || refs.history.coverage.until!==until)
    throw new Error('年代资料与底图不匹配');
  if(dataset.formations.some(f=>f.validFrom>until || f.validUntil<from) ||
     dataset.garrisons.some(g=>g.from>until || g.to<from))
    throw new Error('编制或驻军不在当前年代');
  if(Object.keys(loaders).some(year=>year<from.slice(0,4) || year>until.slice(0,4)))
    throw new Error('年度事件分片不在当前年代');
  for(const sheet of sheets){
    if(sheet.sources.some(key=>!refs.history.evidence(key)))throw new Error('年代底图缺少对应出处');
  }
  const cache=yearStore(dataset,loaders);
  function checkDate(date:string){
    if(!covers(date))throw new RangeError('当前年代尚未覆盖该日期');
  }
  const years={
    failure:cache.failure,isFailed:cache.isFailed,retry:cache.retry,
    has:(date:string)=>covers(date) && cache.has(date),
    load(date:string){checkDate(date);return cache.load(date)},
    read(date:string){checkDate(date);return cache.read(date)}
  };
  function state(date:string,fraction=0){
    return computeWorldState(date,years.read(date),from,undefined,fraction);
  }
  return {from,until,dataset,sheets,years,covers,state};
}
