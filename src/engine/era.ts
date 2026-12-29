import type {HistoryDataset} from '../types/schema';
import type {Sheet} from './atlas';
import {yearStore,type YearLoaders} from './yearStore';
import {computeWorldState,addDays} from './timelineEngine';

type EraInput={from:string;until:string;dataset:HistoryDataset;sheets:Sheet[];loaders:YearLoaders};

// Each era owns its initial state, annual cache and wall-clock bounds.
export function createEra({from,until,dataset,sheets,loaders}:EraInput){
  const covers=(date:string)=>date>=from && date<=until;
  let next=from;
  for(const sheet of sheets){
    if(sheet.from!==next || sheet.until<sheet.from)throw new Error('年代底图缺失或重叠');
    next=addDays(sheet.until,1);
  }
  if(!sheets.length || sheets[sheets.length-1].until!==until)throw new Error('底图与年代范围不符');
  if(dataset.events.some(e=>!covers(e.date)) || dataset.units.some(u=>u.activeFrom>until || u.activeUntil<from))
    throw new Error('事件或部队不在当前年代');
  const years=yearStore(dataset,loaders);
  function state(date:string,fraction=0){
    if(!covers(date))throw new RangeError('当前年代尚未覆盖该日期');
    return computeWorldState(date,years.read(date),from,undefined,fraction);
  }
  return {from,until,dataset,sheets,years,covers,state};
}
