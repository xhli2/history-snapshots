import type {CivicPlan,InstitutionChange} from '../engine/civic';
import raw from './coastLand.geojson?raw';
import {createEra} from '../engine/era';
import {createHistory} from '../engine/historicalContext';
import {createControl} from '../engine/control';
import type {HistoryDataset,LonLat,Region,HistoricalEvent} from '../types/schema';

const sources={
  baseLoss:['山东省志 · 捻军战事','https://shandong-chorography.org/database/a/section/17/article/385/'],
  zhang:['五河县志资料 · 张乐行','https://www.wuhe.gov.cn/bdgk/dqgk/whrw/whzg/80800211.html'],
  breach:['济阳区志 · 铜瓦厢决口与秋灾','https://www.jiyang.gov.cn/col16645/art/2017/art_16645_919757.html'],
  oldRiver:['淮安政协文史 · 黄河夺淮与北徙','https://zx.huaian.gov.cn/col/14069_277241/art/m/17119008/1714288500494dlZ5lWhk.html'],
  riverTurn:['泰安市水利局 · 黄河水利史','https://slj.taian.gov.cn/art/2024/12/25/art_354138_10297010.html'],
  lijin:['《中国大百科全书》· 厘金','https://szzy.7lue.cn/read/fd49474ea4b458f2d0c9cc879fd1d534/e9fe1586b4dee31a3bddfc233bec8d1c.md'],
  taxHistory:['北京大学财经法研究中心 · 清末民初税制转型','https://www.finlaw.pku.edu.cn/jrfy/gk/2020/2020zd104j/37finlaw521840.htm'],
  rural:['《中国近代战争史》· 捻军的兴起','https://szzy.7lue.cn/read/a182ac0da58b44a762c75af3a10d7f91/1f6ea065d2dfd93f9170f6dc0a4de0d5.md'],
  villages:['《中国近代战争史》· 雉河集会盟','https://szzy.7lue.cn/read/a182ac0da58b44a762c75af3a10d7f91/68ab76e6b2a3a4e2dec6a211501e460d.md'],
  nian:['《中国近代史》· 太平军余部与捻军','https://szzy.7lue.cn/read/e361f4f92830aef9396068a7eef3d4b0/63e5852c07b6993ba449458233bc94e9.md'],
  cavalry:['密云区政府 · 僧格林沁与高楼寨之战','https://www.bjmy.gov.cn/stmy/zjmy/lsrw/202404/t20240425_415112.html'],
  barriers:['《中国近代战争史》· 西捻军与河防','https://szzy.7lue.cn/read/a182ac0da58b44a762c75af3a10d7f91/900ecfac2d76683e2b466bded4bcd7df.md'],
  huaiArmy:['《中国通史》· 李鸿章与淮军','https://szzy.7lue.cn/read/29da71229b2ec3c409269745e15bcb8e/be478d6e408ec38169a0075fb17e197e.md'],
  shandong:['山东省志 · 同治年间大事记','https://shandong-chorography.org/database/a/section/2/article/4/'],
  shipping:['中山人文社科网 · 香山人与近代工商业','https://www.zsskl.gov.cn/Article/view/cateid/266/id/14933.html'],
  village:['文史广东 · 陈启沅与继昌隆','https://www.gdwsw.gov.cn/wsgdsdjy/content/post_30311.html'],
  militia:['湖南省文史研究馆 · 团练与湘军','https://css.hunan.gov.cn/css/tslm/hxws/wssy/201904/hxwhyj_24gdfmn/202308/t20230802_29452131.html'],
  origins:['安徽新华学院 · 太平天国的背景与主张','https://mkszyxy.axhu.edu.cn/contents/3409/2019188755.html'],
  reform:['刘晨 · 《资政新篇》新解读（PDF）','https://fh.pku.edu.cn/docs/2023-01/20230112203321726618.pdf'],
  localPower:['地方督抚与军饷研究（PDF）','https://tsjyb.jsbc.edu.cn/_upload/article/files/75/69/7346c62b453cbd4126bdc45fd5a0/862f785a-70ef-4eea-8fad-5c06a0b10f22.pdf#page=2'],
  migration:['张金林 · 江南战乱与人口迁移（PDF）','https://www.ims.sdu.edu.cn/__local/4/ED/15/AE09C342500B41A29F88FB0369C_1ED8D69D_1D5B85.pdf#page=3'],
  defence:['福州档案 · 船政选址与海防','https://daj.fuzhou.gov.cn/zz/wszt/tslm/shqw/202403/t20240327_4799394.htm'],
  steel:['湖北省文旅厅 · 铁路与炼铁','https://wlt.hubei.gov.cn/bmdt/mtjj/202208/t20220823_4276216.shtml'],
  supervision:['湖北省政府 · 汉阳铁厂经营沿革','https://www.hubei.gov.cn/jmct/dajm/202310/t20231010_4882735.shtml'],
  foreignRail:['上海市民政局 · 怡和与吴淞铁路','https://mzj.sh.gov.cn/lnb-wsws/20220228/be5fc5a69c264683bed4d05447adc92f.html'],
  manufacturing:['《马关条约》第六款 · 录文','https://zh.wikisource.org/zh-hans/马关条约'],
  jiangnan:['苏州市地方志 · 太平天国在苏州','https://dfzb.suzhou.gov.cn/dfzb/xfz/201001/fbe62a06d5374555bcc4d9b1768ca956.shtml'],
  zhongwang:['《人民日报》1961 年 12 月 10 日 · 忠王府（转录）','https://zh.wikisource.org/zh/人民日報/1961/12/10'],
  siegeCity:['《中国近代史》· 太平天国的败亡','https://szzy.7lue.cn/read/959eeaa96f97f3229a0a3141011f7c30/825d6f6b7ee5130c233633895d01804f.md'],
  border:['盐田档案 · 中俄北京条约','https://www.yantian.gov.cn/ytdayszxxw/lsjt/content/post_11734550.html'],
  borderText:['北京大学 · 中俄北京条约录文','https://www.russiancenter.pku.edu.cn/yjcg/kywj/50110russiancenter257940.html'],
  county:['上海社科院 · 县城与文庙','https://www.sass.org.cn/2024/0909/c1201a573174/page.htm'],
  breakout:['人大清史所 · 小刀会与外军干预','https://iqh.ruc.edu.cn/old/jsmmhsymjjpyj/mmzjymmhs/59181d810499485db60a4b84fb7a0a37.htm'],
  armies:['文史广东 · 湘军与淮军','https://www.gdwsw.gov.cn/shsy/content/post_21995.html'],
  strategy:['中国文化研究院 · 清军沿江战略','https://chiculture.org.hk/sc/photo-story/1189'],
  jiujiang:['北京文博 · 九江战事考证（PDF）','https://wwj.beijing.gov.cn/bjww/resource/cms/article/bjww_362762/743728617/2025081116370297647.pdf#page=131'],
  tradeRiver:['九江市政府驻深办 · 九江开埠','https://szfzsb.jiujiang.gov.cn/ftrq_233/jjts/202301/t20230116_5912533.html'],
  suzhou:['苏州工业园区档案 · 苏州围城','https://www.sipac.gov.cn/szdaglzx/yqfzktzz/202102/b9e0dd014ef242a0b8de7c9f0e5a37c3.shtml'],
  tientsin:['《中英天津条约》第十款 · 录文','https://zh.wikisource.org/zh/中英天津條約'],
  peking:['《中英北京条约》第四、六款 · 录文','https://zh.wikisource.org/zh-hans/中英北京條約'],
  exchange:['欧阳哲生 · 庚申之变','https://www.aisixiang.com/data/136512.html'],
  changsha:['福州市政协 · 长沙战事','https://zx.fuzhou.gov.cn/zz/ywjx/ywjx/202509/t20250915_5078203.htm'],
  anqing:['湖南省纪委监委 · 湘军与安庆','https://www.sxfj.gov.cn/gong_zuo_dong_tai/yao_wen/10978204.shtml'],
  siege:['湖南省纪委监委 · 胡林翼与安庆围攻','https://www.sxfj.gov.cn/gong_zuo_dong_tai/tu_pian_xin_wen/10982052.shtml'],
  rise:['广州市越秀区 · 洪秀全生平','https://www.beijinglu.yuexiu.gov.cn/bjl/sj_bjl/lydl_bjl_sj/ls_bjl_sj/gfrw_bjl_sj/20181120/detail-210007.shtml'],
  capital:['南京党史资料 · 金田起义与定都天京（PDF）','https://dsb.nanjing.gov.cn/gzdt/202004/P020200430463977316134.pdf#page=12'],
  riverMarch:['无锡市司法局 · 晚清地方史料','https://wxsfj.wuxi.gov.cn/wxpf/doc/2022/02/15/3600050.shtml'],
  west:['北京大学 · 西征与长江中游','https://www.bimba.pku.edu.cn/dpsbs/xzsq/dsgd/442552.htm'],
  fall:['盐田档案史志 · 天京陷落','https://www.yantian.gov.cn/ytdayszxxw/lsjt/content/post_11735461.html'],
  second:['益阳市民政局 · 第二次鸦片战争','https://www.yiyang.gov.cn/mzj/2248/38591/content_1850389.html'],
  cityWar:['中山大学 · 广州城战事','https://www.sysu.edu.cn/news/info/2171/624051.htm'],
  fort:['天津历史资料 · 大沽口炮台','https://www.tjjw.gov.cn/lswh/2020/05/02/detail_2020050233636.html'],
  agreements:['第二次鸦片战争与条约签订（PDF）','https://sz.ncbcjxau.edu.cn/uploadfile/3/Attachment/d268921652.pdf#page=3'],
  silk:['上海社科院 · 冯志阳《由丝茶贸易看近代上海》','https://www.sass.org.cn/2025/0408/c1201a577322/page.htm'],
  extension:['上海青浦区委党史研究室 · 青浦教案与租界扩展','https://www.shqp.gov.cn/qszb/hsyj/20241213/1221814.html'],
  canton:['国立公共资讯图书馆 · 广州入城交涉背景','https://edata.nlpi.edu.tw/CNH/event/event.aspx?ID=0000795'],
  press:['上海通志 · 新闻出版（PDF）','https://www.shanghai.gov.cn/shanghai/newshanghai/%E4%B8%8A%E6%B5%B7%E9%80%9A%E5%BF%97.pdf#page=435'],
  almanac:['文汇报 · 上海早期报刊与年鉴','https://www.chinawriter.com.cn/n1/2019/1108/c419387-31443860.html'],
  ore:['湖北省文旅厅 · 大冶铁矿与汉阳铁厂','https://wlt.hubei.gov.cn/bmdt/xydt/202008/t20200803_2730162.shtml'],
  furnace:['黄石市经信局 · 汉阳铁厂用矿','https://jxw.huangshi.gov.cn/xwdt/gzdt/202509/t20250924_1263955.html'],
  shimonoseki:['外交部 · 马关条约签订','https://www.fmprc.gov.cn/diaoyudao/chn/flfg/gjty/201510/t20151009_8560614.htm'],
  clauses:['黄埔军校同学会 · 马关条约第四款','https://www.huangpu.org.cn/stzl/wxzl/lswx/201209/t20120912_3072225.html'],
  bank:['上海市民政局 · 中国通商银行','https://mzj.sh.gov.cn/lnb-wsws/20220606/5cd30b9e03a24457a3ace82866dac733.html'],
  steam:['香港中联办 · 伊敦轮首航','https://www.locpg.gov.cn/jsdt/2024-11/25/c_1212407943.htm'],
  rail:['上海宝山文旅局 · 吴淞铁路','https://xxgk.shbsq.gov.cn/article.html?infoid=887606d3-3dd7-4186-a24e-bc54f4125816'],
  firstRail:['上海红色文化资源信息平台 · 上海至江湾','https://cmp.whlyj.sh.gov.cn/CMP/tpr_view.ac?id=a9b7cb8d6a414d12bef8cc8acd85bc84'],
  buyback:['上观新闻 · 吴淞铁路赎回','https://export.shobserver.com/toutiao/html/506144.html'],
  wire:['常州史志 · 津沪电报线','https://fzg.changzhou.gov.cn/html/fzg/2016/NPHHOFQI_0624/30756.html'],
  land:['Natural Earth · 自然陆地轮廓','https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/'],
  customs:['上海口岸 · 近代上海海关','https://kab.sww.sh.gov.cn/xxgk/003006/003006004/20180813/b97efec8-1862-4836-b676-68fa6cee4ad1.html'],
  office:['鹿城方志 · 江海关办公（PDF）','https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web2634/site/attach/0/838470b32ce04a7ebf088b5c6f41dfea.pdf#page=103'],
  yard:['福州市方志委 · 船政创办经过','https://www.fuzhou.gov.cn/zgfzzt/zjrc/mdfc/lswh/201809/t20180928_2624963.htm'],
  school:['马尾区政府 · 学堂校址','https://www.mawei.gov.cn/xjwz/zjmw/rwls/202508/t20250806_5058367.htm'],
  launch:['福州档案 · 福建水师与船政轮船','https://daj.fuzhou.gov.cn/zz/wszt/tslm/shqw/202306/t20230621_4624716.htm'],
  classes:['中国边疆通史 · 学堂开学（PDF）','https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web2476/site/attach/0/%E4%B8%AD%E5%9B%BD%E8%BE%B9%E7%96%86%E9%80%9A%E5%8F%B2%E4%B8%9B%E4%B9%A6%C2%B7%E4%B8%AD%E5%9B%BD%E6%B5%B7%E7%96%86%E9%80%9A%E5%8F%B2.pdf#page=498'],
  study:['人大清史所 · 五口开埠考证','https://iqh.ruc.edu.cn/old/qdjjsyj/jjs_ztyj/dwmy/fd35f01bd03140d2b6e4ee1792407ea2.htm'],
  tariff:['清史研究 · 开关与税则（PDF）','https://qsyj.ruc.edu.cn/CN/article/downloadArticleFile.do?attachType=PDF&id=2137#page=6'],
  fuzhou:['福州市政协 · 福州开埠','https://zx.fuzhou.gov.cn/zz/gzwh/wszlhxxxcwyh/ttyw_2213/202505/t20250514_5018624.htm'],
  shanghai:['外交部 · 上海开埠与租地章程','https://www.fmprc.gov.cn/web/ziliao_674904/historytoday_674971/200311/t20031129_7949215.shtml'],
  rules:['盐田区档案馆 · 五口通商章程','https://www.yantian.gov.cn/ytdayszxxw/lsjt/content/post_11735578.html'],
  xiamen:['福建省政府 · 厦门开市','https://fj.gov.cn/xwdt/mszx/202504/t20250418_6902042.htm'],
  ningbo:['温州市科协 · 宁波开关','https://wzast.wenzhou.gov.cn/art/2024/5/28/art_1340939_58919699.html'],
  estuary:['镇海区 · 甬江口区位参考','https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web3506/site/attach/0/217c11c1ace14f43a47cba1114fd87e7.pdf#page=4'],
  canal:['江苏省广播电视局 · 大运河江苏段','https://jsgd.jiangsu.gov.cn/art/2026/7/13/art_91546_11803208.html'],
  pearl:['广州生态环境局 · 虎门水道区位参考','https://sthjj.gz.gov.cn/mlzg/sfyb/mlxb/content/mpost_10527860.html'],
  war:['上海师范大学 · 战争进程与吴淞防御','https://renwen.shnu.edu.cn/_t745/04/21/c26193a721953/page.htm'],
  ding:['浙江 · 定海保卫战简介','https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web2785/site/attach/0/cb01e2b07d574bd7968d99024e031045.pdf'],
  north:['山东地方志 · 加强海防','https://shandong-chorography.org/database/a/section/12/article/227/'],
  hk:['外交部 · 香港岛被占','https://www.fmprc.gov.cn/ziliao_674904/historytoday_674971/200301/t20030126_7948978.shtml'],
  hu:['外交部 · 关天培殉国','https://www.fmprc.gov.cn/ziliao_674904/historytoday_674971/200302/t20030226_7948999.shtml'],
  atlas:['世界历史地图集 · 鸦片战争形势','https://icc.swu.edu.cn/__local/D/A4/EA/A6EFF6C7DDF8165F65724232E1F_DC1B13A0_1D74646.pdf?e=.pdf#page=111'],
  palace:['故宫博物院 · 签约经过','https://www.dpm.org.cn/court/event/157696.html'],
  treaty:['南加州大学 · 条约英文本','https://china.usc.edu/node/20462'],
  court:['故宫博物院 · 道光帝年表','https://www.dpm.org.cn/court/lineage/226239.html']
};
export const points={
  铜瓦厢:[114.84,34.94],济阳:[117.17,36.98],扬州:[119.43,32.39],永城:[116.34,33.93],雉河集:[116.21,33.5],曹州:[115.48,35.24],许州:[113.85,34.03],茌平:[116.25,36.58],
  西樵:[112.97,22.95],苏州:[120.62,31.31],长沙:[112.98,28.2],金田:[110.12,23.59],永安:[110.52,24.2],武昌:[114.31,30.55],九江:[116,29.72],安庆:[117.05,30.5],
  汉阳:[114.26,30.56],大冶铁矿:[114.91,30.2],马关:[130.94,33.96],天津:[117.2,39.13],北京:[116.4,39.91],大沽口:[117.72,38.97],定海:[122.1,30.02],镇海:[121.72,29.95],宁波:[121.55,29.87],
  广州:[113.26,23.13],虎门:[113.62,22.78],香港岛:[114.18,22.27],厦门:[118.08,24.46],
  福州:[119.3,26.08],吴淞口:[121.5,31.39],上海:[121.49,31.23],镇江:[119.45,32.21],江宁:[118.78,32.06],
  珠江口:[113.76,22.05]
} satisfies Record<string,LonLat>;
export type Site=keyof typeof points;
export const ports:Site[]=['广州','厦门','福州','宁波','上海'];
export const river:LonLat[]=[[115.99,29.72],[116.55,29.91],[117.05,30.52],[117.53,30.66],[118.36,31.36],[118.49,31.69],[118.72,32.1],[119.08,32.19],points.镇江,[119.83,32.33],[120.26,31.96],[120.62,32.02],[120.91,31.98],[121.25,31.7],[121.5,31.5],[122.1,31.37]];
// Geographic reference reaches only. These are not surveyed historical banks.
const waterways=[
  {id:'yangtze',name:'长江',coords:river},
  {id:'canal',name:'京杭大运河',coords:[[119.02,33.59],[119.45,32.79],[119.44,32.4],[119.39,32.23],points.镇江,[119.59,32.01],[119.96,31.78],[120.3,31.57],[120.62,31.29]]},
  {id:'pearl',name:'珠江',coords:[[113.16,23.35],points.广州,[113.45,23.08],[113.55,22.93],points.虎门,points.珠江口]},
  {id:'east',name:'东江',coords:[[114.42,23.11],[113.89,23.09],[113.66,23.05],[113.55,22.93]]},
  {id:'yong',name:'甬江',coords:[points.宁波,[121.63,29.9],points.镇海,[121.82,29.97]]}
] satisfies {id:string;name:string;coords:LonLat[]}[];
const sea:LonLat[]=[points.珠江口,[114.55,21.78],[117.58,22.94],[119.05,24.58],[121.5,27.05],[122.65,28.72],[122.78,29.54],[122.42,29.76],[122.14,29.92]];
export const nanjingTreaty:CivicPlan<Site>={
  kind:'treaty',from:'1842-08-29',source:sources.treaty[1],
  fields:[
    {title:'通商 · 第二条',body:'广州、厦门、福州、宁波、上海列为通商口岸，准英国派驻领事。点亮表示条约列名，各口另有实际开埠日期。',sites:ports,effect:'ports'},
    {title:'割地 · 第三条',body:'清政府割让香港岛给英国。斜纹只标香港岛所在位置，不包括九龙和新界。',sites:['香港岛'],effect:'focus'},
    {title:'赔款 · 第四至七条',body:'共计 2,100 万银元，包括鸦片价款 600 万、商欠 300 万和军费 1,200 万。第七条约定即付 600 万，1843、1844、1845 年分别应付 600 万、500 万、400 万，各年分两期。以上为条约约定，实际付讫情况另考。'},
    {title:'关税 · 第十条',body:'约定另订并公布进出口税则。具体税率未在本条列出。',sites:ports,effect:'focus'}
  ]
};
const shanghaiLease:CivicPlan<Site>={
  kind:'rights',from:'1845-11-29',source:sources.shanghai[1],
  fields:[
    {title:'租地范围',body:'章程指定洋泾浜以北、李家庄以南的地段。地图只标上海城点，未复原地块边界。',sites:['上海'],effect:'badge'},
    {title:'可以做什么？',body:'英国商人可在指定地段租地建屋、居住。租地权与香港岛的主权割让有别。',sites:['上海'],effect:'focus'}
  ]
};
const customs={id:'sh-customs',name:'江海关新制',facility:'customs',location:'上海'} as const;
const yard={id:'shipyard',name:'船政造船厂',facility:'factory',location:'福州·马尾'} as const;
const school={id:'academy',name:'求是堂艺局',facility:'school',location:'福州城内等地'} as const;
export type LinkState={kind:'rail';state:'partial'|'closed'|'full'|'removed'} |
  {kind:'wire';state:'built'|'public'} | {kind:'steam';state:'voyage'};
type Scene={
  economy?:'prepare'|'smelt'|'transfer'|'obligation'|'bank';
  link?:LinkState;
  change?:InstitutionChange;
  supplement?:boolean;
  front?:'太平天国'|'第二次鸦片战争'|'上海县城'|'湘军'|'淮军'|'沿江通商'|'边界交涉'|'捻军'|'黄河改道'|'战争财政';
  treatyStep?:string;
  related?:Site[];
  recall?:string[];
  axes?:Site[][];
  trade?:'silk'|'access'|'press'|'rules'|'open'|'disputed'|'lease';
  civic?:CivicPlan<Site>;
  date:string; title:string; site:Site; text:string; refs:(keyof typeof sources)[];
  route?:LonLat[]; defense?:boolean; stop?:boolean;
};
// Month-only scenes use the last day as a conservative visibility threshold.
export const scenes:Scene[]=[
  {date:'1840-06',site:'珠江口',title:'珠江口封锁',text:'英国远征军封锁珠江口。沿海各处的防务分散，舰队可以绕过一地的炮台，转往另一处海口。',refs:['war','atlas'],route:[[115.8,21.1],[114.6,21.5],points.珠江口]},
  {date:'1840-07-05',site:'定海',title:'北上攻定海',text:'英舰沿海北上，在舟山进攻定海。张朝发等率军抵抗。留意岛屿与宁波之间的海面，定海扼守浙东海上门户。',refs:['ding','war'],route:[...sea,points.定海],defense:true},
  {date:'1840-08',site:'大沽口',title:'舰队抵近京畿',text:'英舰绕过山东半岛，抵达天津大沽口外。清廷派琦善交涉。海上压力从广东转向京畿门户。',refs:['north','war'],route:[points.定海,[122.14,29.92],[122.49,29.8],[123.14,30.19],[123.63,35.5],[123.27,37.8],[120.7,38.3],points.大沽口]},
  {date:'1841-01-26',site:'香港岛',title:'英军占领香港岛',text:'英舰南返后，交涉与武力威胁并行。英军在香港岛登陆并占领该岛。斜纹只标军事占领地点。',refs:['hk'],stop:true,route:[[115.5,21.5],points.香港岛]},
  {date:'1841-02-26',site:'虎门',title:'虎门炮台之战',text:'虎门是沿珠江进入广州的水道要口。广东水师提督关天培率部守卫炮台，在战斗中殉国。',refs:['hu','pearl'],defense:true,route:[points.珠江口,points.虎门]},
  {date:'1841-08',site:'厦门',title:'再度北上',text:'英军再次沿海北上，进攻厦门。航路从珠江口向福建沿海延伸。',refs:['war'],route:[...sea.slice(0,4),points.厦门]},
  {date:'1841-10',site:'宁波',title:'战事转入浙东',text:'英军再攻定海，继而进攻镇海、宁波。由海岛进入甬江口，战场从海上门户转向内河城市。',refs:['ding','atlas','war','estuary'],route:[points.厦门,...sea.slice(3),points.定海,[122.05,29.95],[121.85,29.98],points.镇海,points.宁波]},
  {date:'1842-06-16',site:'吴淞口',title:'吴淞口防御',text:'英军进攻长江口的吴淞炮台。陈化成率军抗击，战死于西炮台。吴淞口连接黄浦江与长江。',refs:['atlas','war'],defense:true,route:[[122.8,30.5],[122.5,31.36],points.吴淞口]},
  {date:'1842-07',site:'镇江',title:'溯江攻镇江',text:'英军沿长江西进，镇江守军抵抗。这里靠近运河与长江的交汇处，战事直接威胁南粮北运。',refs:['war','palace','canal'],defense:true,route:[points.吴淞口,...river.slice(8,14).reverse()]},
  {date:nanjingTreaty.from,civic:nanjingTreaty,site:'江宁',title:'签订《南京条约》',text:'英舰逼近江宁（今南京）。清政府代表与英国代表在江面上的英舰签约。选择下方条款，查看涉及地点。',refs:['palace','treaty'],route:[points.镇江,[119.08,32.19],points.江宁]},
  {date:'1843-07-22',trade:'rules',site:'香港岛',title:'五口通商章程公布',text:'中英《五口通商章程》及税则在香港公布。沿海五口已在条约中列名，各地何时按新规贸易、征税，还要逐口看。',refs:['rules','study']},
  {date:'1843-07-27',trade:'open',site:'广州',title:'广州按新例通商',text:'广州原有对外贸易。这一天的变化在于英国商船开始按新规交易、缴税。',refs:['rules','study']},
  {date:'1843-11-02',trade:'open',site:'厦门',title:'厦门开市',text:'厦门开市。这里取开市日，阅读其他年表时要留意其采用的是开市还是海关办税日期。',refs:['xiamen','study']},
  {date:'1843-11-17',trade:'open',site:'上海',title:'上海正式开埠',text:'上海正式对外开埠。从吴淞口沿黄浦江向内看，上海成为长江口附近的通商口岸。',refs:['study']},
  {date:'1844-01-01',trade:'open',site:'宁波',title:'宁波开关通商',text:'宁波开关。沿甬江向海望去，镇海位于江口，宁波城在内河一侧。',refs:['ningbo','study','estuary']},
  {date:'1844-07-03',trade:'disputed',site:'福州',title:'福州何时开埠？',text:'福州市政协刊载的地方文史资料把这一天列作开埠日。还可从海关按新税则征税、商人实际通市两方面考察。虚线圈表示日期有异说。',refs:['fuzhou']},
  {date:'1844-10',trade:'disputed',site:'福州',title:'福州按新税则开关',text:'若以海关实际采用新税则为准，有研究把福州开埠定在本月。开关征税与商人实际入市，还可分开考察。',refs:['tariff']},
  {date:'1845-05',trade:'disputed',site:'福州',title:'福州通市时间考证',text:'公历 1845 年 5 月 20 日（农历道光二十五年四月十五日），清廷仍称福州尚未通市。研究者结合后续奏折推测，实际通市可能在公历 5 月底，确日待考。参见下方研究原文注（22）、（23）。',refs:['study']},
  {date:shanghaiLease.from,trade:'lease',civic:shanghaiLease,site:'上海',title:'《上海租地章程》',text:'清朝地方官与英国驻上海领事巴富尔签订章程。两年前上海已开埠，这次约定的是英国商人在哪里租地。',refs:['shanghai']},
  {date:'1846',supplement:true,trade:'silk',site:'上海',title:'蚕丝出口重心转向上海',text:'对照连续两个贸易年度。上海更接近江浙蚕丝产区，出口商可以减少南运路程。点下方两座城市，在地图上对照位置。',refs:['silk']},
  {date:'1847',supplement:true,trade:'silk',site:'广州',title:'从广州看两口蚕丝出口',text:'广州仍是通商口岸，两口的蚕丝出口量却已拉开距离。这组记录只比较蚕丝，不能由此推断茶叶或全部贸易的份额。',refs:['silk']},
  {date:'1848-11-27',supplement:true,trade:'lease',site:'上海',title:'上海英租界西扩',text:'据青浦区地方党史资料，英国领事阿礼国与上海道麟桂订立协定，英租界向西扩至泥城浜。对照此前租地章程，这次变动涉及范围。只标上海城点，未复原具体界线。',refs:['extension','shanghai']},
  {date:'1849-04',supplement:true,trade:'access',site:'广州',title:'通商就能进广州城吗？',text:'英国方面要求进入广州城，地方官员和民众抵制，官军、练勇集结。英国方面暂时搁置入城要求。此前广州已经按新例通商，口岸贸易与入城交涉须分开看。',refs:['canton']},
  {date:'1850',supplement:true,trade:'press',site:'上海',title:'上海创办《北华捷报》',text:'英文报纸《北华捷报》在上海创刊。观察口岸变化，除了关册和贸易统计，还可以从报刊追踪商船与市场消息。这里只标出版城市，不推定发行范围。',refs:['press','almanac']},
  {date:'1851-01',front:'太平天国',site:'金田',title:'金田起义',text:'洪秀全等在广西桂平金田村起事。沿广西向北看，最初的队伍还远离长江。',refs:['capital','rise']},
  {date:'1851',front:'太平天国',site:'永安',title:'太平军占领永安',text:'太平军进入永安州（今广西蒙山），在这里封王、整顿军政。图上两点表示起事地与驻留地。',axes:[['金田','永安']],refs:['rise']},
  {date:'1852',front:'太平天国',site:'长沙',title:'永安突围与长沙战事',text:'太平军从永安突围，经广西北部进入湖南，进攻长沙。标记表示发生战事，不据此将城市改作太平军驻地。',axes:[['永安','长沙']],refs:['riverMarch','changsha']},
  {date:'1853-01',front:'太平天国',site:'武昌',title:'经湖南进抵武昌',text:'1852 年太平军突围离开永安，转入湖南，次年攻克武昌。箭头只表示跨省方向，途中曾经过桂林等地。',axes:[['长沙','武昌']],refs:['riverMarch','rise']},
  {date:'1853-03',front:'太平天国',site:'江宁',title:'顺江东下，定都天京',text:'太平军沿长江东下，占领江宁，改称天京并定都。清廷仍以北京为都。两个中枢并存，不能据此划出双方的控制边界。',axes:[['武昌','九江','安庆','江宁']],refs:['capital','riverMarch','rise']},
  {date:'1853-09-07',front:'上海县城',site:'上海',title:'小刀会占领上海县城',text:'刘丽川等率小刀会占领县城，以文庙为据点。江海关原有征税秩序受阻，上海道尝试另设临时海关。县城、租界与海关各有其管辖关系，不能把整个口岸涂成一色。',refs:['county','customs']},
  {date:'1853',related:['扬州'],front:'太平天国',site:'江宁',title:'北伐与西征分向展开',text:'回看这一年，太平军定都后已分兵北伐与西征。北伐指向华北，西征军沿长江上溯，争夺安庆、九江。两支队伍的方向和任务不同。',axes:[['江宁','安庆','九江']],refs:['rise','west']},
  {date:'1854-03',front:'捻军',site:'永城',related:['雉河集'],title:'淮北捻军与太平军会攻永城',text:'太平天国北伐援军进入豫东，张乐行、苏添福等部捻军配合攻下永城。皖北雉河集一带早已有结捻活动，各股自有首领，这次合作不等于统一隶属。',refs:['rural','villages']},
  {date:'1854-06-29',site:'上海',change:{...customs,phase:'筹设'},title:'江海关征税协议',text:'上海道吴健彰与英、美、法三国领事达成协议，由三国人员组成关税管理委员会。这里追踪征税制度的变化，江海关本身早已存在。',refs:['customs']},
  {date:'1854-07',site:'上海',change:{...customs,phase:'开办',location:'上海·苏州河北岸'},title:'新江海关挂牌办公',text:'新江海关在苏州河北岸挂牌办公。外籍人员由此直接参与关税征收管理。',refs:['customs','office']},
  {date:'1854',front:'湘军',site:'长沙',title:'湘军水陆成军',text:'回看这一年，曾国藩在湖南编练的湘军已有水师和陆营。长沙是出征节点。沿湘江向北，水师可以进入长江，与陆军配合作战。',refs:['armies','strategy']},
  {date:'1855-02',front:'上海县城',site:'上海',title:'小刀会突围',text:'在清军围攻和法军干预下，小刀会从上海县城突围，起义失败。把视线从县城移到苏州河北岸，那里是新江海关办公的地方。',refs:['breakout','customs']},
  {date:'1855-08-01',front:'黄河改道',site:'铜瓦厢',title:'铜瓦厢决口，黄河北徙',text:'河南兰阳铜瓦厢一带北岸决口。此前黄河经徐州、苏北夺淮入黄海。洪水向东北漫流，穿过运河，逐渐夺大清河经山东入渤海。今天标的是决口，河道此后仍在摆动。',refs:['breach','oldRiver','riverTurn']},
  {date:'1855',front:'黄河改道',site:'济阳',related:['铜瓦厢'],title:'从济阳看洪水进村之后',text:'回看这一年，山东济阳地方记载提到秋季河水漫溢，田禾被淹、民房倒塌。地图标出有记录的地方，不把沿线所有村庄都算成灾区。',refs:['breach','riverTurn']},
  {date:'1856-10',front:'第二次鸦片战争',site:'广州',title:'广州再起战事',text:'英国借亚罗号事件向广州发动进攻，第二次鸦片战争爆发。此时长江流域的内战仍在持续。',refs:['second','agreements']},
  {date:'1856',front:'太平天国',site:'江宁',title:'回看这一年的天京事变',text:'这一年太平天国领导集团内部爆发激烈冲突，军政力量受到削弱。本站按年归档，不能根据站序判断它与广州战事的先后。',refs:['rise']},
  {date:'1857-12',front:'第二次鸦片战争',site:'广州',title:'英法联军进攻广州城',text:'英法联军炮击广州城。与此前的通商、入城交涉不同，此时发生了直接的军事进攻。',refs:['cityWar','agreements']},
  {date:'1858-05-19',front:'湘军',site:'九江',title:'湘军攻破九江',text:'太平军长期扼守九江。湘军破城后发生屠杀。从九江顺江东下，安庆位于通往天京的江段上。',related:['安庆','江宁'],refs:['jiujiang','strategy']},
  {date:'1858-05',front:'第二次鸦片战争',site:'大沽口',title:'大沽口炮台失守',text:'同月再看北方，英法联军攻陷大沽口炮台。大沽口扼守海河入海处，从这里沿海河可达天津。',refs:['fort','agreements']},
  {date:'1858-06',front:'第二次鸦片战争',site:'天津',title:'四国分别签订《天津条约》',treatyStep:'天津签约',text:'清政府与俄、美、英、法分别订约。以中英条约第十款为例，镇江约定一年后开埠，其余沿江口岸须待地方平靖后再议。此时不能把沿江各城都标为已开埠。',related:['镇江'],refs:['tientsin','agreements']},
  {date:'1859-06',treatyStep:'英法换约受阻',front:'第二次鸦片战争',site:'大沽口',title:'大沽口再战',text:'换约交涉期间，英法舰队强攻大沽口，遭守军反击。这一战与上一年的炮台失守是两次不同的交战。',refs:['fort']},
  {date:'1860-06',front:'太平天国',site:'苏州',title:'太平军东进苏州',text:'太平军再次击破清军江南大营后，李秀成率军攻占苏州。苏州位于天京与上海之间，成为太平军向上海方向行动的重要据点。',axes:[['江宁','苏州']],refs:['jiangnan','zhongwang']},
  {date:'1860-08',front:'第二次鸦片战争',site:'大沽口',title:'英法联军再入天津方向',text:'英法联军再次进攻，大沽口炮台失守，联军进入天津。图示为战事扩展方向，未复原具体登陆路线。',axes:[['大沽口','天津']],refs:['fort','agreements']},
  {date:'1860-10-18',front:'第二次鸦片战争',site:'北京',title:'战事从大沽延至北京',text:'英法联军进占北京。继劫掠圆明园之后，英军于这一天开始大规模焚毁园林。',axes:[['天津','北京']],refs:['exchange','second']},
  {date:'1860-10-24',front:'第二次鸦片战争',site:'北京',title:'中英换约并签订续约',treatyStep:'中英换约及续约',text:'双方交换《中英天津条约》批准书，另签《中英北京条约》。第四款增开天津，第六款涉及割让九龙半岛南部。地图只点出天津，不据条文推画界线。',related:['天津'],refs:['peking','exchange','agreements']},
  {date:'1860-10-25',front:'第二次鸦片战争',site:'北京',title:'中法换约并签订续约',treatyStep:'中法换约及续约',text:'清政府与法国交换两年前在天津签订的条约批准书，另订《中法北京条约》。两天内完成的是英、法两组手续，不能据此推定其他国家也在此时换约。',related:['天津'],refs:['exchange','agreements']},
  {date:'1860-10',front:'第二次鸦片战争',site:'天津',title:'回看京津，沿江战事仍在继续',text:'天津先是签约地，又成为中英续约列明的通商口岸。把视线移回长江，清军与太平军仍在争夺安庆。京津谈判解决不了江上各处的通航问题。',related:['北京','安庆'],refs:['peking','tientsin','siege']},
  {date:'1860-11-14',front:'边界交涉',site:'北京',title:'中俄另订《北京条约》',treatyStep:'中俄定约',text:'中俄条约与上月英、法两份续约分属不同交涉。仅看东段，乌苏里江以东原列共管的地区划归俄国。条约文字、实地勘界与交接各有时间。',refs:['border','borderText']},
  {date:'1861-09',front:'湘军',related:['九江','江宁'],site:'安庆',title:'湘军攻占安庆',text:'湘军围攻安庆，并阻击前来解围的太平军。安庆陷落后发生屠杀。沿江向下游看，安庆与天京之间的联系受到直接影响。',refs:['siege','anqing']},
  {date:'1861',front:'沿江通商',site:'九江',title:'九江开埠，条款落到江岸',treatyStep:'九江开埠',text:'回看这一年，九江成为通商口岸。同一座城市，攻占与开埠相隔数年。这里按年记载，不据站序推断开埠与安庆战事的月日先后。',refs:['tradeRiver','tientsin']},
  {date:'1862-04-05',front:'淮军',site:'上海',title:'首批淮军从安庆赴沪',text:'上海官绅赴安庆求援。曾国藩调兵支持李鸿章组建淮军，首批部队这天乘轮船出发。湘军向天京推进，淮军则增援上海。箭头终点表示目的地。',axes:[['安庆','上海']],refs:['armies','strategy']},
  {date:'1862-05',recall:['1862-04-05'],front:'湘军',site:'江宁',title:'湘军进抵天京城外',text:'曾国荃率湘军沿江东下，在天京城南雨花台扎营。对照上月从安庆赴沪的淮军，同一出发地分出围攻都城和增援口岸两个方向。',axes:[['安庆','江宁']],related:['上海'],refs:['siegeCity','armies']},
  {date:'1863-03',front:'捻军',site:'雉河集',title:'雉河集失守，各部突围',text:'清军攻破捻军在皖北的根据地雉河集，张乐行被俘后遇害。张宗禹等部突围进入河南，另有部队在山东继续活动。失去根据地与各部停止作战是两回事。',refs:['baseLoss','zhang']},
  {date:'1863',recall:['1862-05'],front:'淮军',site:'苏州',title:'从上海向苏州推进',text:'淮军与常胜军协同攻取苏州，太平军在苏南失去重要据点。沿江的湘军和由上海向西推进的淮军，从不同方向压缩了太平军的活动空间。',axes:[['上海','苏州']],refs:['armies','suzhou','strategy']},
  {date:'1864-07-19',recall:['1862-05','1863'],front:'太平天国',related:['安庆','苏州'],site:'江宁',title:'天京陷落',text:'湘军攻入天京，太平天国失去都城。此处撤下天京中枢标记，不把其他地方的余部活动一并结束。',refs:['fall','capital']},
  {date:'1864',front:'战争财政',site:'扬州',related:['江宁'],title:'收复江宁后，厘金为何还在收？',text:'回看这一年，江宁已回到清军手中，朝中有人请求撤厘。但军饷和地方开支仍需财源，厘金继续征收。图上回指扬州附近早期筹饷地点，不代表全国设卡分布。',refs:['lijin','localPower','taxHistory']},
  {date:'1865',front:'捻军',site:'曹州',title:'太平军余部与捻军合流',text:'1864 年 11 月，赖文光等率领的部分太平军与捻军在豫皖交界合编。1865 年，捻军在山东曹州高楼寨一带击败追击的清军，僧格林沁战死。图示曹州方位。',refs:['baseLoss','cavalry','nian']},
  {date:'1866-07-14',site:'福州',change:{...yard,phase:'筹设',location:'福州'},title:'清廷批准试造轮船',text:'左宗棠提出引进机器和技术试造轮船，清廷批复。筹办需要选址、筹款和聘人，厂房尚待建设。',refs:['yard']},
  {date:'1866-12-23',site:'福州',change:{...yard,phase:'施工'},title:'马尾船政工程动工',text:'船政工程在马尾动工。造船需要船台与机器，也需要能够读懂图纸、操作设备的人。',refs:['yard']},
  {date:'1866',front:'捻军',site:'许州',title:'捻军分为东西两路',text:'这一年，捻军在河南许州一带分兵。赖文光等率东捻军在中原及其以东活动，张宗禹等率西捻军进入陕西。两支后来继续转战，箭头只示分兵方向。',refs:['siegeCity','nian','huaiArmy']},
  {date:'1867-01',site:'福州',change:{...school,phase:'开办'},title:'求是堂艺局开学',text:'学生先借用福州定光寺、仙塔街等处上课。此时马尾的工程仍在进行，造船与培养人才同步展开。',refs:['yard','classes']},
  {date:'1867',site:'福州',change:{...school,name:'船政学堂',phase:'迁址',location:'福州·马尾'},title:'学堂迁往马尾',text:'求是堂艺局迁入马尾，改称船政学堂。前学堂侧重制造，后学堂侧重驾驶。地方资料对迁校月份记载不一，这里只标年份。',refs:['yard','school']},
  {date:'1868-01',front:'捻军',site:'扬州',title:'东捻军失败，赖文光被俘',text:'清军调集淮军等部追击。赖文光突围进入江苏，在扬州附近被俘。此时西捻军仍在转战，不能把两路的结局合并到这一天。',refs:['siegeCity','huaiArmy']},
  {date:'1868-08',front:'捻军',site:'茌平',title:'河道与围堵，西捻军失败',text:'在山东，清军利用黄河、运河等水系封锁渡口，缩小西捻军的回旋范围。西捻军在茌平一带失败。地图只标区域参考点，未复原包围线。',refs:['barriers','shandong','siegeCity']},
  {date:'1869-06-10',site:'福州',change:{...yard,phase:'成果'},title:'“万年清”号下水',text:'马尾船政建造的首艘轮船“万年清”号下水。这个节点记录一艘船的下水，船厂其他工程仍在推进。',refs:['launch','yard']},
  {date:'1873-01',site:'上海',link:{kind:'steam',state:'voyage'},title:'“伊敦”轮首航香港',text:'轮船招商局的“伊敦”轮从上海启航，驶往香港。图上只示意两港间的方向，没有还原每日船位或中途停靠。',refs:['steam']},
  {date:'1873',site:'西樵',change:{id:'silk-mill',facility:'factory',phase:'开办',name:'继昌隆缫丝厂',location:'南海简村 · 西樵一带'},title:'简村的缫丝机开动了',text:'陈启沅在南海简村开办继昌隆缫丝厂，招收附近工人，亲自传授机器缫丝技术。这里按投茧开工的年份记录，西樵只作方位参考。',refs:['village']},
  {date:'1876-07',site:'上海',link:{kind:'rail',state:'partial'},title:'上海至江湾通车',text:'吴淞铁路先在上海至江湾一段载客。资料对月初的具体通车日有不同记载，这里只标月份。',refs:['rail','firstRail']},
  {date:'1876-08-03',site:'上海',link:{kind:'rail',state:'closed'},title:'江湾试车事故与停驶',text:'江湾以北的试车发生致死事故，清政府下令停驶。图中保留此前载客路段的位置，停驶不等于拆轨。',refs:['rail']},
  {date:'1876-12-01',site:'上海',link:{kind:'rail',state:'full'},title:'吴淞铁路全线通车',text:'上海至江湾段恢复运行，旅客可经江湾直达吴淞。两段线路在这一天连成一条客运通道。',refs:['rail']},
  {date:'1877-10',site:'上海',link:{kind:'rail',state:'removed'},title:'吴淞铁路赎回与拆除',text:'清政府赎回吴淞铁路，随后下令拆除。此处按赎回月份撤下运营线，具体拆轨完工日未标定。',refs:['buyback','rail']},
  {date:'1881-12-24',site:'天津',link:{kind:'wire',state:'built'},title:'津沪电报线竣工',text:'从天津和上海两端施工的电报线全线竣工。地图用部分分局所在城市帮助定位，线路建成与公众可以发报分开记录。',refs:['wire']},
  {date:'1881-12-28',site:'上海',link:{kind:'wire',state:'public'},title:'津沪电报开放营业',text:'津沪电报线开放收发公私电报。沿线设有紫竹林、大沽口、清江浦、济宁、镇江、苏州和上海七处分局。光点表示信息传递，不表示实际电报速度。',refs:['wire']},
  {date:'1890',economy:'prepare',site:'汉阳',title:'汉阳建厂，大冶筹矿',text:'张之洞兴建汉阳铁厂，并在大冶开办铁矿，为铁厂筹备原料。两处同时标出，暂不画运矿线。',refs:['ore']},
  {date:'1894',economy:'smelt',site:'汉阳',title:'汉阳铁厂开炉炼铁',text:'张之洞奏报开炉炼铁及采用大冶铁矿石的缘由。两地连线表示原料供应关系，无法据此推算运输路线、班次和每日产量。',refs:['furnace','ore']},
  {date:'1895-04-17',economy:'obligation',site:'马关',title:'《马关条约》的赔款约定',text:'清政府与日本在马关（今下关）签约。第四款规定中国向日本赔偿军费。地图只标签约地点，付款地点与实际到账时间需另查。',refs:['shimonoseki','clauses']},
  {date:'1896',economy:'transfer',site:'汉阳',title:'汉阳铁厂改为官督商办',text:'铁厂经营困难，盛宣怀接办并招募商股。政府保留监督权，经营方式发生变化。厂址与此前相同。',refs:['supervision','wire']},
  {date:'1897-05-27',economy:'bank',site:'上海',title:'中国通商银行开业',text:'中国通商银行在上海黄浦江畔开业。银行的实收资本、条约规定的赔款和海关征收的税款是三种不同的账目。',refs:['bank']}
];
export const provinceLabels:Record<string,LonLat>={
  直隶:[115.19,38.4],山东:[118.33,36.33],江苏:[119.65,33.98],浙江:[119.45,28.26],福建:[117.64,27.12],广东:[112.8,24.57]
};
// Curated reading paths. Membership means "read together", not direct causation.
type ReadingNote={label:string;why:string;refs:Scene['refs'];more?:[string,string][]};
const notes:Record<string,ReadingNote>={
  '1842-08-29':{label:'条约规定',why:'英国商人可以在五处口岸通商。要看这项权利怎样落地，还要追踪章程、地方开关与实际交易。',refs:['treaty','study']},
  '1843-07-22':{label:'执行规则',why:'条约列出地点，章程与税则再规定商船怎样报关缴税。各口岸的实际进度并不一致。',refs:['rules']},
  '1843-11-17':{label:'地方落实',why:'对英贸易有了新的长江口通道。开埠改变了商人可选择的港口，货物走哪条路还取决于产地与运费。',refs:['study','silk']},
  '1846':{label:'市场选择',why:'通商规定给了商人选择，江浙到上海的运距优势影响了选择。仅凭出口数字，无法拆出每项因素的作用。',refs:['silk']},
  '1851-01':{label:'民间动员',why:'广西部分地区生计困难，地方冲突频发。洪秀全、冯云山等在桂平紫荆山区发展拜上帝会，借共同信仰和组织网络把分散的人群聚到一起。',refs:['origins','rise']},
  '1853-03':{label:'从起义到建都',why:'起义军沿江取得一个固定的政治中心，开始面对怎样治理城市、维持供应和组织地方行政的问题。',refs:['capital','rise']},
  '1853-09-07':{label:'地方结社',why:'上海小刀会依靠本地会党网络动员。它与太平军同样反清，不能因此就把上海县城算作天京直接管辖。',refs:['county','breakout']},
  '1854-06-29':{label:'征税交涉',why:'县城战事打乱原有征收，临时设关又遭抵制。外籍人员参与办税出自另行交涉，不能从五口通商直接推导出来。',refs:['customs']},
  '1852':{label:'战事进入湖南',why:'湖南各地已有乡团自保。地方士绅组织的团练与清廷常备军分属不同的募兵方式。',refs:['militia']},
  '1853':{label:'江北大营的军饷从哪里来',why:'同年，清方为江北大营筹饷，向扬州附近仙女庙、邵伯等镇的米行劝捐。这是厘金的早期形式。图上以扬州作地理参照。',refs:['lijin','localPower']},
  '1854-03':{label:'谁在乡里组织武装',why:'当地有人结捻抗粮抗差，官员也召集各县团练。太平军北上后，豫东团练又进攻苏添福的家乡。地方武装既可能守村，也可能跨村进攻。',refs:['rural','villages']},
  '1855-08-01':{label:'水患与起事的先后',why:'前一年捻军已经在永城作战。这次决口改变了下游水系，不能用它解释更早的结捻。',refs:['villages','oldRiver']},
  '1855':{label:'灾情不能代替个人经历',why:'庄稼与住房受损会增加生计压力。地方灾情记录无法告诉我们哪户人家因此参军、结捻或迁走。',refs:['breach']},
  '1864':{label:'城池、军队与财权',why:'太平天国一度使清廷失去对江宁等地的直接统治。清廷靠督抚募兵筹饷夺回城市，地方掌握的兵力和财源却没有随之全部交还。南方各地经历不同。',refs:['localPower','taxHistory','fall'],more:[
    ['商人承担什么','厘金从米行等行业扩及更多货物。商货在转运途中可能重复纳厘，各地税率和办法有别。'],
    ['清廷还掌握什么','清廷仍任命督抚、调遣军队。地方办军筹款的空间扩大，不等于各省已经独立。']
  ]},
  '1865':{label:'军队的去向',why:'一边是太平军余部与捻军合编，一边是清廷继续调动地方募练的军队。江南战事结束后，两方都有人转入新的战场。',refs:['siegeCity','huaiArmy']},
  '1868-08':{label:'捻军战争留下什么',why:'跨省机动让清军难以单靠尾追取胜，防渡、守河和步骑配合变得重要。沿线百姓还承受坚壁清野和被迫迁入堡寨的代价。',refs:['barriers','huaiArmy']},
  '1854':{label:'清廷授权 · 地方募兵',why:'太平军进入湖南后，清廷命曾国藩帮办团练。他借助地方人脉募勇、筹饷，另练水陆部队。湘军由此形成，站在清廷一方。',refs:['militia','armies']},
  '1855-02':{label:'上海小刀会留下了什么',why:'起义军失去县城，涉外征税安排却保存下来。战乱打开了制度变化的缺口，具体办法由上海道与外国领事交涉形成。',refs:['breakout','customs']},
  '1856':{label:'权力冲突',why:'领导层内斗造成重要将领和大批人员死亡，军政指挥受到冲击。仅靠地图上的城市归属，看不出这种内部损耗。',refs:['rise']},
  '1858-06':{label:'条约附有条件',why:'要理解条文中的限制，可以对照刚经历攻城战的九江。商船能否通行还受沿岸战局制约。',refs:['jiujiang','tientsin']},
  '1861':{label:'实际开埠',why:'把这一步与天津签约分开看，条约提供通商依据，地方开埠才使这座内河城市成为实际通商口岸。',refs:['tradeRiver','tientsin']},
  '1862-04-05':{label:'地方求援 · 跨省调兵',why:'李鸿章以安徽招募的营伍为骨干，又得到曾国藩调拨的部队。淮军和湘军有人员渊源，各有统领。',refs:['armies']},
  '1864-07-19':{label:'太平天国留下了什么',why:'它把土地分配与社会公平推到政治议程上，也使清廷越来越依靠地方筹饷和募兵。前者是起义者的主张，后者是战争引起的变化。',refs:['origins','reform','localPower','migration'],more:[
    ['土地与生活','《天朝田亩制度》设想按人口分配土地，男女都计算在内。没有证据表明这套方案在辖区普遍落实。'],
    ['改革设想','洪仁玕在《资政新篇》中提出发展工商业和交通等主张。文本反映了对治理方式的探索，不能当作已经建成的事业。'],
    ['清廷在南方失去了什么','江宁、苏州等地曾脱离清廷直接管辖。清军夺回城市，靠的是湘军、淮军和地方筹饷。督抚对兵员、饷源的支配力随之增强，清廷仍掌握任命与调遣权。各省变化并不一致。'],
    ['普通人的代价','长江中下游多地反复交战。死亡、逃难和田地荒废改变了地方社会，各地人口减少也包含迁出，不能直接当作死亡数。']
  ]},
  '1866-07-14':{label:'官办 · 海防',why:'海防压力促使清廷寻找自造轮船的办法。左宗棠提议、清廷批准，这是官府的应对选择，条约没有指定在马尾办厂。',refs:['defence','yard']},
  '1867-01':{label:'官办 · 人才培养',why:'造船需要能读图、制造和驾驶的人。学堂与船厂一同筹建，用教学解决技术人才短缺。',refs:['defence','classes']},
  '1869-06-10':{label:'可以核实的成果',why:'从官府批办到船只下水，造船和培养人才在同一机构内推进。单艘下水还不足以衡量整体海防能力。',refs:['defence','launch']},
  '1873-01':{label:'官督商办 · 航运',why:'李鸿章推动招商集股，商人参与出资和经营。航线承担运输业务，组织办法与官府直接办造船厂不同。',refs:['wire','shipping']},
  '1873':{label:'民间出资 · 家族经营',why:'陈启沅从越南返乡筹办，兄长从海外汇来资金。家族的经商网络把资金与技术带回了广东产丝区。',refs:['village']},
  '1876-07':{label:'外商投资',why:'以英商怡和洋行为首的公司购地筑路。上海已经开埠，并不意味着商人自动取得修筑铁路的许可。',refs:['foreignRail','rail']},
  '1881-12-24':{label:'官员倡办',why:'李鸿章委派盛宣怀筹办电报事务。先建成线路，再讨论谁能使用通信服务。',refs:['wire']},
  '1890':{label:'官办 · 铁路用材',why:'筹建芦汉铁路需要钢铁。湖广总督张之洞推动本地炼铁，把大冶的矿石和汉阳的冶炼联系起来。',refs:['steel','supervision']},
  '1894':{label:'官办 · 投产',why:'铁路用材需求推动建厂，铁矿供应使开炉成为可能。能炼出铁与能长期盈利是两个问题。',refs:['steel','furnace']},
  '1895-04-17':{label:'条约权利与本地工业',why:'第六款允许日本臣民在中国通商口岸从事制造。汉阳铁厂此前已经开炉，继昌隆也早已开工。这项权利不能解释它们的创办。',refs:['manufacturing','furnace','village']},
  '1896':{label:'经营调整',why:'官办企业遇到经营困难后引入商股。这里有接办和筹资记录，不能只因发生在签约之后就归因于条约。',refs:['wire','supervision']}
};
const paths=[
  ['五口通商','1842-08-29','1843-07-22','1843-11-17','1846','1847'],
  ['太平天国','1851-01','1853-03','1853','1856','1860-06','1864-07-19'],
  ['地方募兵','1852','1854','1858-05-19','1861-09','1862-04-05','1862-05','1863','1864-07-19'],
  ['淮北与河患','1854-03','1855-08-01','1855','1863-03','1865','1866','1868-01','1868-08'],
  ['战时筹饷','1853','1854','1864-07-19','1864','1865'],
  ['上海城与关','1853-09-07','1854-06-29','1854-07','1855-02'],
  ['长江通商','1858-06','1859-06','1860-10-24','1860-10','1861'],
  ['船政','1866-07-14','1866-12-23','1867-01','1867','1869-06-10'],
  ['实业对照','1869-06-10','1873-01','1873','1876-07','1890','1894','1895-04-17','1896']
];
export const readingPaths=paths.map(([name,...dates])=>({name,steps:dates.map(date=>scenes.findIndex(row=>row.date===date))}));
export function readingAt(index:number){
  const note=notes[scenes[index].date];
  const links=readingPaths.flatMap(({name,steps})=>{
    const pos=steps.indexOf(index);
    return pos<0?[]:[{name,first:steps[0],next:steps[pos+1]}];
  });
  return {note,links};
}
const coverage={from:'1840-06-01',until:scenes[scenes.length-1].date};
const history=createHistory({coverage,sources,administration:[],institutions:[],provinceLabels:[],successions:[],
  railwayEvidence:[],corridors:[],baselineRailways:[],polities:[{...coverage,id:'qing',name:'清朝',source:'court',note:'清代沿海专题'},{id:'taiping',name:'太平天国',from:'1851-12-31',until:'1864-07-18',source:'rise',note:'政权并存示意，仅记录至失去都城前'}]});
const control=createControl({sides:{qing:'清军',britain:'英军'},contacts:[],records:[],seats:[]},history);
// Only geographic land and water. Never use administrative polygons as coastlines.
const land=JSON.parse(raw);
const sheets=[{...coverage,title:'清代东部沿海',reference:'Natural Earth 1:50m',note:'陆地同色，不表示国界或政权范围',
  land,divisions:{type:'FeatureCollection' as const,features:[]},retire:[],sources:['land','atlas']}];
const regions:Region[]=Object.entries(points).map(([id,lonLat])=>({
  id,lonLat,name:id,historicalName:id,historicalShortName:id,modernName:id==='江宁'?'南京':id,modernShortName:id==='江宁'?'南京':id,
  province:'',historicalProvince:'',modernProvince:'',neighbors:[],radius:4,initialPointOwner:'neutral',initialSurfaceOwner:'neutral',
  initialTroopsWan:null,economyBreakdown:{industrial:0,commerceRail:0,agriculture:0,warModifier:0}
}));
export const events:HistoricalEvent[]=scenes.map(s=>({
  id:'coast-'+s.date,date:s.date.length===4?s.date+'-12-31':s.date.length===7?new Date(Date.UTC(+s.date.slice(0,4),+s.date.slice(5),0)).toISOString().slice(0,10):s.date,
  datePrecision:s.date.length===4?'year':s.date.length===7?'month':'day',title:s.title,summary:s.text,regionIds:[s.site],
  category:s.treatyStep||s.trade||s.change||s.link||s.economy?'policy':s.site==='江宁'?'conference':'campaign',type:s.treatyStep||s.trade||s.change||s.link||s.economy?'policy':s.site==='江宁'?'conference':'military_move',
  confidence:s.trade==='disputed'?'disputed':'confirmed',sources:[...new Set([...s.refs,...(notes[s.date]?.refs??[])])].map(key=>({title:(['estuary','canal','pearl'].includes(key)?'地理参考 · ':'')+sources[key][0],url:sources[key][1]})),patches:{}
}));
export const milestones=scenes.map((scene,index)=>({...scene,index,date:events[index].date}));
// The latest dated record on each thread is a link back, never a claim of ongoing control.
const phases=[
  ['1851-01','从广西起事','广西北部与湖南相邻。沿途攻城、驻留与建立政权要分开看。'],
  ['1853-03','江上与海口','天京成为太平天国中枢。向西是长江中游，向东经镇江可达上海港。'],
  ['1853-09-07','县城与口岸','上海县城易手影响海关征税。沿江的太平军与上海小刀会分开追踪。'],
  ['1854-03','淮北与江南','天京方面向北派出援军，淮北各股则依靠本地网络。两支力量在永城交汇，地方团练也卷入了战事。'],
  ['1854','沿江争夺','湘军从湖南出兵，太平军从天京向西展开。双方在长江中游争夺水陆通道。'],
  ['1855-08-01','河道北徙','向南看旧河道经过的苏北，向北看洪水进入的山东。河道变迁和各地的武装冲突需要分别追踪。'],
  ['1856-10','内战与对外战事','广州战事再起时，长江内战尚未结束。清廷同时面对沿海防务与内地战局。'],
  ['1858-06','条约遇上战线','湘军已攻破九江，天京仍是太平天国的都城。长江上不同江段的局势，直接关系到通商条件。'],
  ['1860-06','江南与京津','太平军向苏南发展时，英法与清廷的换约争端仍未解决。上海的防务也牵动着下游各地。'],
  ['1860-10-24','京津与长江','北京换约之际，沿江战局仍未明朗。留意安庆与天京之间的水路。'],
  ['1861-09','战线向下游推移','从九江到安庆，湘军沿江东进。天京失去上游的重要屏障。'],
  ['1862-04-05','两路趋向江南','安庆从战场变成调兵的出发地。天京与上海之间的苏州，仍是太平军的重要据点。'],
  ['1863-03','长江与淮北','湘军在天京城外扎营，清军也在进攻皖北的捻军根据地。两处战场各有指挥体系。'],
  ['1863','苏南战局逆转','三年前太平军从天京向东进入苏州，如今淮军从上海向西推进。天京与苏南的联系受到打击。'],
  ['1864-07-19','回看长江十余年','太平军顺江建都，湘军从上游东进，淮军从上海向苏南推进。沿岸的通商与征税制度也在这些年改变。'],
  ['1864','战场转移','江宁的攻防告一段落，淮北和中原仍有战事。追踪清廷如何继续动员地方兵力与财源。'],
  ['1866','兵力与河防','捻军分兵扩大了战场。李鸿章调动淮军、增加马队，尝试用步骑配合与河防限制捻军机动。'],
  ['1868-01','两路战事','东捻军在江苏失败时，西捻军仍在北方活动。跟踪两支队伍要分开看日期和地点。'],
  ['1868-08','回看河防','黄河北徙早于这场围堵十余年。如今河流与渡口限制骑兵机动，清军的部署使这些障碍发挥作用。']
] as const;
export function riverContext(index:number){
  const current=scenes[index];
  if(!current.front && current.change?.id!=='sh-customs')return;
  const rows=milestones.slice(0,index+1);
  const phase=phases.filter(([stamp])=>rows.some(row=>scenes[row.index].date===stamp)).pop()!;
  const latest=new Map<string,typeof milestones[number]>();
  for(const row of rows){
    const track=row.change?.id==='sh-customs'||row.front==='上海县城'?'上海城与关':
      row.front==='第二次鸦片战争'?'外战交涉':
      row.front;
    if(track)latest.set(track,row);
  }
  return {phase,prior:rows.slice(0,-1).filter(row=>current.recall?.includes(scenes[row.index].date)),latest:[...latest].filter(([,row])=>row.index!==index && !row.treatyStep).reverse(),
    treaty:rows.filter(row=>row.treatyStep)};
}
export const stationLabels=scenes.map((_,i)=>String(i+1));
export const silkYears=[
  {end:1845,上海:6433,广州:6787},
  {end:1846,上海:15192,广州:3554},
  {end:1847,上海:21176,广州:1200}
];
export const economyStart=scenes.findIndex(s=>s.economy);
export const networkStart=scenes.findIndex(s=>s.link);
export const institutionStart=scenes.findIndex(s=>s.change);
// The evidence visible on this date is reconstructed on seek, including reverse seeks.
export function portStatus(day:string){
  if(day<nanjingTreaty.from)return [];
  return ports.map(site=>{
    const records=scenes.filter((s,i)=>s.site===site && events[i].date<=day && (s.trade==='open'||s.trade==='disputed'));
    return {site,records,status:records[records.length-1]?.trade??'listed'};
  });
}
const dataset:HistoryDataset={references:{history,control,sheets,provinces:Object.entries(provinceLabels).map(([name,lonLat])=>({id:name,name,lonLat,modernNote:""}))},regions,events,railways:[],units:[],characters:[],
  terrain:{rivers:waterways,mountains:[]},formations:[],factions:[],hqTimelines:[],
  forceBalance:[],garrisons:[],ordersOfBattle:[],campaignSnapshots:[]};
export const coast=createEra({...coverage,dataset,sheets,loaders:{}});

export const chapters=[
  {first:0,label:'1840–50 沿海与通商',years:[1842,1844,1846,1848]},
  {first:scenes.findIndex(s=>s.front),label:'1851–69 内外战事与洋务',years:[1854,1857,1860,1863,1866]},
  {first:networkStart,label:'1873–81 实业与交通',years:[1875,1877,1879,1881]},
  {first:economyStart,label:'1890–97 产业与金融',years:[1892,1894,1896]}
].map((row,i,rows)=>({...row,start:events[row.first].date,end:events[(rows[i+1]?.first??events.length)-1].date}));
