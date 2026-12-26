const repairs = 'https://www.zgjtqx.org.cn/detail/27224.html';
const support = 'https://dangshi.people.com.cn/n1/2022/0131/c436975-32344212.html';

export interface LifeEntry {
  date: string;
  region: string;
  title: string;
  text: string;
  source: string;
  railway?: string;
  repair?: { segments: string[]; bridge: 'pending'|'open' };
}

export const lifeEntries: LifeEntry[] = [
  {date:'1948-08-19', region:'shanghai', title:'上海 · 换币与限价',
   text:'金圆券取代法币。居民被要求限期交兑金银和外汇，商店要按限价出售商品。地图标出政策涉及的部分城市，经济指数仅作示意。',
   source:'https://paper.people.com.cn/hqrw/html/2012-07/26/content_1095406.htm?div=-1'},
  {date:'1948-11-06', region:'xuzhou', title:'淮海 · 双向运输',
   text:'从徐州周边看战场。支前队伍用小车、担架和船只往返，向前线送粮食、弹药，回程把伤病员送往后方。徐州是读图参照点。',
   source:support},
  {date:'1948-11-16', region:'suxian', railway:'rail_jinpu', title:'宿县 · 军事联系中断',
   text:'宿县易手，国民党军在徐州和蚌埠之间的联系被切断。仅凭这一记录，不能判断津浦线各段是否仍有列车运行。',
   source:'https://cpc.people.com.cn/GB/64162/64164/4416006.html'},
  {date:'1949-01-10', region:'xuzhou', title:'淮海 · 支前总量',
   text:'淮海战役结束。全战役累计动员约 543 万支前民工，使用约 20.6 万副担架。这是整个战役的统计，不能当作徐州当天的人数。',
   source:support},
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
