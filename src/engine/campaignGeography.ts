import type {WorldState, Point} from '../types/schema';
import {projectLonLat} from './geoProjection';

export interface GeographyCue {
  note:string;
  anchors:Point[];
  source:string;
  river?:string;
  banks?:Point[];
  mountain?:string;
  pass?:Point & {name:string};
}

const pass={...projectLonLat([119.75,40]),name:'山海关'};
const leap='https://www.81.cn/js_208592/jdt_208593/16242129.html';

// Read already time-filtered crossings, including the staggered Yangtze start dates.
export function campaignGeography(world:WorldState,focus?:string):GeographyCue|undefined{
  const {activeEvents,activeCrossings,date}=world;
  const active=(id:string)=>(!focus||focus===id) && activeEvents.find(e=>e.id===id);
  const crossings=(...ids:string[])=>activeCrossings.filter(c=>ids.includes(c.id));
  const north=active('evt_1947_sanxia_sibao');
  if(north && north.childStages?.some(s=>['stage_sx_1','stage_sx_2','stage_sx_3'].includes(s.id)
      && s.date<=date && date<=(s.endDate??s.date))){
    return {anchors:[world.regions.dehui,world.regions.jiutai],note:'“江南”指松花江以南 · 德惠、九台附近为第二松花江',river:'river_songhua_upper',
      banks:crossings('cp_songhua_1','cp_songhua_2'),source:'https://dfz.jl.gov.cn/zsjl/201804/t20180408_5216330.html'};
  }
  if(active('evt_1949_crossing')){
    const banks=crossings('cp_mid','cp_west','cp_east');
    if(banks.length)return {anchors:banks,note:banks.length===3?'沿长江由西向东看安庆、芜湖、江阴三段':'中路从芜湖附近渡过长江',
      banks,river:'river_yangtze',source:'https://yht.nanjing.gov.cn/rednanjing/hsjy/dsdbknew/wshm/202504/t20250410_5116707.html'};
  }
  const south=active('evt_1947_dabieshan_leap');
  if(south||active('evt_1947_luxinan')){
    const banks=crossings('cp_yellow_river_lxn_1947');
    if(banks.length)return {anchors:banks,river:'river_yellow',banks,source:leap,note:'从黄河北岸向南看鲁西南渡河地带'};
    if(south && crossings('cp_ruhe_1947').length)return {anchors:crossings('cp_ruhe_1947'),note:'汝河渡点在淮河以北 · 前有河流，后有追兵',source:leap};
    if(south && date>='1947-08-27')return {anchors:[world.regions.dabieshan],mountain:'mtn_dabieshan',river:'river_huai',source:leap,
      note:'过淮河后向南看大别山 · 山区是南进行动的落脚点'};
  }
  if(active('evt_1948_liaoshen')||active('evt_1948_pingjin')){
    return {anchors:[pass,world.regions.jinzhou],pass,mountain:'mtn_yanshan',source:'https://whly.ln.gov.cn/whly/mtjj/2024040315070565873/index.shtml',
      note:'山海关与锦州之间，山地和渤海夹出辽西走廊'};
  }
}
