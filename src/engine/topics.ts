import { lifeEntries, politicalSteps, type LifeEntry } from './life';
import type { HistoricalEvent } from '../types/schema';

// Event dates live in the event catalogue. Date-only keys refer to dated
// observations, never to a range projected across subsequent days.
type Step = [key:string,label:string,why:string];
const chapters: [string,Step[]][] = [
  ['谈判与政治协商',[
    ['evt_1945_chongqing_talks','重庆谈判','抗战结束后，国家如何走向和平成为谈判议题。'],
    ['evt_1945_double_tenth_agreement','双十协定','谈判形成书面纪要，协议如何落实仍需观察。'],
    ['evt_1946_armistice','停战协定与停战令','把和平意向同停止军事冲突的具体安排对照阅读。'],
    ['evt_1946_pcc','政治协商会议','停战之外，各方还需协商政治安排。'],
    ['evt_1949_peace_talks_eight_points','和谈八项条件','与此前谈判相比，这次和谈提出了哪些条件？'],
    ['evt_1949_beiping_talks','北平和谈','条件进入具体协商，注意谈判地点与各方决策地点。'],
    ['1949-04-20','南京方面拒绝签署','和谈未能达成协议，再看同日长江沿线的军事行动。'],
    ['evt_1949_crossing','渡江战役','从谈判桌转向渡口，观察长江防线与交通节点。']
  ]],
  ['土地政策与乡村',[
    ['evt_1946_may4_directive','五四指示','土地政策开始调整，先看指示针对的土地问题。'],
    ['evt_1947_national_land_conference','全国土地会议','各地实践中的土地分配问题进入集中讨论。'],
    ['evt_1947_land_reform_law','中国土地法大纲','从政策讨论走向公布实施，各地落实进度不能由公布日期推断。']
  ]],
  ['货币与日常生活',[
    ['evt_1948_gold_yuan_reform','金圆券改革','通胀压力下，换币和限价如何影响城市生活？'],
    ['1948-08-19','上海换币与限价','从政策发布地转到上海，查看居民面对的兑换要求。'],
    ['1948-09-30','原定交兑期限','对照最初的规定，区分政策期限和实际物价变化。']
  ]],
  ['淮海支前与铁路',[
    ['evt_1948_jinan','济南战役','沿津浦线向南看，济南、徐州与蚌埠如何连接？'],
    ['evt_1948_huaihai_stub','淮海战役','徐州处在铁路交会处，补给如何抵达不同战场？'],
    ['1948-11-06','物资与伤员','前送物资和后送伤员需要双向运输。'],
    ['1948-11-16','宿县与津浦线','宿县的位置解释了徐州与蚌埠之间军事联系的重要性。'],
    ['1949-01-10','支前总量','回看整个战役，区分累计动员与单日人数。'],
    ['1949-03-24','津浦北段','北段修通后，南下列车仍受淮河阻隔。'],
    ['1949-05-17','津浦南段','两段分别通车，跨河运输还取决于桥梁。'],
    ['1949-07-01','淮河大桥','从粮食和煤炭运输看铁路贯通对城市供应的意义。']
  ]],
  ['城市接管',[
    ['evt_1948_pingjin','平津战役','观察北平、天津和出海通道之间的关系。'],
    ['1949-01-21','北平协议','协议签署和城防交接需要分开观察。'],
    ['1949-01-22','守军出城','从城内到城外，交接分步骤进行。'],
    ['1949-01-31','北平交接','对照协议日期，查看地图何时改变驻控。'],
    ['evt_1949_changsha_peace','长沙','比较通电和接管这两个不同的时间点。']
  ]],
  ['筹备与建国',[
    ['evt_1949_7th_plenum','七届二中全会','工作重心转向城市，接管和治理成为新课题。'],
    ['evt_1949_cppcc_prep','新政协筹备会','在北平筹备政治协商会议，讨论建立新政权的安排。'],
    ['evt_1949_cppcc_founding','政协第一届全体会议','筹备之后，各方代表进入正式协商。'],
    ['evt_1949_common_program','共同纲领','阅读协商形成的制度文件，了解它的作用。'],
    ['evt_1949_prc_foundation','开国大典','对照前面的筹备和会议，区分制度准备与成立典礼。']
  ]]
];

export type TopicStep={date:string;label:string;why:string;event?:HistoricalEvent;entry?:LifeEntry};
export function topicsAt(events:HistoricalEvent[],date:string) {
  return chapters.flatMap(([title,steps])=>{
    const visible:TopicStep[]=[];
    for(const [key,label,why] of steps) {
      const event=events.find(e=>e.id===key);
      const entry=event ? undefined : [...lifeEntries,...politicalSteps].find(item=>item.date===key);
      const day=event?.date ?? entry?.date;
      if(day && day<=date) visible.push({date:day,label,why,event,entry});
    }
    return visible.length ? [{title,steps:visible}] : [];
  });
}
