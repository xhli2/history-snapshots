export type FactionId = 'cpc' | 'kmt' | 'local' | 'neutral' | string;

export interface Faction {
  id: FactionId;
  name: string;
  shortName: string;
  color: string;
  surfaceColor: string;
  covertColor: string;
  borderColor: string;
  textColor: string;
  description: string;
}

export type LonLat = [number, number]; // [longitude, latitude] in WGS84

export interface Point {
  x: number;
  y: number;
}

export type SourceType = 'archive' | 'chronicle' | 'monograph' | 'memoir' | 'reference';

export interface SourceCitation {
  date?: string;
  title: string;
  author?: string;
  type?: SourceType;
  note?: string;
  /** Optional authoritative external reference URL */
  url?: string;
}

export type ConfidenceLevel = 'confirmed' | 'estimated' | 'disputed';

export type EventCategory = 'campaign' | 'conference' | 'policy' | 'character';

export type InspectorTab = 'region' | 'event' | 'unit';

export type PlaceNameMode = 'historical' | 'modern';

export interface LayerVisibility {
  voronoi: boolean;
  contact: boolean;
  governmentSeats: boolean;
  terrain: boolean;
  zones: boolean;
  cityStats: boolean;
  transport: boolean;
  military: boolean;
  allUnits: boolean;
  unitLabels: boolean;
  policy: boolean;
  historicalProvinces: boolean;
}

export interface HistoricalProvinceLabel {
  id: string;
  name: string;
  modernNote: string;
  lonLat: LonLat;
  priority?: 'primary' | 'secondary';
}

export interface EconomyBreakdown {
  industrial: number;
  commerceRail: number;
  agriculture: number;
  warModifier: number;
}

export interface Region {
  id: string;
  name: string;
  historicalName: string;
  modernName: string;
  historicalShortName: string;
  names?: { date: string; short: string; full: string; source: string }[];
  modernShortName: string;
  province: string;
  historicalProvince: string;
  modernProvince: string;
  lonLat: LonLat;
  labelOffset?: [number, number];
  polygonLonLat?: LonLat[];
  radius: number;
  /** Optional max Voronoi influence radius in SVG pixels to stop edge bleed */
  maxInfluenceRadius?: number;
  /** Hide from national view & Voronoi to keep national map uncluttered; show in Campaign Focus mode */
  theaterOnly?: boolean;
  /** Minor battlefield/micro-node rendered as understated neutral dot with hover/select-only label */
  isMinor?: boolean;
  /** Optional campaign ID that owns this micro-node */
  campaignId?: string;
  neighbors: string[];
  initialPointOwner: FactionId;
  initialSurfaceOwner: FactionId;
  initialTroopsWan: number | null;
  troopsDisplay?: string;
  troopsScope?: string;
  economyBreakdown: EconomyBreakdown;
  importance?: 'capital' | 'major' | 'hub' | 'base' | 'frontier' | 'battlefield';
  note?: string;
  confidence?: ConfidenceLevel;
  confidenceNote?: string;
  sources?: SourceCitation[];
}

export interface SubUnit {
  name: string;
  commander?: string;
  troopsWan?: number;
  note?: string;
}

export type CommandSymbol = 'square' | 'diamond' | 'triangle' | 'circle';

export type TransferMode = 'rail' | 'march' | 'sea' | 'air';

export type LineageRelationType = 'rename' | 'reorganize' | 'split' | 'merge';

export interface UnitLineageRef {
  unitId: string;
  type: LineageRelationType;
  note?: string;
}

export interface CrossingPoint {
  startDate?: string; // 默认随所属阶段开始
  id: string;
  lonLat: LonLat;
  label: string;
}

export interface ActiveCrossingPoint {
  id: string;
  x: number;
  y: number;
  label: string;
}

export type StageBattleKind = 'landing' | 'arrival' | 'ambush' | 'siege' | 'supply' | 'victory' | 'retreat' | 'peaceful';

export interface StageBattleMarker {
  /** Optional explicit coordinate; defaults to stage.regionId coordinate */
  lonLat?: LonLat;
  kind: StageBattleKind;
  label: string;
  eliminatedNote?: string;
  factionId?: FactionId;
}

export interface ActiveStageBattle {
  siteOnly?: boolean;
  fromMarker?: boolean;
  actors?: string[];
  targets?: string[];
  id: string;
  eventId: string;
  stageId: string;
  x: number;
  y: number;
  kind: StageBattleKind | 'objective' | 'sail' | 'blocking' | 'assault' | 'engage';
  label: string;
  eliminatedNote?: string;
  factionId?: FactionId;
  date: string;
  endDate: string;
  progress: number;
}

export interface BlockadeLine {
  id: string;
  label: string;
  coords: LonLat[];
  /** Date (YYYY-MM-DD) when advancing troops push through and break this defense line */
  breakDate?: string;
}

export interface ActiveBlockadeLine {
  id: string;
  label: string;
  points: Point[];
  broken: boolean;
  /** 0..1 flash pulse around breakDate */
  flashIntensity: number;
}

export interface CommandGroup {
  id: string;
  label: string;
  symbol: CommandSymbol;
  accentColor: string;
}

export interface UnitKeyframe {
  date: string;
  lonLat?: LonLat;
  regionId?: string;
  label?: string;
  mission?: string;
  encircled?: boolean;
  spotted?: boolean;
  troopsWan?: number;
  transferMode?: TransferMode;
  /** Optional railway line id from railways.json to snap movement along real track vertices */
  railRouteId?: string;
  transportNote?: string;
}

export interface MilitaryUnit {
  id: string;
  shortLabel: string;
  fullName: string;
  factionId: FactionId;
  initialRegionId: string;
  initialLocationLabel?: string;
  initialLonLat?: LonLat;
  initialTroopsWan: number;
  troopsDisplay?: string;
  troopsScope?: string;
  initialSpotted?: boolean;
  /** Lifecycle visibility bounds (YYYY-MM-DD) */
  activeFrom: string;
  activeUntil: string;
  commandGroup?: CommandGroup;
  parentUnitId?: string;
  role?: 'main' | 'detachment' | 'blocking';
  /** Hide map counter while stationary/garrisoned inside a city (still shown in city card) */
  hideWhenGarrisoned?: boolean;
  /** Optional campaign event id that scopes this formation to Campaign Focus Mode */
  campaignId?: string;
  /** Multi-leg animated keyframes interpolated smoothly as user scrubs timeline */
  keyframes?: UnitKeyframe[];
  outcome?: UnitOutcome;
  factionTransitions?: { date: string; factionId: FactionId; transitionType?: 'uprising' | 'surrender' | 'reorganize' | 'peaceful'; note?: string }[];
  nameTransitions?: { date: string; name: string; fullName?: string; note?: string }[];
  politicalAffiliation?: string;
  operationalCommand?: string;
  resolvedAt?: string;
  outcomeLabel?: string;
  predecessors?: UnitLineageRef[];
  successors?: UnitLineageRef[];
  /** Label offset in pixels relative to unit icon to avoid crowding */
  labelOffset?: [number, number];
  commander?: string;
  equipment?: string;
  transportNote?: string;
  mission?: string;
  historicalNote?: string;
  subUnits?: SubUnit[];
  confidence?: ConfidenceLevel;
  confidenceNote?: string;
  sources?: SourceCitation[];
}

export interface RailwaySegment {
  service?: { from:string; until:string; source:string }[];
  disruption?: { date: string; label: string; source: string };
  id: string;
  fromRegionId: string;
  toRegionId: string;
  coords: LonLat[];
}

export interface RailwayLine {
  id: string;
  name: string;
  note?: string;
  strategicNote: string;
  segments: RailwaySegment[];
}

export interface TerrainRiver {
  id: string;
  name: string;
  coords: LonLat[];
}

export interface TerrainMountain {
  id: string;
  name: string;
  coords: LonLat[];
}

export interface TerrainData {
  rivers: TerrainRiver[];
  mountains: TerrainMountain[];
}

export type PixelAvatarKey =
  | 'mao'
  | 'zhou'
  | 'chiang'
  | 'liu_deng'
  | 'star'
  | 'scroll';

export interface CharacterDef {
  sources?: SourceCitation[];
  id: string;
  name: string;
  title: string;
  factionId: FactionId;
  avatarId?: PixelAvatarKey;
  description: string;
  activeFrom?: string;
  activeUntil?: string;
  roles?: { from: string; to: string; title: string }[];
  commandUnitIds?: string[];
  historicalNote?: string;
}

export type DatePrecision = 'day' | 'month' | 'season' | 'year';

export type EventType =
  | 'character_move'
  | 'policy'
  | 'military_move'
  | 'region_update'
  | 'encirclement'
  | 'conference'
  | 'theater_campaign';

export interface RegionDeltaPatch {
  effectiveDate?: string;
  regionId: string;
  owner?: FactionId;
  pointOwner?: FactionId;
  surfaceOwner?: FactionId;
  troopsWanDelta?: number;
  troopsWanSet?: number;
  warModifierDelta?: number;
  industrialDelta?: number;
  commerceRailDelta?: number;
  agricultureDelta?: number;
  label?: string;
}

export interface CharacterMovePatch {
  characterId: string;
  fromRegionId: string;
  toRegionId: string;
  travelDays?: number;
  badgeText?: string;
  waypointsLonLat?: LonLat[];
}

export interface SubUnitUpdate {
  name: string;
  commander?: string;
  troopsWan?: number;
  note?: string;
}

export interface MilitaryMovePatch {
  unitId: string;
  fromRegionId: string;
  toRegionId: string;
  travelDays?: number;
  spottedDuringMove: boolean;
  spottedOnArrival?: boolean;
  encirclement?: boolean;
  troopsWanDelta?: number;
  capturePointOnArrival?: boolean;
  captureSurfaceOnArrival?: boolean;
  routeLabel?: string;
  missionUpdate?: string;
  subUnitUpdates?: SubUnitUpdate[];
}

export interface PolicyPatch {
  policyId: string;
  policyName: string;
  factionId: FactionId;
  affectedRegionIds: string[];
  badgeText: string;
  highlightColor?: string;
  regionDeltas: RegionDeltaPatch[];
}

export type EncirclementTask = 'siege' | 'blocking';

export interface EncirclementArcSegment {
  id: string;
  startAngle: number;
  endAngle: number;
  task: EncirclementTask;
  label: string;
  troopsDisplay: string;
  unitId: string;
}

export interface ForceBalancePoint {
  date: string;
  kmtWan: number;
  cpcWan: number;
  note?: string;
  /** Optional explanation of personnel counting methodology */
  statisticalBasis?: string;
  confidence?: ConfidenceLevel;
  sources?: SourceCitation[];
}

export type UnitOutcome = 'eliminated' | 'defected' | 'peaceful' | 'withdrew';

export interface EncirclementPatch {
  regionId: string;
  unitIds?: string[];
  label: string;
  ringColor?: string;
  /** 1: converging arrows, 2: contracting pocket ring, 3: dissipation */
  stage?: 1 | 2 | 3;
  convergingFromRegionIds?: string[];
  blockingPointLonLat?: LonLat;
  blockingLabel?: string;
}

export interface EventPatches {
  characterMove?: CharacterMovePatch;
  militaryMove?: MilitaryMovePatch;
  policy?: PolicyPatch;
  regionUpdates?: RegionDeltaPatch[];
  encirclement?: EncirclementPatch;
}

export interface CampaignStage {
  sources?: SourceCitation[];
  encircledUnitIds?: string[];
  breakoutAngle?: number;
  pursuit?: boolean;
  actionLabel?: string;
  resultDate?: string;
  id: string;
  date: string;
  endDate?: string;
  title: string;
  summary: string;
  regionId?: string;
  encirclementStage?: 1 | 2 | 3;
  convergingFromRegionIds?: string[];
  blockingPointLonLat?: LonLat;
  blockingLabel?: string;
  arcSegments?: EncirclementArcSegment[];
  supplyFromRegionId?: string;
  supplyLabel?: string;
  /** Optional stage-specific label offset to avoid text collisions */
  labelOffset?: [number, number];
  /** Optional river-crossing ripple points (e.g. Yangtze River crossing) */
  crossingPoints?: CrossingPoint[];
  /** Optional blockade/defense lines that flash and break as troops push through */
  blockadeLines?: BlockadeLine[];
  /** Optional stage-synchronized battlefield pulse & eliminated/outcome callout */
  battleMarker?: StageBattleMarker;
  unitIds?: string[];
  targetUnitIds?: string[];
  parallelGroup?: string;
  operationType?: 'main_phase' | 'parallel_operation' | 'coordinated_operation';
}

export interface HistoricalEvent {
  id: string;
  date: string;
  endDate?: string;
  type: EventType;
  category: EventCategory;
  title: string;
  summary: string;
  regionIds?: string[];
  milestone?: boolean;
  milestoneLabel?: string;
  factionId?: FactionId;
  parentId?: string;
  parentEventId?: string;
  datePrecision?: DatePrecision;
  childStages?: CampaignStage[];
  resolutions?: string[];
  relatedEventIds?: string[];
  /** Campaign Focus Mode metadata */
  theaterCenterLonLat?: LonLat;
  theaterZoom?: number;
  theaterLabel?: string;
  confidence: ConfidenceLevel;
  confidenceNote?: string;
  sources: SourceCitation[];
  patches: EventPatches;
}

export interface ActivePolicyBadge {
  eventId: string;
  policyName: string;
  factionId: FactionId;
  badgeText: string;
  warModifierDelta: number;
  troopsWanDelta: number;
  highlightColor?: string;
  endDate?: string;
}

export interface RegionState {
  region: Region;
  pointOwner: FactionId;
  surfaceOwner: FactionId;
  surfaceAtDawn?: FactionId;
  troopsWan: number | null;
  economyBreakdown: EconomyBreakdown;
  economyTotal: number;
  activePolicies: ActivePolicyBadge[];
  activeGarrisons: GarrisonRecord[];
  recentDeltaText?: string;
  siegeTargets?: string[];
  encircledLabel?: string;
  encircledColor?: string;
  encirclementStage?: 1 | 2 | 3;
  siegeProgress?: number;
  breakoutAngle?: number;
  encircledLabelOffset?: [number, number];
  convergingFromPoints?: Point[];
  blockingPoint?: Point;
  blockingLabel?: string;
  arcSegments?: EncirclementArcSegment[];
  supplyFromPoint?: Point;
  supplyLabel?: string;
  isHighlighted: boolean;
  x: number;
  y: number;
}

export interface UnitState {
  unit: MilitaryUnit;
  active: boolean;
  x: number;
  y: number;
  lonLat: LonLat;
  troopsWan: number;
  spotted: boolean;
  moving: boolean;
  fromPoint?: Point;
  toPoint?: Point;
  trailPoints?: Point[];
  actionTrail?: {eventId:string; context?:{note:string;url:string}; milestones:(Point & {unitId:string; date:string; label:string; source:string; url:string})[]; kind:'march'|'pursuit'|'withdraw'; points:Point[]; label?:string; targets:string[]};
  pathPoints?: Point[];
  railMovement?: {id:string;name:string};
  progress: number;
  routeLabel?: string;
  transferMode?: TransferMode;
  encircled: boolean;
  currentRegionId: string | null;
  locationType?: 'city' | 'nearby' | 'field';
  currentLocationLabel?: string;
  currentName?: string;
  currentFullName?: string;
  currentTransitionType?: 'uprising' | 'surrender' | 'reorganize' | 'peaceful';
  currentTransitionNote?: string;
  currentFactionId?: FactionId;
  strengthTier?: 'unknown' | 'small' | 'medium' | 'large' | 'huge';
  strengthScale?: number;
  isResolvedExit?: boolean;
  lifecycleFadeOpacity?: number;
  lifecycleScale?: number;
  mission?: string;
  subUnits: SubUnit[];
  introLabelOpacity?: number;
  resolutionProgress?: number;
  inResolutionWindow?: boolean;
  eventId?: string;
}

export interface CharacterState {
  character: CharacterDef;
  x: number;
  y: number;
  opacity: number;
  moving: boolean;
  fromPoint?: Point;
  toPoint?: Point;
  waypoints?: Point[];
  progress: number;
  badgeText?: string;
  eventTitle: string;
  eventId: string;
}

export interface EraReferences {
  history: typeof import('../engine/historicalContext').defaultHistory;
  control: typeof import('../engine/control').defaultControl;
  sheets: import('../engine/atlas').Sheet[];
  provinces: HistoricalProvinceLabel[];
}

export interface WorldState {
  references: EraReferences;
  railways: RailwayLine[];
  date: string;
  dayFraction?: number;
  dayIndex: number;
  regions: Record<string, RegionState>;
  units: UnitState[];
  characters: CharacterState[];
  activeEvents: HistoricalEvent[];
  appliedEventIds: string[];
  activeCrossings: ActiveCrossingPoint[];
  activeBlockadeLines: ActiveBlockadeLine[];
  activeStageBattles: ActiveStageBattle[];
  activeHqs: ActiveHqState[];
}

export interface GarrisonRecord {
  sources?: SourceCitation[];
  id: string;
  regionId: string;
  from: string;
  to: string;
  factionId: FactionId;
  unitName: string;
  leaders: string[];
  troopsDisplay?: string;
  note?: string;
}

export interface HqWaypoint {
  date: string;
  lonLat: LonLat;
  label?: string;
}

export interface HqStage {
  useRegionName?: boolean;
  from: string;
  to: string;
  regionId: string;
  locationLabel: string;
  leaderLabel: string;
  note?: string;
  waypoints?: HqWaypoint[];
}

export interface HqTimeline {
  id: string;
  name: string;
  shortLabel: string;
  factionId: FactionId;
  stages: HqStage[];
}

export interface ActiveHqState {
  timeline: HqTimeline;
  currentStage: HqStage;
}

export interface HistoryDataset {
  references: EraReferences;
  factions: Faction[];
  regions: Region[];
  units: MilitaryUnit[];
  characters: CharacterDef[];
  railways: RailwayLine[];
  terrain: TerrainData;
  events: HistoricalEvent[];
  forceBalance: ForceBalancePoint[];
  garrisons: GarrisonRecord[];
  hqTimelines: HqTimeline[];
  ordersOfBattle: OrderOfBattleEntry[];
  campaignSnapshots: CampaignSnapshot[];
  formations: FormationRecord[];
}

export type FormationLevel = 'hq' | 'field_army' | 'army_group' | 'military_region' | 'column' | 'corps' | 'division';

export interface FormationRecord {
  reorganization?: { month:string; after:string; name:string };
  id: string;
  name: string;
  factionId: FactionId;
  level: FormationLevel;
  parentFormationId?: string | null;
  linkedUnitIds?: string[];
  validFrom: string;
  validUntil: string;
  note?: string;
  confidence: ConfidenceLevel;
  sources: SourceCitation[];
}

export interface OrderOfBattleEntry {
  commandLinks?: {kind:'战役指挥'|'临时配属'|'协同作战';units:string[];text:string;from?:string;to?:string}[];
  id: string;
  eventId: string;
  /** Optional stage association (e.g. Huaihai stage_hh_nian_zhuang / shuangduiji / chenguanzhuang) */
  stageId?: string;
  sideFactionId: FactionId;
  formationUnitId?: string | null;
  displayName: string;
  commander?: string;
  role: string;
  /** Key subordinate columns/corps summary for display */
  subUnitsNote?: string;
  strengthWan: number | null;
  strengthBasis: string;
  confidence: ConfidenceLevel;
  sources: SourceCitation[];
  note?: string;
}

export interface CampaignSnapshotSide {
  engagedWan: number | null;
  casualtiesWan: number | null;
  capturedWan: number | null;
  uprisingWan: number | null;
  reorganizedWan: number | null;
}

export interface CampaignSnapshot {
  comparison?: { scope: string; source: string; scopeSource?: string; smallerWinner?: 'cpc' | 'kmt' };
  id: string;
  eventId: string;
  stageId?: string;
  phase: 'pre' | 'mid' | 'post';
  date: string;
  label: string;
  cpc: CampaignSnapshotSide;
  kmt: CampaignSnapshotSide;
  strengthBasis: string;
  confidence: ConfidenceLevel;
  sources: SourceCitation[];
  note?: string;
}

export interface GeoJsonGeometry {
  type: 'Polygon' | 'MultiPolygon' | 'LineString' | 'MultiLineString' | 'Point';
  coordinates: unknown;
}

export interface GeoJsonFeature {
  type: 'Feature';
  properties?: Record<string, unknown>;
  geometry: GeoJsonGeometry;
}

export interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  features: GeoJsonFeature[];
}
