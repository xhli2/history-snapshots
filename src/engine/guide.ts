export const guideEvent = 'evt_1948_huaihai_stub';

export interface GuideStop {
  date: string;
  region: string;
  zoom: number;
  title: string;
  text: string;
  units: string[];
}

// Camera targets use the same geographical anchors as the ordinary map.
// References are listed alongside the campaign in events/1948/campaigns.json.
const east = 'hu_huaihai_huanye', central = 'hu_huaihai_zhongye';
const du = 'hu_huaihai_kmt_du', huang = 'hu_huaihai_kmt_12';
export const stops: GuideStop[] = [
  {date:'1948-11-06',region:'xuzhou',zoom:1,title:'先看徐州为什么重要',
   text:'从全国图找到徐州。南北向的津浦铁路与东西向的陇海铁路在这里交会，连接华东和中原。',units:[east,central]},
  {date:'1948-11-16',region:'suxian',zoom:2.3,title:'徐州南面的铁路联系',
   text:'中原野战军攻占宿县，切断徐州与蚌埠之间的联系。沿津浦铁路向北看，徐州城区仍由国民党军控制。',units:[central]},
  {date:'1948-11-22',region:'nianzhuang',zoom:5.8,title:'碾庄 · 徐州以东',
   text:'华东野战军在碾庄地区歼灭黄百韬兵团。留意徐州城点与外围的不同颜色，外围被围和部队入城相隔数日。',units:[east,'hu_huaihai_kmt_7']},
  {date:'1948-12-01',region:'xuzhou',zoom:3.4,title:'徐州易手',
   text:'国民党军主力撤离徐州，解放军先头部队进入城区。把视线转向西南，双堆集的战斗仍在进行。',units:[east,du]},
  {date:'1948-12-04',region:'suxian',zoom:3.8,title:'两处包围同时存在',
   text:'陈官庄在西北，双堆集在西南。杜聿明集团已被围，黄维兵团仍在双堆集。两处战场的行动相互配合。',units:[du,huang]},
  {date:'1948-12-15',region:'shuangduiji',zoom:6,title:'双堆集 · 黄维兵团',
   text:'中原野战军与华东野战军一部在双堆集歼灭黄维兵团。此时陈官庄方向仍以围困为主。',units:[central,huang]},
  {date:'1949-01-06',region:'chenguanzhuang',zoom:6,title:'陈官庄 · 从围困到总攻',
   text:'华东野战军对青龙集、陈官庄一带发起总攻。从形成包围到总攻已过一个多月，地图上的合围圈不代表每天都在强攻。',units:[east,du]},
  {date:'1949-01-10',region:'xuzhou',zoom:1,title:'回看长江以北',
   text:'杜聿明集团被歼，淮海战役结束。从徐州向南看，战场态势的变化使南京面临更直接的军事压力。',units:[east,central]},
];

export function stopIndex(date:string) {
  return stops.reduce((last,stop,i)=>date>=stop.date ? i : last,0);
}

export function guideNext(date:string, proposed:string) {
  const next = stops.find(s=>s.date>date);
  return next && proposed > next.date ? next.date : proposed;
}
