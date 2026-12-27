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
import chinaGeoJsonRaw from './chinaProvinces.geojson?raw';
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
export const chinaGeoJsonModern = JSON.parse(chinaGeoJsonRaw) as GeoJsonFeatureCollection;
export const chinaGeoJson1947 = JSON.parse(chinaGeoJson1947Raw) as GeoJsonFeatureCollection;

export const TIMELINE_START = '1945-08-01';
export const TIMELINE_END = '1951-11-01';
