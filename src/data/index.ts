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
  HistoricalEvent,
  HistoricalProvinceLabel,
  HistoryDataset,
  MilitaryUnit,
  RailwayLine,
  Region,
  TerrainData,
} from '../types/schema';

/**
 * Automatically loads and merges every JSON file placed inside `src/data/events/**`.
 * Splitting events by year/type (e.g. `1947/campaigns.json`, `1948/policies.json`)
 * keeps the dataset scalable with zero code changes.
 */
const eventModules = import.meta.glob('./events/**/*.json', {
  eager: true,
}) as Record<string, { default: HistoricalEvent[] } | HistoricalEvent[]>;

import { prepare } from '../engine/chronology';

function loadMergedEvents(): HistoricalEvent[] {
  const merged: HistoricalEvent[] = [];
  for (const mod of Object.values(eventModules)) {
    const list = Array.isArray(mod) ? mod : mod?.default;
    if (Array.isArray(list)) {
      merged.push(...list);
    }
  }
  return prepare(merged,(a,b)=>a.id.localeCompare(b.id));
}

export const dataset: HistoryDataset = {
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
  events: loadMergedEvents(),
  forceBalance: prepare(forceBalanceJson as ForceBalancePoint[]),
  garrisons: garrisonsJson as GarrisonRecord[],
  hqTimelines: hqTimelinesJson as HqTimeline[],
  ordersOfBattle: ordersOfBattleJson as OrderOfBattleEntry[],
  campaignSnapshots: campaignSnapshotsJson as CampaignSnapshot[],
  formations: formationsJson as FormationRecord[],
};

export const historicalProvinces = historicalProvincesJson as HistoricalProvinceLabel[];
const landMask=JSON.parse(landMaskRaw) as GeoJsonFeatureCollection;
export const chinaGeoJsonModern = JSON.parse(chinaGeoJsonRaw) as GeoJsonFeatureCollection;
export const chinaGeoJson1947 = JSON.parse(chinaGeoJson1947Raw) as GeoJsonFeatureCollection;

// Present-day coastline is a geographic reference only. Never infer new borders from city control.
const northeast={label:'东北政区',center:[125.3,45.0] as [number,number],zoom:2.8};
export const historicalSheets:Sheet[]=[
  {from:'1945-08-01',until:'1949-04-20',title:'东北省界参考',land:landMask,
    focus:northeast,reference:'现代轮廓参考',sources:['ne'],
    note:'部分省界沿用 1947 年示意资料。东北各地建制变化频繁，省名与驻控分别标注。',
    divisions:chinaGeoJson1947,retire:[]},
  {from:'1949-04-21',until:'1951-11-01',title:'东北区划已调整',land:landMask,
    focus:northeast,reference:'现代轮廓参考',sources:['hlj','ln'],
    note:'按 1949 年 4 月 21 日东北区划调整，撤下合江、嫩江、辽北、安东及原松江省界。松江省名保留，新增辽东、辽西和黑龙江省名。新界线待核。',
    divisions:chinaGeoJson1947,retire:['hp_songjiang']},
];

export const TIMELINE_START = '1945-08-01';
export const TIMELINE_END = '1951-11-01';
