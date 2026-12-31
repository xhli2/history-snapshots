import type {LonLat} from '../types/schema';

export const places={
  上海:[121.48,31.23],武汉:[114.3,30.59],重庆:[106.55,29.56],
  长沙:[112.94,28.23],沅陵:[110.4,28.45],昆明:[102.71,25.04],
  下关:[100.23,25.59],惠通桥:[98.89,24.74],龙陵:[98.69,24.59],
  畹町:[98.08,24.08],腊戍:[97.75,22.93]
} satisfies Record<string,LonLat>;
export type Place=keyof typeof places;
export const sources={
  factory:['重庆地方档案 · 渝鑫钢铁厂','https://jda.cq.gov.cn/web/article/web/content_1464209031784648704.html'],
  depart:['西南联大博物馆 · 长沙临时大学','https://bwg.ynnu.edu.cn/info/1029/1164.htm'],
  letter:['云南师大 · 闻一多家信','https://www.ynnu.edu.cn/info/1067/10505.htm'],
  arrival:['西南联大博物馆 · 西迁行程','https://bwg.ynnu.edu.cn/info/1029/1173.htm'],
  road:['云南档案 · 筑路','https://www.ynxc.gov.cn/html/2025/ztxc_0819/3029122.html'],
  archive:['国家档案局 · 南侨机工（PDF）','https://www.saac.gov.cn/mowcn/cn/c100513/202104/77d37779d7534cdd8e7f2ff73bf05ed9/files/882996d668c84e30a8c56bf79e1849ee.pdf#page=4'],
  bridge:['云南档案 · 惠通桥','https://www.ynxc.gov.cn/html/2025/ztxc_0820/3029169.html'],
  supply:['最高检 · 滇缅公路与史迪威公路','https://www.spp.gov.cn/zdgz/202507/t20250715_701234.shtml'],
  class:['南开大学 · 联大开课','https://news.nankai.edu.cn/zhxw/system/2007/04/04/000005672.shtml'],
  through:['云南档案 · 滇缅公路贯通','https://www.ynxc.gov.cn/html/2025/focus_0903/3029481.html']
};
export const tracks={factory:'工厂内迁',school:'高校西迁',road:'国际通道'};
export type Track=keyof typeof tracks;
type Entry={
  date:string;track:Track;at:Place;title:string;text:string;
  source:keyof typeof sources;
  road?:'open'|'embargo'|'reopen'|'cut';
};
export const stops:Entry[]=[
  {date:'1937-08-28',track:'factory',at:'上海',title:'大鑫钢铁厂设备离沪',text:'厂方把冶炼设备分批转移到上海法租界，再伪装后经苏州河运出。这里跟踪的是设备，工人的行程未必完全相同。',source:'factory'},
  {date:'1937-09-16',track:'factory',at:'武汉',title:'设备抵达武汉',text:'机器运到武汉，厂方准备重建。设备抵达只说明完成了一段运输，尚不能据此判定已开炉。',source:'factory'},
  {date:'1937-12-27',track:'factory',at:'武汉',title:'设备再次启运',text:'南京沦陷后武汉形势趋紧，厂方决定继续向重庆转移。民生公司协助运输。',source:'factory'},
  {date:'1938-02-09',track:'factory',at:'重庆',title:'设备抵达重庆',text:'大鑫钢铁厂的设备抵渝。厂方随后选定土湾重建，运输、安装和恢复生产各有时间。',source:'factory'},
  {date:'1938-02-20',track:'school',at:'长沙',title:'湘黔滇旅行团离开长沙',text:'长沙临时大学师生分路西迁。这里跟随湘黔滇旅行团，途中结合水路、车行和徒步，不代表全校师生的路线。',source:'depart'},
  {date:'1938-03-06',track:'school',at:'沅陵',title:'风雨中走到沅陵',text:'旅行团在风雨中步行到沅陵，夜宿辰阳驿。随行的闻一多在家信中记下了这一路的艰辛。',source:'letter'},
  {date:'1938-04-28',track:'school',at:'昆明',title:'旅行团抵达昆明',text:'历时六十八天，旅行团抵达昆明。图上只列有日期依据的几个地点，沿途经过贵州等地。',source:'arrival'},
  {date:'1938-05-04',track:'school',at:'昆明',title:'西南联大开课',text:'长沙临时大学迁滇后改称国立西南联合大学。开课与旅行团抵达相隔六天，分别记录。',source:'class'},
  {date:'1938-08',track:'road',at:'畹町',road:'open',title:'滇缅公路贯通',text:'昆明至下关已有土路，西段从下关向畹町延伸，出境接往缅甸腊戍。这里按八月底贯通记，工程贯通与大规模运输分开看。',source:'through'},
  {date:'1938-09',track:'factory',at:'重庆',title:'大鑫渝厂更名',text:'迁渝后，厂方与民生公司合作成立大鑫钢铁渝厂股份有限公司。本月更名为渝鑫钢铁厂股份有限公司。',source:'factory'},
  {date:'1938',track:'factory',at:'重庆',title:'渝鑫已有生产记录',text:'档案资料记载，渝鑫在这一时期为军工企业生产弹体等产品。仅能确认当年已有生产记录，首次复工日期待考。',source:'factory'},
  {date:'1940-07',track:'road',at:'畹町',road:'embargo',title:'跨境运输受阻',text:'英国与日本签订协定，关闭滇缅公路。南侨机工仍将国内转运站的存货送往昆明、重庆等地。跨境受阻不等于境内各段停运。',source:'archive'},
  {date:'1940-10-18',track:'road',at:'畹町',road:'reopen',title:'滇缅公路重新开放',text:'跨境通道恢复，南侨机工再度投入抢运。光带方向从缅甸一侧指向昆明，示意物资入境方向。',source:'archive'},
  {date:'1942-05-05',track:'road',at:'惠通桥',road:'cut',title:'惠通桥被炸断',text:'日军逼近怒江西岸，守桥工兵炸断惠通桥，滇缅公路运输中断。标记落在断桥附近，不能据此判断其他路段的损毁程度。',source:'bridge'}
];
export const roadSites:Place[]=['腊戍','畹町','龙陵','惠通桥','下关','昆明'];
export const dates=stops.map(({date})=>date.length===4?date+'-12-31':date.length===7?new Date(Date.UTC(+date.slice(0,4),+date.slice(5),0)).toISOString().slice(0,10):date);
export function indexAt(date:string){
  const exact=stops.findIndex(s=>s.date===date);
  if(exact!==-1)return exact;
  if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return 0;
  return Math.max(0,dates.filter(d=>d<=date).length-1);
}
