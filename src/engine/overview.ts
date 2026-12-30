import {overviewIndex} from '../data/overviewIndex';

export const firstYear=1840, lastYear=1951;
const iso=(time:number)=>new Date(time).toISOString().slice(0,10);
const pad=(n:number)=>String(n).padStart(2,'0');

export function validSelection(value:string){
  if(!/^\d{4}(-\d\d(-\d\d)?)?$/.test(value))return false;
  const year=Number(value.slice(0,4));
  const date=value+'-01-01'.slice(value.length-4);
  return year>=firstYear && year<=lastYear && Number.isFinite(Date.parse(date)) && iso(Date.parse(date))===date;
}

// End-of-period anchors match the chapter engines. Never print them as exact historical dates.
export function periodEnd(value:string){
  const [year,month]=value.split('-').map(Number);
  return value.length===10?value:iso(Date.UTC(year,month||12,0));
}
export const chapters=overviewIndex.map(({era,title,dates})=>{
  const daily=era==='1945';
  const points=dates.map(date=>({date,day:periodEnd(date),href:(daily?'?':'?era='+era+'&')+'date='+date}));
  return {era,title,daily,points,first:points[0],last:points[points.length-1]};
});
const points=chapters.flatMap(c=>c.points);
export function lookupPeriod(value:string){
  const start=value+'-01-01'.slice(value.length-4);
  const end=periodEnd(value);
  const chapter=chapters.find(c=>start<=c.last.day && end>=c.first.day);
  const before=points.filter(p=>p.day<start);
  const after=points.find(p=>p.day>end);
  const matches=chapter?.points.filter(p=>p.day>=start && p.day<=end)??[];
  const daily=chapter?.daily ? {from:start<chapter.first.day?chapter.first.day:start,
    until:end>chapter.last.day?chapter.last.day:end}:undefined;
  return {chapter,before:before[before.length-1],after,matches,daily};
}

export const scales=['百年','十年','当年','当月'];
export function ruler(value:string,level:number){
  const [year,month=1,day=1]=value.split('-').map(Number);
  const base=level===0?firstYear:level===1?Math.floor(year/10)*10:year;
  const count=level===0?lastYear-firstYear+1:level===1?Math.min(10,lastYear-base+1)*12:
    level===2?12:new Date(Date.UTC(year,month,0)).getUTCDate();
  const index=level===0?year-base:level===3?day-1:(year-base)*12+month-1;
  const at=(i:number)=>level===0?String(base+i):level===3?year+'-'+pad(month)+'-'+pad(i+1):
    (base+Math.floor(i/12))+'-'+pad(i%12+1);
  const position=(date:string)=>{
    const [y,m]=date.split('-').map(Number);
    return level===0?y-base:level===3?(Date.parse(date)-Date.UTC(year,month-1,1))/86400000:
      (y-base)*12+m-1;
  };
  return {count,index,at,position};
}
