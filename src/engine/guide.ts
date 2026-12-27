export interface GuideStop {
  date: string;
  region: string;
  compareRegions?: string[];
  crossingId?: string;
  battleStageId?: string;
  zoom: number;
  title: string;
  text: string;
  units: string[];
}

export interface CampaignGuideDef {
  eventId: string;
  title: string;
  stops: GuideStop[];
}

const east = 'hu_huaihai_huanye', central = 'hu_huaihai_zhongye';
const du = 'hu_huaihai_kmt_du', huang = 'hu_huaihai_kmt_12';

const huaihaiStops: GuideStop[] = [
  {date:'1948-11-06',region:'xuzhou',zoom:1,title:'先看徐州为什么重要',
   text:'从全国图找到徐州。南北向的津浦铁路与东西向的陇海铁路在这里交会，连接华东和中原。',units:[east,central]},
  {date:'1948-11-16',region:'suxian',zoom:2.3,title:'徐州南面的铁路联系',
   text:'中原野战军攻占宿县，切断徐州与蚌埠之间的联系。沿津浦铁路向北看，徐州城区仍由国民党军控制。',units:[central]},
  {date:'1948-11-22',region:'nianzhuang',zoom:5.8,title:'碾庄 · 徐州以东',
   text:'华东野战军在碾庄地区歼灭黄百韬兵团。留意徐州城点与外围的不同颜色，外围被围和部队入城相隔数日。',units:[east,'hu_huaihai_kmt_7']},
  {date:'1948-12-01',region:'xuzhou',zoom:3.4,title:'徐州易手',
   text:'国民党军主力撤离徐州，解放军先头部队进入城区。把视线转向西南，双堆集的战斗仍在进行。',units:[east,du]},
  {date:'1948-12-04',region:'suxian',compareRegions:['chenguanzhuang','shuangduiji'],zoom:3.8,title:'两处包围同时存在',
   text:'陈官庄在西北，双堆集在西南。杜聿明集团已被围，黄维兵团仍在双堆集。两处战场的行动相互配合。',units:[du,huang]},
  {date:'1948-12-15',region:'shuangduiji',zoom:6,title:'双堆集 · 黄维兵团',
   text:'中原野战军与华东野战军一部在双堆集歼灭黄维兵团。此时陈官庄方向仍以围困为主。',units:[central,huang]},
  {date:'1949-01-06',region:'chenguanzhuang',zoom:6,title:'陈官庄 · 从围困到总攻',
   text:'华东野战军对青龙集、陈官庄一带发起总攻。从形成包围到总攻已过一个多月，地图上的合围圈不代表每天都在强攻。',units:[east,du]},
  {date:'1949-01-10',region:'xuzhou',zoom:1,title:'回看长江以北',
   text:'杜聿明集团被歼，淮海战役结束。回看徐州，铁路之外还有小车和担架往返前后方。全战役共动员约 543 万支前民工。',units:[east,central]},
];

const liaoshenStops: GuideStop[] = [
  {date:'1948-09-12',region:'jinzhou',zoom:3.2,title:'北宁线与锦州',
   text:'沿北宁铁路从沈阳向西南看，锦州位于东北通往关内的铁路线上。东北野战军正向这一线展开，锦州仍由国民党军控制。',units:['ls_dongye','ls_kmt_fan']},
  {date:'1948-10-10',region:'tashan',zoom:6.8,title:'塔山阻援',
   text:'锦州西南的塔山一线拦住侯镜如东进兵团。阻援阵地和锦州攻坚是同一阶段里的两处战场。',units:['ls_dongye','ls_kmt_hou']},
  {date:'1948-10-14',region:'jinzhou',compareRegions:['jinzhou','tashan'],zoom:6.8,title:'锦州总攻与塔山阻援',
   text:'锦州方向开始总攻。向西南看，塔山的黄色双线标出阻援位置。两处行动同时进行，目标分别是攻城和拦截。',units:['ls_dongye','ls_kmt_hou','ls_kmt_fan']},
  {date:'1948-10-15',region:'jinzhou',zoom:4.2,title:'锦州解放',
   text:'10月15日攻克锦州，范汉杰集团被解决。东北国民党军经北宁线撤回关内的通道被封闭。',units:['ls_dongye','ls_kmt_fan']},
  {date:'1948-10-19',region:'changchun',zoom:3.6,title:'长春守军变化',
   text:'第60军已于10月17日起义，新7军于10月19日投诚。长春城点易手对照驻军记录，锦州解放另记10月15日。',units:['ls_cc_kmt_60','ls_cc_kmt_new7']},
  {date:'1948-10-26',region:'heishan',zoom:4.4,title:'辽西围歼',
   text:'东野主力回师辽西，在黑山、大虎山一线拦住并合围廖耀湘兵团。镜头落在黑山一带的示意战场。',units:['ls_dongye','ls_kmt_liao']},
  {date:'1948-11-02',region:'shenyang',zoom:3.4,title:'沈阳与东北收束',
   text:'11月2日解放沈阳，东北全境解放。回看锦州、长春和辽西，三处战果并不发生在同一天。',units:['ls_dongye']},
];

const pingjinStops: GuideStop[] = [
  {date:'1948-11-29',region:'xinbaoan',zoom:3.6,title:'入关与分割',
   text:'从北平沿平绥铁路向西，经过新保安到张家口。华北野战军在西线展开行动，东北野战军正陆续入关。',units:['pj_huabei','ls_dongye','pj_kmt_35']},
  {date:'1948-12-22',region:'xinbaoan',zoom:5.2,title:'新保安',
   text:'12月22日新保安战斗结束，第35军被歼。再向西看，张家口的战斗仍在继续。',units:['pj_huabei','pj_kmt_35']},
  {date:'1948-12-24',region:'zhangjiakou',zoom:4.2,title:'张家口',
   text:'12月24日解放张家口，第11兵团主力被解决，平绥线西段被切断。',units:['pj_huabei','pj_kmt_11']},
  {date:'1949-01-15',region:'tianjin',zoom:4.4,title:'天津攻坚',
   text:'东野主力合围天津，1月15日解放该城。天津警备司令部是这一阶段的守备目标。',units:['ls_dongye','pj_kmt_tj']},
  {date:'1949-01-17',region:'tanggu',zoom:5,title:'塘沽海口',
   text:'天津解放后，塘沽守军从港口海撤，解放军接收塘沽。海上通道被切断后，北平更难从海上出走。',units:['ls_dongye','pj_kmt_tanggu']},
  {date:'1949-01-21',region:'beiping',zoom:3.8,title:'北平和平协议',
   text:'1月21日双方签署和平解决北平问题的协议。协议签字和部队入城不是同一天。',units:['ls_dongye','pj_huabei','pj_kmt_fu']},
  {date:'1949-01-22',region:'beiping',zoom:3.8,title:'守军陆续出城',
   text:'北平守军开始分批出城，等候改编。对比城市控制点与部队状态，签署协议后，城点仍保持原来的颜色。',units:['pj_kmt_fu','pj_huabei']},
  {date:'1949-01-31',region:'beiping',zoom:3.4,title:'进驻北平',
   text:'1月31日解放军进驻北平，平津战役结束。回看新保安、张家口、天津和塘沽，各节点按各自日期生效。',units:['ls_dongye','pj_huabei']},
];

const crossingStops: GuideStop[] = [
  {date:'1949-04-20',region:'nanjing',crossingId:'cp_mid',zoom:4.8,title:'中集团先渡长江',
   text:'4月20日晚，第三野战军中集团率先渡江。沿长江看，涟漪标出渡江的大致江段，南京城点仍由国民党军控制。',units:['dj_3ye']},
  {date:'1949-04-21',region:'nanjing',crossingId:'cp_mid',zoom:3.4,title:'东、西两翼跟进',
   text:'21日，东、西集团也开始渡江。对照昨天的地图，安庆方向和江阴方向各多了一处标记。三处涟漪概括三路行动，实际渡江地点更多。',units:['dj_2ye','dj_3ye']},
  {date:'1949-04-23',region:'nanjing',zoom:3.6,title:'南京解放',
   text:'4月23日，解放军进入南京。对照20日晚开始的渡江行动，突破江防和控制南京相隔了几天。',units:['dj_2ye','dj_3ye']},
  {date:'1949-05-17',region:'wuhan',zoom:3.4,title:'武汉方向',
   text:'第四野战军沿平汉线南下，5月16日解放汉口，5月17日解放武昌与汉阳。武汉方向由第四野战军南下。',units:['dj_4ye']},
  {date:'1949-05-27',region:'shanghai',zoom:3.8,title:'上海解放',
   text:'第三野战军主力在上海外围作战，5月27日上海全部解放。市区设施被作为作战约束来看待。',units:['dj_3ye','sh_3ye_pincer']},
  {date:'1949-06-01',region:'shanghai',battleStageId:'stage_dj_chongming_baozhen',zoom:6,title:'长江口的堡镇',
   text:'上海市区的战斗已经结束，长江口的行动还在继续。6月1日，解放军进入崇明岛南岸的堡镇。',units:['dj_3ye_25_75']},
  {date:'1949-06-02',region:'shanghai',battleStageId:'stage_dj_chongming_qiaozhen',zoom:6,title:'从堡镇到崇明县城',
   text:'从昨天的堡镇向西看，今天的标记落在县城桥镇。6月2日，县城守军缴械，崇明全岛解放，渡江战役结束。',units:['dj_3ye_25_75']},
];

const leapStops: GuideStop[] = [
  {date:'1947-06-30',region:'handan',crossingId:'cp_yellow_river_lxn_1947',zoom:1,title:'从黄河找南进起点',
   text:'晋冀鲁豫野战军主力渡过黄河，鲁西南战役展开。先看黄河与鲁西南的相对位置，渡口标记表示渡河区域。',units:['lxn_cpc_ld']},
  {date:'1947-08-07',region:'dabieshan',compareRegions:['handan','dabieshan'],zoom:2,title:'邯郸至大别山的南北跨度',
   text:'刘邓大军从鲁西南分路南进。图中把多路行动合成一条主力行程，不能由虚线推断各路部队的每日位置。',units:['unit_liu_deng']},
  {date:'1947-08-23',region:'dabieshan',crossingId:'cp_ruhe_1947',zoom:4.6,title:'汝河与追堵方向',
   text:'南进部队面临追堵，前方又有河流阻隔。沿主力行程看渡口，就能理解为什么能否及时渡河会影响后续机动。渡口符号只标示行动区域。',units:['unit_liu_deng','unit_kmt_central']},
  {date:'1947-08-27',region:'dabieshan',zoom:3,title:'沿轨迹回看淮河',
   text:'主力渡过淮河，进入大别山区。从南端回看已经走过的路线，留意黄河、汝河、淮河几处行动节点。',units:['unit_liu_deng']},
  {date:'1947-09-25',region:'dabieshan',zoom:1,title:'回看战略位置的变化',
   text:'从黄河渡口到大别山区，主力的活动范围从鲁西南向南延伸到鄂豫皖交界。进入山区与控制沿途全部城镇是两件事，地图分别记录行军和城点归属。',units:[]},
];

const mountainStops: GuideStop[] = [
  {date:'1947-05-13',region:'menglianggu',zoom:1,title:'在鲁中找到孟良崮',
   text:'先看济南和徐州之间的鲁中山区。华东野战军与国民党军在这里交战，接下来关注整编第74师与周边部队的相对位置。',units:['cpc_huanye_1947']},
  {date:'1947-05-14',region:'menglianggu',zoom:2.8,title:'辨认双方主力',
   text:'缩小观察范围，区分整编第74师和外围部队。图中部队标记用于识别参战关系，不能据此判断山头的实际控制范围。',units:['kmt_74_div']},
  {date:'1947-05-15',region:'menglianggu',zoom:5.4,title:'看合围圈内外',
   text:'整编第74师被围在孟良崮。圈内外的分隔说明它与外围部队的联系受到阻断，弧线没有标出各团的具体阵地。',units:['kmt_74_div','mlg_6col_cutoff']},
  {date:'1947-05-16',region:'menglianggu',zoom:4.2,title:'对照合围和总攻',
   text:'华东野战军发起总攻，整编第74师被歼。回看前一站，包围先限制了被围部队与外围的联系，攻山作战才决定了战果。',units:['cpc_huanye_1947']},
];

export const GUIDES: CampaignGuideDef[] = [
  { eventId: 'evt_1948_huaihai_stub', title: '淮海战役', stops: huaihaiStops },
  { eventId: 'evt_1948_liaoshen', title: '辽沈战役', stops: liaoshenStops },
  { eventId: 'evt_1948_pingjin', title: '平津战役', stops: pingjinStops },
  { eventId: 'evt_1949_crossing', title: '渡江战役', stops: crossingStops },
  { eventId: 'evt_1947_dabieshan_leap', title: '千里跃进大别山', stops: leapStops },
  { eventId: 'evt_1947_menglianggu', title: '孟良崮战役', stops: mountainStops },
];

export const guideEvent = 'evt_1948_huaihai_stub';
export const stops: GuideStop[] = huaihaiStops;

export function getGuide(eventId: string | null | undefined): CampaignGuideDef {
  return GUIDES.find((item) => item.eventId === eventId) ?? GUIDES[0];
}

export function stopIndex(date: string, guideStops: GuideStop[] = stops) {
  return guideStops.reduce((last, stop, i) => date >= stop.date ? i : last, 0);
}

export function guideNext(date: string, proposed: string, guideStops: GuideStop[] = stops) {
  const next = guideStops.find((s) => s.date > date);
  return next && proposed > next.date ? next.date : proposed;
}
