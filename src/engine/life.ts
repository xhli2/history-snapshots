import {civicAt,type CivicKind,type CivicPlan} from './civic';
import type { HistoricalEvent, HqTimeline } from '../types/schema';
const repairs = 'https://www.zgjtqx.org.cn/detail/27224.html';
const support = 'https://military.people.com.cn/n1/2023/1119/c1011-40121378.html';

export interface LifeEntry {
  date: string;
  region: string;
  title: string;
  text: string;
  source: string;
  eventId?: string;
  topic?: 'economy'|'logistics';
  railway?: string;
  repair?: { segments: string[]; bridge: 'pending'|'open' };
}

export const lifeEntries: LifeEntry[] = [
  {date:'1948-08-19', region:'shanghai', topic:'economy', eventId:'evt_1948_gold_yuan_reform', title:'上海 · 换币与限价',
   text:'金圆券取代法币。居民被要求限期交兑金银和外汇，商店要按限价出售商品。地图标出政策涉及的部分城市，经济指数仅作示意。',
   source:'https://paper.people.com.cn/hqrw/html/2012-07/26/content_1095406.htm?div=-1'},
  {date:'1948-09-30', region:'shanghai',topic:'economy',eventId:'evt_1948_gold_yuan_reform',title:'上海 · 原定交兑期限',
   text:'金圆券改革原定居民须在此期限前交兑金银、外汇。上海是观察政策影响的城市之一，日期仅表示原定期限，不能据此推算实际交兑量。',
   source:'https://paper.people.com.cn/hqrw/html/2012-07/26/content_1095406.htm?div=-1'},
  {date:'1948-11-06',eventId:'evt_1948_huaihai_stub', region:'xuzhou', topic:'logistics', title:'淮海 · 双向运输',
   text:'从徐州周边看战场。支前队伍用小车、担架和船只往返，向前线送粮食、弹药，回程把伤病员送往后方。徐州是读图参照点。',
   source:support},
  {date:'1948-11-16', region:'suxian', railway:'rail_jinpu', title:'宿县 · 军事联系中断',
   text:'宿县易手，国民党军在徐州和蚌埠之间的联系被切断。仅凭这一记录，不能判断津浦线各段是否仍有列车运行。',
   source:'https://cpc.people.com.cn/GB/64162/64164/4416006.html'},
  {date:'1949-01-10',eventId:'evt_1948_huaihai_stub', region:'xuzhou', topic:'logistics', title:'淮海 · 支前总量',
   text:'淮海战役结束。全战役累计动员约 543 万支前民工，使用20 万余副担架。这是整个战役的统计，不能当作徐州当天的人数。',
   source:'https://www.81.cn/js_208592/jdt_208593/10181246.html'},
  {date:'1949-03-24', region:'jinan', railway:'rail_jinpu', title:'津浦北段 · 修通',
   repair:{segments:['jp_tianjin_jinan','jp_jinan_xuzhou','jp_xuzhou_suxian','jp_suxian_bengbu'],bridge:'pending'},
   text:'天津经济南、徐州，列车能到达蚌埠的淮河北岸。要继续南下，还需解决过河问题。',source:repairs},
  {date:'1949-05-17', region:'bengbu', railway:'rail_jinpu', title:'津浦南段 · 通车',
   repair:{segments:['jp_bengbu_nanjing'],bridge:'pending'},
   text:'蚌埠至浦口段通车，煤炭可以运往南京方向。南北两段分别通车，列车仍需等待淮河大桥接通。',source:repairs},
  {date:'1949-07-01', region:'bengbu', railway:'rail_jinpu', title:'蚌埠 · 淮河大桥通车',
   repair:{segments:[],bridge:'open'},
   text:'淮河铁路大桥正式通车，津浦线恢复贯通。首列载运煤炭和粮食的列车过桥，开往上海。',source:repairs},
];

export function lastRecord(date: string, railway?: string) {
  const records = lifeEntries.filter(item => item.date <= date && (!railway || item.railway === railway));
  return records[records.length - 1];
}

// Cumulative documented repairs, independent of garrison changes and current traffic.
export function railwayProgress(date: string, railway: string) {
  const segments = new Set<string>();
  let bridge: 'pending'|'open'|undefined;
  for (const entry of lifeEntries) {
    if (entry.railway !== railway || entry.date > date || !entry.repair) continue;
    for (const id of entry.repair.segments) segments.add(id);
    bridge = entry.repair.bridge;
  }
  return {segments, bridge};
}

// Use the same source and visibility window as the underlying narrative.
export function lifePlan(entry:LifeEntry|PoliticalStep):CivicPlan|undefined{
  const kind='kind' in entry ? entry.kind==='handover'?'transition':'meeting'
    : entry.topic==='economy'?'finance':entry.repair?'transport':undefined;
  if(!kind)return;
  return {from:entry.date,until:'until' in entry?entry.until:entry.date,kind,source:entry.source,stop:false,
    fields:[{title:entry.title,body:entry.text,sites:[entry.region],effect:'badge'}]};
}
export function civicKind(event:HistoricalEvent):CivicKind|undefined{
  if(event.id==='evt_1948_gold_yuan_reform')return 'finance';
  if(['evt_1949_prc_foundation','evt_1949_kunming_uprising','evt_1949_chiang_retire'].includes(event.id))return 'transition';
  if(event.category==='conference')return 'meeting';
}
export function civicRecord(day:string,transport:boolean){
  const step=politicalStep(day);
  const entry=civicSnapshot(day) ?? (step?.kind==='handover'||(step?.kind==='talks'&&step.date>='1949-04-15') ? step : undefined)
    ?? (transport ? lifeEntries.find(e=>e.date===day && e.repair) : undefined);
  if(!entry)return;
  const plan=lifePlan(entry);
  return {entry,frame:plan && civicAt(plan,day)};
}

// A dated account is a snapshot, not evidence of a continuing flow.
export function economyRecord(date:string) {
  return lifeEntries.filter(item=>item.topic==='economy' && item.date<=date).pop();
}
export function civicLink(entry:LifeEntry|undefined, active:{id:string}[]) {
  return active.find(e=>e.id===entry?.eventId)?.id;
}

export function civicSnapshot(date: string) {
  return lifeEntries.find(item => item.date === date && item.topic);
}

const year45 = 'https://cpc.people.com.cn/GB/64162/64164/4416000.html';
const year49 = 'https://cpc.people.com.cn/GB/64162/64164/4416007.html';

export interface PoliticalStep extends LifeEntry {
  until: string;
  kind: 'talks'|'handover'|'seat';
}
export const politicalSteps: PoliticalStep[] = [
  {date:'1945-08-28',until:'1945-10-09',region:'chongqing',kind:'talks',title:'重庆谈判',source:year45,
    text:'中共代表团从延安飞抵重庆，国共双方就战后和平建国等问题展开谈判。'},
  {date:'1945-10-10',until:'1945-10-10',region:'chongqing',kind:'talks',title:'签署双十协定',source:year45,
    text:'双方签署会谈纪要。军队和解放区政权等问题仍有分歧。'},
  {date:'1949-01-21',until:'1949-01-21',region:'beiping',kind:'handover',title:'北平签订和平协议',source:year49,
    text:'双方达成和平解决北平问题的协议。城内守军仍在，城点归属保持原状。'},
  {date:'1949-01-22',until:'1949-01-30',region:'beiping',kind:'handover',title:'守军陆续出城',source:year49,
    text:'守军分批开出北平城，等候改编。地图保留交接中的城点状态。'},
  {date:'1949-01-31',until:'1949-01-31',region:'beiping',kind:'handover',title:'北平和平解放',source:year49,
    text:'解放军进驻北平，地图同步切换城点归属。'},
  {date:'1949-03-05',until:'1949-03-13',region:'xibaipo',kind:'seat',title:'七届二中全会',source:year49,
    text:'会议在西柏坡召开，讨论党的工作重心由乡村转向城市。'},
  {date:'1949-03-23',until:'1949-03-24',region:'xibaipo',kind:'seat',title:'中共中央离开西柏坡',source:year49,
    text:'中共中央及所属机构陆续启程前往北平。星标表示中央机关，虚线概括已行方向，途中位置为估算。'},
  {date:'1949-03-25',until:'1949-03-25',region:'beiping',kind:'seat',title:'中共中央迁至北平',source:year49,
    text:'中央机关迁至北平。这里显示的是机关驻地变化。'},
  {date:'1949-04-01',until:'1949-04-14',region:'beiping',kind:'talks',title:'北平和谈',source:year49,
    text:'南京方面代表团与中共代表团在北平展开和平谈判。'},
  {date:'1949-04-15',eventId:'evt_1949_beiping_talks',until:'1949-04-19',region:'beiping',kind:'talks',title:'提出最后修正案',source:year49,
    text:'中共代表团提出《国内和平协定（最后修正案）》，等待南京方面答复。'},
  {date:'1949-04-20',until:'1949-04-20',region:'nanjing',kind:'talks',title:'南京方面拒绝签署',source:year49,
    text:'南京方面拒绝接受最后修正案，和谈未能达成协议。'},
];
export const politicalStep = (date:string) => politicalSteps.find(s=>s.date<=date && date<=s.until);

// Interpolate only during the move. The arrival belongs to the next HQ stage.
export function seatTrail(hq: HqTimeline, date:string, fraction:number) {
  const move = hq.stages.find(s=>s.from==='1949-03-23');
  const arrival = hq.stages.find(s=>s.from==='1949-03-25')?.waypoints?.[0];
  if (!move?.waypoints || !arrival || date<move.from || date>arrival.date) return [];
  const frames = [...move.waypoints,arrival];
  const reached = frames.filter(w=>w.date<=date);
  const last = reached[reached.length-1], next = frames[reached.length];
  const points = reached.map(w=>w.lonLat);
  if (last && next && fraction>0) {
    const t = Math.min(1,fraction);
    const [x,y] = last.lonLat;
    points.push([x+(next.lonLat[0]-x)*t,y+(next.lonLat[1]-y)*t]);
  }
  return points;
}

const civicLabelMap: Record<string, string> = {
  evt_1945_double_tenth_agreement: '双十协定',
  evt_1945_north_east_strategy: '向北发展',
  evt_1946_central_self_defense_directive: '自卫战争指示',
  evt_1947_national_land_conference: '全国土地会议',
  evt_1948_chengnanzhuang_meeting: '城南庄会议',
  evt_1948_may_first_call: '五一口号',
  evt_1948_pla_reorganization: '军队整编',
  evt_1949_peace_talks_eight_points: '八项和平条件',
  evt_1949_cppcc_prep: '新政协筹备',
  evt_1949_cppcc_founding: '第一届政协',
  evt_1949_prc_foundation: '开国大典',
  evt_1949_common_program: '共同纲领',
};
const formatCivicLabel = (evt: HistoricalEvent) => {
  if (civicLabelMap[evt.id]) return civicLabelMap[evt.id];
  if (evt.milestoneLabel) return evt.milestoneLabel;
  const cleaned = evt.title
    .replace(/^(中共中央发布|中共中央发出|中共中央提出|中共中央|人民解放军总部|国民党)/, '')
    .replace(/[《》]/g, '')
    .trim();
  return cleaned.slice(0, 6);
};

export function civicMarkers(events: HistoricalEvent[], date: string) {
  const now = Date.parse(date);
  return events.flatMap(e => {
    if (!['conference','policy'].includes(e.category ?? '') ||
        e.id === 'evt_1947_central_shaanbei' || !e.regionIds?.length) return [];
    const step = politicalStep(date);
    if (e.id === 'evt_1949_beiping_talks' && date >= '1949-04-15') return [];
    if (e.id === 'evt_1949_7th_plenum' && date > '1949-03-13') return [];
    if (e.id === 'evt_1945_chongqing_talks' && date >= '1945-10-10') return [];
    const days = (now - Date.parse(e.date)) / 86400000;
    if (days>=0 && step && ['evt_1945_chongqing_talks','evt_1949_beiping_talks','evt_1949_7th_plenum'].includes(e.id)
        && (!e.endDate || date<=e.endDate)) return [{event:e,region:step.region,label:step.title}];
    const duration = e.endDate && e.endDate > e.date ? 14 : 4;
    if (!(days >= 0 && days <= duration) || (e.endDate && date > e.endDate)) return [];
    return [{event:e, region:e.regionIds[0], label:formatCivicLabel(e)}];
  });
}

export interface SupportPlan {
  eventId:string;
  title:string;
  outbound:string;
  inbound:string;
  source:string;
}
const supportPlans:SupportPlan[] = [
  {eventId:'evt_1948_huaihai_stub',title:'淮海支前',outbound:'粮食与弹药',inbound:'伤员后送',source:support},
];

export function supportFor(active:HistoricalEvent[], date:string) {
  return supportPlans.find(plan=>active.some(e=>e.id===plan.eventId &&
    date>=e.date && date<=(e.endDate ?? e.date)));
}
