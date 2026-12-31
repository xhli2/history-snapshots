import {defaultHistory} from '../engine/historicalContext';
import {defaultControl} from '../engine/control';
import factionsJson from './factions.json';
import regionsJson from './regions.json';
import unitsJson from './units.json';
import charactersJson from './characters.json';
import railwaysJson from './railways.json';
import terrainJson from './terrain.json';
import forceBalanceJson from './forceBalance.json';
import garrisonsJson from './garrisons.json';
import hqTimelinesJson from './hqTimelines.json';
import ordersOfBattleJson from './ordersOfBattle.json';
import campaignSnapshotsJson from './campaignSnapshots.json';
import formationsJson from './formations.json';
import historicalProvincesJson from './historicalProvinces.json';
import landMaskRaw from './landMask.geojson?raw';
import chinaGeoJsonRaw from './chinaProvinces.geojson?raw';
import type {Sheet} from '../engine/atlas';
import chinaGeoJson1947Raw from './chinaProvinces1947.geojson?raw';
import type {
  CharacterDef,
  Faction,
  ForceBalancePoint,
  GarrisonRecord,
  HqTimeline,
  OrderOfBattleEntry,
  CampaignSnapshot,
  FormationRecord,
  GeoJsonFeatureCollection,
  HistoricalProvinceLabel,
  HistoryDataset,
  MilitaryUnit,
  RailwayLine,
  Region,
  TerrainData,
} from '../types/schema';

import {prepare} from '../engine/chronology';
import {catalog,loaders} from './eventSource';
import {createEra} from '../engine/era';

export const historicalProvinces = historicalProvincesJson as HistoricalProvinceLabel[];
const landMask=JSON.parse(landMaskRaw) as GeoJsonFeatureCollection;
export const chinaGeoJsonModern = JSON.parse(chinaGeoJsonRaw) as GeoJsonFeatureCollection;
export const chinaGeoJson1947 = JSON.parse(chinaGeoJson1947Raw) as GeoJsonFeatureCollection;

// Present-day coastline is a geographic reference only. Never infer new borders from city control.
const northeast={label:'东北政区',center:[125.3,45.0] as [number,number],zoom:2.8};
// Only reviewed layer IDs. Ordinary polygon outlines in the mixed file are not dated boundaries.
const historicalLines=[
  ...['hp_rehe','hp_chahar','hp_suiyuan','hp_xikang'].map(id=>({id})),
  ...['hp_songjiang','hp_hejiang','hp_nenjiang','hp_liaobei','hp_andong'].map(id=>({id,until:'1949-04-20'}))
];
export const historicalSheets:Sheet[]=[
  {from:'1945-08-01',until:'1949-04-20',title:'东北省界参考',land:landMask,
    focus:northeast,reference:'现代轮廓参考',sources:['ne'],
    note:'部分省界沿用 1947 年示意资料。东北各地建制变化频繁，省名与驻控分别标注。',
    divisions:chinaGeoJson1947,lines:historicalLines,retire:[]},
  {from:'1949-04-21',until:'1951-11-01',title:'东北区划已调整',land:landMask,
    focus:northeast,reference:'现代轮廓参考',sources:['hlj','ln'],
    note:'按 1949 年 4 月 21 日东北区划调整，撤下合江、嫩江、辽北、安东及原松江省界。松江省名保留，新增辽东、辽西和黑龙江省名。新界线待核。',
    divisions:chinaGeoJson1947,lines:historicalLines,retire:['hp_songjiang']},
];

export const TIMELINE_START = '1945-08-01';
export const TIMELINE_END = '1951-11-01';

export const dataset: HistoryDataset = {
  references:{history:defaultHistory,control:defaultControl,sheets:historicalSheets,provinces:historicalProvinces},
  factions: factionsJson as Faction[],
  regions: regionsJson as Region[],
  units: (unitsJson as MilitaryUnit[]).map(unit=>({
    ...unit,
    keyframes:unit.keyframes && prepare(unit.keyframes),
    factionTransitions:unit.factionTransitions && prepare(unit.factionTransitions),
    nameTransitions:unit.nameTransitions && prepare(unit.nameTransitions),
  })),
  characters: charactersJson as CharacterDef[],
  railways: railwaysJson as RailwayLine[],
  terrain: terrainJson as TerrainData,
  events: prepare(catalog,(a,b)=>a.id.localeCompare(b.id)),
  forceBalance: prepare(forceBalanceJson as ForceBalancePoint[]),
  garrisons: garrisonsJson as GarrisonRecord[],
  hqTimelines: hqTimelinesJson as HqTimeline[],
  ordersOfBattle: ordersOfBattleJson as OrderOfBattleEntry[],
  campaignSnapshots: campaignSnapshotsJson as CampaignSnapshot[],
  formations: formationsJson as FormationRecord[],
};

export const currentEra=createEra({from:TIMELINE_START,until:TIMELINE_END,dataset,sheets:historicalSheets,loaders});
export const eventYears=currentEra.years;
