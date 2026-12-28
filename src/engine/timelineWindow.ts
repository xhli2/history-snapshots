import { addDays, daysBetween } from './timelineEngine';

export type RangeMode='all'|'year'|'month';
export function timelineWindow(first:string,last:string,date:string,mode:RangeMode){
  if(mode==='all') return {from:first,to:last};
  const jan=mode==='year';
  const from=jan?date.slice(0,4)+'-01-01':date.slice(0,7)+'-01';
  const next=new Date(from+'T00:00:00Z');
  next.setUTCMonth(next.getUTCMonth()+(jan?12:1));
  const to=addDays(next.toISOString().slice(0,10),-1);
  return {from:from<first?first:from,to:to>last?last:to};
}
export function ticks(from:string,to:string){
  const days=daysBetween(from,to);
  const count=Math.min(4,days);
  return Array.from({length:count+1},(_,i)=>addDays(from,count?Math.round(days*i/count):0));
}
