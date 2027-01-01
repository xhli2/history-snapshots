import {useMapGesture} from './mapGesture';
import {actionQueue,shortEvent} from '../engine/concurrent';
import { activeParent } from '../engine/command';
import { railwayEntry, supportDirections, totals } from '../engine/support';
import { SupportFlow } from './SupportFlow';
import {CivicMark} from './Civic';
import {civicLabel,templates} from '../engine/civic';
import { type LifeEntry, supportFor, economyRecord, seatTrail, politicalStep, civicLink, civicMarkers, civicRecord, civicKind, lastRecord, railwayProgress } from '../engine/life';
import { sectorInfo } from './SectorDiagram';
import { CampaignGuide, type GuideControls } from './CampaignGuide';
import type { Destination } from '../engine/navigation';
import { hotspotLabels, campaignBattles, anchoredPan, labelSpace, cityLabelMetrics, zoomPresets, assaultGlyph, mapPeriod, mapDetail, blockingSymbols, guideFrame, routeDirections, marchCues, movementStyles, focusUnitName } from '../engine/mapLayout';
import {RailSegments} from './RailSegments';
import {campaignGeography} from '../engine/campaignGeography';
import {fitLand, sheetAt, divisionsAt, geometryDate} from '../engine/atlas';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CommandSymbol,
  EncirclementArcSegment,
  Faction,
  GeoJsonFeatureCollection,
  HistoricalEvent,
  LayerVisibility,
  PlaceNameMode,
  Point,
  RegionState,
  TerrainData,
  UnitState,
  WorldState,
} from '../types/schema';
import {
  DEFAULT_CHINA_PROJECTION,
  geoJsonGeometryToPath,
  lineToSvgPath,
  projectLonLat,
} from '../engine/geoProjection';
import { computeVoronoiCells, contactLayers } from '../engine/voronoi';
import { addDays,formatTroopsWan } from '../engine/timelineEngine';

function cpcHqStarPose(worldState: WorldState, labelScale: number) {
  const cpcHq = worldState.activeHqs?.find((h) => h.timeline.id === 'hq_cpc');
  if (!cpcHq) return null;
  const st = cpcHq.currentStage;
  let wpLabel = st.locationLabel;
  const allWps: Array<{ date: string; lonLat: [number, number]; label?: string }> = [];
  for (const sItem of cpcHq.timeline.stages) {
    if (sItem.waypoints && sItem.waypoints.length > 0) {
      for (const wp of sItem.waypoints) {
        allWps.push({ date: wp.date, lonLat: wp.lonLat, label: wp.label || sItem.locationLabel });
      }
      const lastWp = sItem.waypoints[sItem.waypoints.length - 1];
      if (lastWp.date < sItem.to) {
        allWps.push({ date: sItem.to, lonLat: lastWp.lonLat, label: lastWp.label || sItem.locationLabel });
      }
    } else {
      const sReg = worldState.regions[sItem.regionId];
      if (sReg) {
        allWps.push({ date: sItem.from, lonLat: sReg.region.lonLat, label: sItem.locationLabel });
        allWps.push({ date: sItem.to, lonLat: sReg.region.lonLat, label: sItem.locationLabel });
      }
    }
  }
  allWps.sort((a, b) => a.date.localeCompare(b.date));
  const s = Math.max(0.55, Math.min(1.0, labelScale * 1.15));
  const isShaanbei = worldState.date >= '1947-03-18' && worldState.date <= '1948-03-22';
  let starX: number;
  let starY: number;
  if (allWps.length >= 2) {
    const curMs = Date.parse(worldState.date + 'T00:00:00Z') + (worldState.dayFraction ?? 0) * 86400000;
    let ll: [number, number] = allWps[allWps.length - 1].lonLat;
    wpLabel = allWps[allWps.length - 1].label || st.locationLabel;
    if (curMs <= Date.parse(allWps[0].date + 'T00:00:00Z')) {
      ll = allWps[0].lonLat;
      wpLabel = allWps[0].label || st.locationLabel;
    } else {
      for (let i = 0; i < allWps.length - 1; i++) {
        const a = allWps[i];
        const b = allWps[i + 1];
        const aMs = Date.parse(a.date + 'T00:00:00Z');
        const bMs = Date.parse(b.date + 'T00:00:00Z');
        if (curMs >= aMs && curMs <= bMs) {
          const span = Math.max(1, bMs - aMs);
          const t = Math.max(0, Math.min(1, (curMs - aMs) / span));
          ll = [a.lonLat[0] + (b.lonLat[0] - a.lonLat[0]) * t, a.lonLat[1] + (b.lonLat[1] - a.lonLat[1]) * t];
          wpLabel = t < 1 ? (a.label || st.locationLabel) : (b.label || st.locationLabel);
          break;
        }
      }
    }
    const pt = projectLonLat(ll);
    starX = pt.x + (isShaanbei ? -16 * s : 1.5);
    starY = pt.y + (isShaanbei ? -16 * s : -9 * s);
  } else {
    const reg = worldState.regions[st.regionId];
    if (!reg) return null;
    starX = reg.x + 1.5;
    starY = reg.y - 9 * s;
  }
  return { x: starX, y: starY, scale: s, label: wpLabel, regionId: st.regionId, from: st.from, to: st.to };
}

interface StrategyMapProps {
  compareBase?: Record<string,RegionState>;
  pulse?:import('../engine/playback').TurningPoint;
  camera: React.MutableRefObject<{zoom:number;pan:Point}>;
  restoredCamera?: {zoom:number;pan:Point};
  guide: GuideControls | null;
  destination: Destination;
  isPlaying: boolean;
  worldState: WorldState;
  factions: Faction[];
  geoJsonModern: GeoJsonFeatureCollection;
  terrain: TerrainData;
  placeNameMode: PlaceNameMode;
  layers: LayerVisibility;
  onToggleLayer: (key: keyof LayerVisibility) => void;
  selectedRegionId: string | null;
  selectedUnitId: string | null;
  selectedRailwayId: string | null;
  onSelectRegion: (regionId: string) => void;
  onSelectUnit: (unitId: string) => void;
  onSelectRailway: (railwayId: string | null) => void;
  onLifeEntry: (item:LifeEntry)=>void;
  onCivicEvent: (id:string)=>void;
  onPauseReading: ()=>void;
  onOpenEventsForRegion: (regionId: string) => void;
  focusedCampaign: HistoricalEvent | null;
  onEnterCampaign: (campaignId: string) => void;
  onExitCampaign: () => void;

  highlightedUnitIds?: string[] | null;
}

const emptyGeo:GeoJsonFeatureCollection={type:"FeatureCollection",features:[]};
const MAX_ZOOM = 7.5;

const LAYER_BUTTONS: { key: keyof LayerVisibility; label: string }[] = [
  { key: 'contact', label: '推算接触线' },
  { key: 'voronoi', label: '影响范围' },
  { key: 'governmentSeats', label: '政府中枢（不含党机关）' },
  { key: 'terrain', label: '山川地形' },
  { key: 'zones', label: '城市点' },
  { key: 'cityStats', label: '城市数值' },
  { key: 'transport', label: '铁路干线' },
  { key: 'military', label: '军事行动' },
  { key: 'unitLabels', label: '部队名称' },
  { key: 'allUnits', label: '常驻部队' },
  { key: 'policy', label: '政经民生' },
  { key: 'historicalProvinces', label: '历史省名' },
];

const CommandIcon: React.FC<{
  symbol: CommandSymbol;
  x: number;
  y: number;
  size: number;
  fill: string;
  stroke: string;
  strokeWidth?: number;
  strokeDasharray?: string;
}> = ({ symbol, x, y, size, fill, stroke, strokeWidth = 1.4, strokeDasharray }) => {
  const half = size / 2;
  if (symbol === 'square') {
    return (
      <rect
        x={x - half}
        y={y - half}
        width={size}
        height={size}
        rx={1.5}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={strokeDasharray}
      />
    );
  }
  if (symbol === 'diamond') {
    const pts = `${x},${y - half - 1.5} ${x + half + 1.5},${y} ${x},${y + half + 1.5} ${x - half - 1.5},${y}`;
    return (
      <polygon
        points={pts}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={strokeDasharray}
      />
    );
  }
  if (symbol === 'triangle') {
    const pts = `${x},${y - half - 1.5} ${x + half + 1.6},${y + half + 0.8} ${x - half - 1.6},${y + half + 0.8}`;
    return (
      <polygon
        points={pts}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={strokeDasharray}
      />
    );
  }
  return (
    <circle
      cx={x}
      cy={y}
      r={half + 0.5}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeDasharray={strokeDasharray}
    />
  );
};

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, endDeg);
  const span = Math.abs(endDeg - startDeg);
  const largeArc = span > 180 ? 1 : 0;
  const sweep = endDeg >= startDeg ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${largeArc} ${sweep} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function lerpHexColor(a: string, b: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const pa = a.replace('#', '');
  const pb = b.replace('#', '');
  const ra = parseInt(pa.slice(0, 2), 16);
  const ga = parseInt(pa.slice(2, 4), 16);
  const ba = parseInt(pa.slice(4, 6), 16);
  const rb = parseInt(pb.slice(0, 2), 16);
  const gb = parseInt(pb.slice(2, 4), 16);
  const bb = parseInt(pb.slice(4, 6), 16);
  const r = Math.round(ra + (rb - ra) * clamped);
  const g = Math.round(ga + (gb - ga) * clamped);
  const bl = Math.round(ba + (bb - ba) * clamped);
  return `rgb(${r}, ${g}, ${bl})`;
}

function mapUnitName(u: UnitState) {
  const name = u.currentName ?? u.unit.shortLabel;
  return u.actionTrail?.label ? name + ' · ' + u.actionTrail.label : name;
}

function pocketLabelOffset(r: RegionState) {
  const radius = ((r.encirclementStage ?? 2) === 2 ? 20 : 17) + 5 * (1 - (r.siegeProgress ?? 1));
  return r.encircledLabelOffset ?? [0, radius + 14];
}

export const StrategyMap: React.FC<StrategyMapProps> = ({
  compareBase,pulse,camera, restoredCamera, destination, guide,
  isPlaying,
  worldState,
  factions,
  geoJsonModern,
  terrain,
  placeNameMode,
  layers,
  onToggleLayer,
  selectedRegionId,
  selectedUnitId,
  selectedRailwayId,
  onSelectRegion,
  onSelectUnit,
  onSelectRailway,
  onLifeEntry, onCivicEvent, onPauseReading, onOpenEventsForRegion,
  focusedCampaign,
  onEnterCampaign,
  onExitCampaign,

  highlightedUnitIds,
}) => {
  const {railways,references:{history,control,sheets,provinces:historicalProvinces}}=worldState;
  const {railsAt,provinceVisible,railwayEvidence,corridor,evidence}=history;
  const {hasFootprint,hasInfluence,sideName,controlRecord,governmentSeats,contactsOn}=control;
  const historical=placeNameMode==='historical';
  const sheet=historical ? sheetAt(sheets,worldState.date) : undefined;
  const land=historical ? sheet?.land??emptyGeo : geoJsonModern;
  const full=useMemo(()=>land.features.length ? fitLand(land) : {zoom:1,pan:{x:0,y:0}},[land]);
  const [zoom, setZoom] = useState(restoredCamera?.zoom ?? 1);
  const [pan, setPan] = useState(restoredCamera?.pan ?? { x: 0, y: 0 });
  const [hoveredRegionId, setHoveredRegionId] = useState<string | null>(null);
  const [hoveredRailwayId, setHoveredRailwayId] = useState<string | null>(null);
  const [hoveredUnitId, setHoveredUnitId] = useState<string | null>(null);
  const [hoveredArc, setHoveredArc] = useState<EncirclementArcSegment | null>(null);
  const [viewport,setViewport]=useState<{w:number;h:number}>();
  const [overlayBoxes,setOverlayBoxes]=useState<{x:number;y:number;w:number;h:number}[]>([]);
  const mapSvg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = mapSvg.current;
    if (!svg) return;
    if (isPlaying) svg.unpauseAnimations?.();
    else svg.pauseAnimations?.();
  }, [isPlaying]);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; baseX: number; baseY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    baseX: 0,
    baseY: 0,
  });

  const cxView = DEFAULT_CHINA_PROJECTION.width / 2;
  const cyView = DEFAULT_CHINA_PROJECTION.height / 2;

  useEffect(() => {
    if (focusedCampaign?.theaterCenterLonLat) {
      const targetPt = projectLonLat(focusedCampaign.theaterCenterLonLat, DEFAULT_CHINA_PROJECTION);
      const targetZoom = focusedCampaign.theaterZoom ?? 4.2;
      setZoom(targetZoom);
      setPan({
        x: (cxView - targetPt.x) * targetZoom,
        y: (cyView - targetPt.y) * targetZoom,
      });
    } else {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }
  }, [focusedCampaign?.id, cxView, cyView, destination]);

  // Recenter once per search, preserving manual pan during subsequent playback.
  useEffect(() => {
    if (focusedCampaign) return;
    const {kind,id} = destination;
    const point = kind === 'unit' ? worldState.units.find(u=>u.unit.id===id)
      : kind === 'region' ? worldState.regions[id]
      : kind === 'person' ? worldState.characters.find(c=>c.character.id===id)
      : kind === 'event' ? worldState.regions[worldState.activeEvents.find(e=>e.id===id)?.regionIds?.[0] ?? '']
      : undefined;
    const scale = point ? 2.6 : 1;
    setZoom(scale);
    setPan(point ? {x:(cxView-point.x)*scale,y:(cyView-point.y)*scale} : {x:0,y:0});
  }, [destination]);

  const stop = guide ? guide.stops[guide.index] : null;
  const turnPoint = pulse?.region ? worldState.regions[pulse.region] :
    pulse?.crossing ? worldState.activeCrossings.find(p=>p.id===pulse.crossing) : undefined;
  const guideMarker = stop?.crossingId
    ? worldState.activeCrossings.find(cp => cp.id === stop.crossingId)
    : stop?.battleStageId ? worldState.activeStageBattles.find(b => b.stageId === stop.battleStageId) : undefined;
  useEffect(() => {
    if (!stop || !guide?.follow) return;
    const point = guideMarker ?? worldState.regions[stop.region];
    setZoom(stop.zoom);
    const pair = (stop.compareRegions ?? []).map(id=>worldState.regions[id]).filter(Boolean);
    setPan(guideFrame(pair,point,{x:cxView,y:cyView},stop.zoom));
  }, [stop, guide?.follow, destination, guideMarker?.x, guideMarker?.y]);

  useEffect(()=>{camera.current={zoom,pan}},[camera,zoom,pan]);
  useEffect(()=>{
    if (restoredCamera) {setZoom(restoredCamera.zoom);setPan(restoredCamera.pan)}
  },[restoredCamera]);

  // CSS transitions keep running even when SVG animations are paused.
  React.useLayoutEffect(() => {
    const camera = mapSvg.current?.querySelector('.map-camera-group');
    if (!guide?.follow) return;
    for (const motion of camera?.getAnimations() ?? []) {
      if (!(motion instanceof CSSTransition) || motion.transitionProperty !== 'transform') continue;
      if (isPlaying && motion.playState==='paused') motion.play();
      if (!isPlaying && motion.playState==='running') motion.pause();
    }
  }, [isPlaying, guide?.follow]);

  const [viewportScale, setViewportScale] = useState(1);
  useEffect(() => {
    const svg = mapSvg.current;
    if (!svg) return;
    const observer = new ResizeObserver(() => {
      const scale = svg.getScreenCTM()?.a;
      if (scale) setViewportScale(scale);
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);
  const previousDetail=useRef(mapDetail(zoom));
  const detail = guide?.follow || zoomPresets.includes(zoom) ? mapDetail(zoom) : mapDetail(zoom,previousDetail.current);
  useEffect(()=>{previousDetail.current=detail},[detail]);
  const mapBattles = useMemo(()=>campaignBattles(worldState.activeStageBattles,focusedCampaign?.id),
    [worldState.activeStageBattles,focusedCampaign?.id]);
  const preferred=focusedCampaign?.id??(destination.kind==='event'?destination.id:undefined);
  const accents=useMemo(()=>actionQueue(worldState.activeEvents,mapBattles,worldState.date,preferred,
    b=>Math.abs(pan.x+(b.x-cxView)*zoom)<(viewport?.w??cxView) &&
       Math.abs(pan.y+(b.y-cyView)*zoom)<(viewport?.h??cyView)),
    [mapBattles,worldState.activeEvents,worldState.date,preferred,pan,zoom,viewport,cxView,cyView]);
  const parallel=!focusedCampaign && mapBattles.some(b=>b.eventId!==mapBattles[0].eventId);
  const localBattle = zoom >= 2.5 && focusedCampaign
    ? mapBattles.find(b => b.eventId === focusedCampaign.id)
    : undefined;
  const labelScale = Math.min(1.45, Math.max(0.82, 1 / viewportScale)) / Math.pow(zoom, 0.79);

  const factionMap = useMemo(() => {
    const m = new Map<string, Faction>();
    for (const f of factions) m.set(f.id, f);
    return m;
  }, [factions]);

  // Land and influence clipping must always use the same sheet.
  const baseGeo = useMemo(() => {
    const outlines: { key: string; d: string; name: string }[] = [];
    const provinces: { key: string; d: string; name: string }[] = [];
    const hints: { key: string; d: string }[] = [];

    land.features.forEach((feat, idx) => {
      const layer = String(feat.properties?.layer ?? '');
      if(layer==='river')return;
      const name = String(feat.properties?.name ?? `f_${idx}`);
      const d = geoJsonGeometryToPath(feat.geometry, DEFAULT_CHINA_PROJECTION);
      if (!d) return;

      if (layer === 'province_hint') {
        hints.push({ key: `mh-${idx}`, d });
      } else if (layer === 'outline') {
        outlines.push({ key: `mo-${idx}`, d, name });
      } else if (feat.geometry.type === 'Polygon' || feat.geometry.type === 'MultiPolygon') {
        provinces.push({ key: `mp-${idx}`, d, name });
      }
    });

    const clipPaths =
      outlines.length > 0 ? outlines.map((o) => o.d) : provinces.map((p) => p.d);

    return { outlines, provinces, hints, clipPaths };
  }, [land]);

  const divisionDate=geometryDate(sheet,worldState.date,history.divisionDate(worldState.date));
  const innerHistoricalGeo = useMemo(() => {
    const dividers: { key: string; d: string; name: string; isHist: boolean }[] = [];
    const hints: { key: string; d: string }[] = [];

    // Reuse projected paths across frames within each administrative period.
    const features=sheet ? divisionsAt(sheet,divisionDate,provinceVisible) : [];
    features.forEach((feat, idx) => {
      const layer = String(feat.properties?.layer ?? '');
      const name = String(feat.properties?.name ?? `h_${idx}`);
      if (layer === 'outline' || layer === 'river') return;

      const d = geoJsonGeometryToPath(feat.geometry, DEFAULT_CHINA_PROJECTION);
      if (!d) return;

      if (layer === 'province_hint') {
        hints.push({ key: `hh-${idx}`, d });
      } else if (feat.geometry.type === 'Polygon' || feat.geometry.type === 'MultiPolygon') {
        dividers.push({ key: `hp-${idx}`, d, name, isHist: layer === 'province_hist' });
      }
    });

    return { dividers, hints };
  }, [sheet,divisionDate,provinceVisible]);

  const voronoiSiteKey = Object.values(worldState.regions)
    .filter((rs) => !rs.region.theaterOnly)
    .map((rs) => `${rs.region.id}:${rs.x.toFixed(2)}:${rs.y.toFixed(2)}:${rs.region.maxInfluenceRadius ?? ''}`)
    .join('|');
  const voronoiCells = useMemo(() => {
    const sites = Object.values(worldState.regions)
      .filter((rs) => !rs.region.theaterOnly)
      .map((rs) => ({
        id: rs.region.id,
        x: rs.x,
        y: rs.y,
        maxRadius: rs.region.maxInfluenceRadius,
      }));
    return computeVoronoiCells(sites, DEFAULT_CHINA_PROJECTION.width, DEFAULT_CHINA_PROJECTION.height)
      .filter(cell=>hasFootprint(worldState.regions[cell.id]));
    // Region coordinates stay fixed; ownership changes should not rebuild Voronoi geometry.
  }, [voronoiSiteKey]);

  const projectedRailLines = useMemo(() => {
    return railsAt(railways,worldState.date).map((line) => ({
      line,
      segments: line.segments.map((seg) => ({
        ...seg,
        projected: seg.coords.map(p=>projectLonLat(p,DEFAULT_CHINA_PROJECTION)),
        d: lineToSvgPath(seg.coords, DEFAULT_CHINA_PROJECTION),
      })),
    }));
  }, [railways,worldState.date,railsAt]);

  const cue=useMemo(()=>layers.terrain && layers.military
    ? campaignGeography(worldState,focusedCampaign?.id) : undefined,[layers.terrain,layers.military,worldState,focusedCampaign?.id]);
  const geography=!viewport || cue?.anchors.some(p=>p &&
    Math.abs(pan.x+(p.x-cxView)*zoom)<viewport.w &&
    Math.abs(pan.y+(p.y-cyView)*zoom)<viewport.h) ? cue : undefined;
  const projectedTerrain = useMemo(() => {
    return {
      rivers: terrain.rivers.map((r) => ({
        ...r,
        d: r.coords.map(c=>projectLonLat(c,DEFAULT_CHINA_PROJECTION)).map((point,i,pts)=>{
          const prev=pts[i-1],next=pts[i+1];
          if(!prev || !next) return (i?'L':'M')+point.x+' '+point.y;
          // Ease schematic corners without moving the underlying geographic anchors.
          const length=Math.min(Math.hypot(prev.x-point.x,prev.y-point.y),Math.hypot(next.x-point.x,next.y-point.y));
          const weight=Math.min(.34,Math.max(.2,length/100));
          const near=(p:typeof point)=>[point.x+(p.x-point.x)*weight,point.y+(p.y-point.y)*weight].join(' ');
          return 'L'+near(prev)+' Q'+point.x+' '+point.y+' '+near(next);
        }).join(' '),
        mid: projectLonLat(r.coords[Math.floor(r.coords.length / 2)], DEFAULT_CHINA_PROJECTION),
      })),
      mountains: terrain.mountains.map((m) => ({
        ...m,
        d: lineToSvgPath(m.coords, DEFAULT_CHINA_PROJECTION),
        pts: m.coords.map((c) => projectLonLat(c, DEFAULT_CHINA_PROJECTION)),
        mid: projectLonLat(m.coords[Math.floor(m.coords.length / 2)], DEFAULT_CHINA_PROJECTION),
      })),
    };
  }, [terrain]);

  const projectedHistProvinces = useMemo(
    () =>
      (sheet ? historicalProvinces : []).filter(hp=>provinceVisible(hp.id,worldState.date)).map((hp) => ({
        ...hp,
        pt: projectLonLat(hp.lonLat, DEFAULT_CHINA_PROJECTION),
      })),
    [sheet,historicalProvinces,worldState.date,provinceVisible]
  );

  const contact = useMemo(() => layers.contact ? contactLayers(voronoiCells, worldState.regions,contactsOn(worldState.date),contactsOn(worldState.date===history.coverage.from ? worldState.date : addDays(worldState.date,-1))) : null,
    [layers.contact, voronoiCells, worldState.regions,worldState.date]);
  const seats=useMemo(()=>layers.governmentSeats ? governmentSeats(worldState) : [],[layers.governmentSeats,worldState]);
  const activeRailwayId = layers.transport ? selectedRailwayId || hoveredRailwayId : null;
  const activeRailwayInfo = useMemo(() => {
    if (!activeRailwayId) return null;
    const found = projectedRailLines.find((r) => r.line.id === activeRailwayId);
    if (!found) return null;
    const mixedCount = found.segments.filter((seg) => {
      const a = worldState.regions[seg.fromRegionId]?.pointOwner;
      const b = worldState.regions[seg.toRegionId]?.pointOwner;
      return a && b && a !== b;
    }).length;
    const firstCity = worldState.regions[found.segments[0]?.fromRegionId]?.region.historicalShortName;
    const terminal=found.segments[found.segments.length - 1]?.toRegionId;
    const lastCity=found.line.id==='rail_jinpu' && terminal==='nanjing'
      ? '浦口（南京）' : worldState.regions[terminal]?.region.historicalShortName;
    return {
      line: found.line,
      mixedCount,
      progress: railwayProgress(worldState.date,found.line.id),
      record: lastRecord(worldState.date, found.line.id),
      endpoints: firstCity && lastCity ? `${firstCity} — ${lastCity}` : found.line.note || '',
    };
  }, [activeRailwayId, projectedRailLines, worldState.regions, worldState.date]);

  const { eventCountByRegion, eventTitlesByRegion } = useMemo(() => {
    const counts = new Map<string, number>();
    const titles = new Map<string, string[]>();
    for (const evt of worldState.activeEvents) {
      const rids = evt.regionIds ?? [];
      for (const rid of rids) {
        counts.set(rid, (counts.get(rid) ?? 0) + 1);
        const arr = titles.get(rid) ?? [];
        arr.push(shortEvent(evt,worldState.date));
        titles.set(rid, arr);
      }
    }
    return { eventCountByRegion: counts, eventTitlesByRegion: titles };
  }, [worldState.activeEvents,worldState.date]);

  const sectors = useMemo(() => Object.values(worldState.regions).filter(p =>
    p.siegeTargets?.includes(sectorInfo(p.region.id)?.defenderId ?? "") &&
    (!guide || p.region.campaignId === focusedCampaign?.id)
  ),[worldState.regions,guide,focusedCampaign]);
  const overview = (detail==='全国' || detail==='区域') && sectors.length > 0 && !layers.allUnits && !layers.unitLabels;
  const tactical = detail==='战术' && layers.military ? sectors.map(p => ({
    id:p.region.id, x:cxView+pan.x+(p.x-cxView)*zoom, y:cyView+pan.y+(p.y-cyView)*zoom,
  })).filter(p=>p.x>0 && p.y>0 && p.x<2*cxView && p.y<2*cyView)
    .sort((a,b)=>Math.hypot(a.x-cxView,a.y-cyView)-Math.hypot(b.x-cxView,b.y-cyView))[0] : undefined;
  function inspectSector(p: {x:number;y:number}) {
    if (guide?.follow) guide.onFollow(false);
    setZoom(6);
    setPan({x:(cxView-p.x)*6,y:(cyView-p.y)*6});
  }

  const visibleUnits = useMemo(() => {
    return worldState.units.filter((us) => {
      if (overview && !us.actionTrail && !us.moving && sectors.some(p=>p.siegeTargets?.includes(us.unit.id)) && us.unit.id !== selectedUnitId && !highlightedUnitIds?.includes(us.unit.id)) return false;
      const hasAppeared = !us.unit.activeFrom || worldState.date >= us.unit.activeFrom;
      const secondary = us.unit.role === 'detachment' || us.unit.role === 'blocking';
      if (secondary && !us.actionTrail && detail === '全国' && !layers.allUnits && !layers.unitLabels && !us.inResolutionWindow &&
          us.unit.id !== selectedUnitId && !highlightedUnitIds?.includes(us.unit.id)) return false;
      return hasAppeared && (layers.allUnits || us.active) && !(us.unit.hideWhenGarrisoned && !us.moving);
    });
  }, [overview, sectors, worldState.units, worldState.date, layers.allUnits, layers.unitLabels, detail, selectedUnitId, highlightedUnitIds]);

  const unitById = useMemo(() => {
    const m = new Map<string, UnitState>();
    for (const u of worldState.units) m.set(u.unit.id, u);
    return m;
  }, [worldState.units]);

  function currentParent(unit: UnitState) {
    const parent = unit.unit.parentUnitId ? unitById.get(unit.unit.parentUnitId) : undefined;
    return activeParent(unit, parent);
  }

  // Show Huaihai zoom-in shortcut pill when not already zoomed into that theater
  const routeStops = useMemo(() => {
    if (!focusedCampaign || !layers.military) return [];
    return visibleUnits.flatMap(u=>u.actionTrail?.eventId===focusedCampaign.id
      ? u.actionTrail.milestones : []).sort((a,b)=>a.date.localeCompare(b.date));
  }, [visibleUnits, focusedCampaign, layers.military]);
  function inspectRoutePoint(point:Point) {
    if (guide?.playing) guide.onPlay();
    if (guide?.follow) guide.onFollow(false);
    const scale = Math.max(4.6,zoom);
    setZoom(scale);
    setPan(guideFrame([],point,{x:cxView,y:cyView},scale));
  }

  const activeTheaterCampaigns = useMemo(() => {
    if (focusedCampaign) return [];
    return worldState.activeEvents.filter(
      (evt) => evt.theaterCenterLonLat && evt.childStages && evt.childStages.length > 0
    );
  }, [worldState.activeEvents, focusedCampaign]);

  const activePolicyEvents = worldState.activeEvents.filter(e=>e.type==='policy' && e.patches.policy);

  const hoveredUnit = hoveredUnitId ? unitById.get(hoveredUnitId) ?? null : null;

  const isHuaihaiWindow =
    worldState.date >= '1948-11-01' && worldState.date <= '1949-01-15';

  // Reveal micro-nodes whenever zoomed >= 1.8× OR during the active Huaihai window
  const visibleRegions = useMemo(() => {
    return Object.values(worldState.regions).filter((rs) => {
      if (!rs.region.theaterOnly) return true;
      if (focusedCampaign && zoom < 5.5) {
        return rs.region.campaignId === focusedCampaign.id || focusedCampaign.regionIds?.includes(rs.region.id)
          || focusedCampaign.childStages?.some(st => st.regionId === rs.region.id) || rs.region.id === selectedRegionId;
      }
      if (zoom >= 1.8) return true;
      if (focusedCampaign && rs.region.campaignId === focusedCampaign.id) return true;
      if (rs.region.campaignId === 'evt_1948_huaihai_stub' && isHuaihaiWindow) return true;
      if (rs.region.campaignId === 'evt_1948_liaoshen' && worldState.date >= '1948-09-10' && worldState.date <= '1948-11-05') return true;
      if (rs.region.campaignId === 'evt_1948_pingjin' && worldState.date >= '1948-11-28' && worldState.date <= '1949-02-02') return true;
      if (rs.region.campaignId === 'evt_1947_menglianggu' && worldState.date >= '1947-05-10' && worldState.date <= '1947-05-22') return true;
      if (rs.region.campaignId === 'evt_1946_zhongyuan_breakout' && worldState.date >= '1946-06-20' && worldState.date <= '1946-08-15') return true;
      if (rs.region.campaignId === 'evt_1946_suzhong' && worldState.date >= '1946-07-10' && worldState.date <= '1946-09-03') return true;
      if (rs.region.campaignId === 'evt_1947_lunan' && worldState.date >= '1947-01-01' && worldState.date <= '1947-01-24') return true;
      if (rs.region.campaignId === 'evt_1947_laiwu' && worldState.date >= '1947-02-15' && worldState.date <= '1947-03-01') return true;
      if (rs.region.campaignId === 'evt_1947_shijiazhuang' && worldState.date >= '1947-10-18' && worldState.date <= '1947-11-16') return true;
      if (rs.region.campaignId === 'evt_1947_chenxie' && worldState.date >= '1947-08-18' && worldState.date <= '1948-04-12') return true;
      if (rs.region.id === 'luoyang' && worldState.date >= '1948-03-08' && worldState.date <= '1948-04-12') return true;
      if (rs.region.campaignId === 'evt_1948_luoyang' && worldState.date >= '1948-03-08' && worldState.date <= '1948-04-12') return true;
      if (rs.region.campaignId === 'evt_1948_chengnanzhuang_meeting' && worldState.date >= '1948-04-13' && worldState.date <= '1948-05-27') return true;
      if (rs.region.campaignId === 'evt_1947_dec_meeting' && worldState.date >= '1947-11-20' && worldState.date <= '1948-03-23') return true;
      if (rs.region.campaignId === 'evt_1948_yellow_river_crossing' && worldState.date >= '1948-03-20' && worldState.date <= '1948-03-28') return true;
      if (rs.region.campaignId === 'evt_1949_hengbao' && worldState.date >= '1949-09-10' && worldState.date <= '1949-10-20') return true;
      if (rs.region.campaignId === 'evt_1947_yanan_withdraw' && worldState.date >= '1947-03-19' && worldState.date <= '1947-08-30') return true;
      if (rs.region.campaignId === 'evt_1948_xifu_longdong' && worldState.date >= '1948-04-20' && worldState.date <= '1948-05-15') return true;
      if (rs.region.campaignId === 'evt_1948_yudong' && worldState.date >= '1948-06-15' && worldState.date <= '1948-10-28') return true;
      if (rs.region.campaignId === 'evt_1950_hainan' && worldState.date >= '1950-03-01' && worldState.date <= '1950-05-01') return true;
      if (rs.region.campaignId === 'evt_1949_shanghai_campaign' && worldState.date >= '1949-05-10' && worldState.date <= '1949-05-30') return true;
      if (rs.region.campaignId === 'evt_1948_yichuan' && worldState.date >= '1948-02-20' && worldState.date <= '1948-04-28') return true;
      if (rs.region.campaignId === 'evt_1949_northwest' && worldState.date >= '1949-07-08' && worldState.date <= '1949-09-28') return true;
      if (rs.region.campaignId === 'evt_1948_xibaipo' && worldState.date >= '1948-05-24' && worldState.date <= '1949-03-28') return true;
      return false;
    });
  }, [worldState.regions, worldState.date, zoom, focusedCampaign, isHuaihaiWindow, selectedRegionId]);

  // v11.1: Smooth 'counter -> segmented arc -> counter' morph map driven by active event childStages (works at all zoom levels)
  const unitArcMorphMap = useMemo(() => {
    const map = new Map<string, number>();
    const curMs = Date.parse(worldState.date + 'T00:00:00Z');
    const FADE_MS = 2 * 86400000; // 2-day smooth ramp in/out
    const setMin = (uid: string, alpha: number) => {
      const prev = map.get(uid);
      if (prev === undefined || alpha < prev) map.set(uid, alpha);
    };
    for (const evt of worldState.activeEvents) {
      for (const st of evt.childStages ?? []) {
        if (!st.arcSegments?.length || !st.regionId || worldState.regions[st.regionId]?.arcSegments !== st.arcSegments) continue;
        const sMs = Date.parse(st.date + 'T00:00:00Z');
        const eMs = Date.parse((st.endDate || evt.endDate || st.date) + 'T00:00:00Z');
        if (curMs < sMs || curMs > eMs) continue;
        const span = Math.max(86400000, eMs - sMs);
        const fadeIn = Math.min(1, (curMs - sMs) / Math.min(FADE_MS, span * 0.35));
        const fadeOut = Math.min(1, (eMs - curMs) / Math.min(FADE_MS, span * 0.35));
        const blend = Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut)));
        // Core encirclement lowers attacker counter opacity to 0.0 (fully handed off to arc) with smooth 2-day ramp
        const attackerAlpha = Number((1 - blend).toFixed(3));
        for (const seg of st.arcSegments) {
          if (seg.unitId && !unitById.get(seg.unitId)?.moving) setMin(seg.unitId, attackerAlpha);
        }
      }
    }
    return map;
  }, [worldState.activeEvents, worldState.date, worldState.regions, unitById]);

  // Also keep active siege targets subtly dimmed when enclosed (unless playing their elimination/defection ripple)
  const enclosedIds = useMemo(() => new Set(Object.values(worldState.regions)
    .flatMap(r=>r.siegeTargets ?? [])), [worldState.regions]);

  const adjustZoom = (factor: number, anchor = { x: 0, y: 0 }) => {
    const next = Math.max(Math.min(0.85,full.zoom), Math.min(MAX_ZOOM, Number((zoom * factor).toFixed(2))));
    if (next === zoom) return;
    if (guide?.follow) guide.onFollow(false);
    setPan(prev => anchoredPan(prev, anchor, next / zoom));
    setZoom(next);
  };

  const atFull=zoom===full.zoom && pan.x===full.pan.x && pan.y===full.pan.y;
  const area=!focusedCampaign && sheet?.focus;
  const areaPoint=area && projectLonLat(area.center);

  function chooseZoom(value:string){
    if(value==='area' && area && areaPoint){
      if(guide?.follow)guide.onFollow(false);
      const pt=areaPoint;
      setZoom(area.zoom);
      setPan({x:(cxView-pt.x)*area.zoom,y:(cyView-pt.y)*area.zoom});
      return;
    }
    if(value!=='full' && value!=='1')return adjustZoom(Number(value)/zoom);
    if (guide?.follow) guide.onFollow(false);
    setZoom(value==='full'?full.zoom:1);
    setPan(value==='full'?full.pan:{x:0,y:0});
  }

  const resetView = () => {
    if (focusedCampaign) {
      onExitCampaign();
    } else {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }
  };

  useMapGesture(mapSvg,(factor,pt)=>adjustZoom(factor,{x:pt.x-cxView,y:pt.y-cyView}));

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      baseX: pan.x,
      baseY: pan.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    if (guide?.follow) guide.onFollow(false);
    setPan({
      x: dragRef.current.baseX + (e.clientX - dragRef.current.startX) / viewportScale,
      y: dragRef.current.baseY + (e.clientY - dragRef.current.startY) / viewportScale,
    });
  };

  const stopDrag = () => {
    dragRef.current.active = false;
  };

  const {hideArc,hideBar,siege,blockingArc,blockingBar} = useMemo(()=>blockingSymbols(worldState.activeEvents,
    mapBattles, visibleRegions, zoom),
    [worldState.activeEvents,mapBattles,visibleRegions,zoom]);
  const showCivic = layers.policy && !focusedCampaign && !guide;
  const assaults = useMemo(()=>mapBattles.filter(b=>b.kind==='assault'),
    [mapBattles]);
  const [moreLayers,setMoreLayers] = useState(false);
  const [openSnapshot, setOpenSnapshot] = useState('');
  const supportPlan = layers.policy && supportFor(worldState.activeEvents,worldState.date);
  const [supportOpen,setSupportOpen]=useState(false);
  const supportVisible=!!supportPlan && (!focusedCampaign || focusedCampaign.id===supportPlan.eventId);
  const routes=useMemo(()=>supportVisible ? supportDirections(worldState.regions,zoom) : [],
    [supportVisible,worldState.regions,zoom]);
  useEffect(()=>{if(!supportVisible) setSupportOpen(false)},[supportVisible]);
  React.useLayoutEffect(()=>{
    const svg=mapSvg.current;
    if (!svg?.parentElement) return;
    const panels=Array.from(svg.parentElement.querySelectorAll('.campaign-focus-banner,.campaign-guide,.support-flow,.map-zoom-controls'));
    const measure=()=>{
      const matrix=svg.getScreenCTM();
      if (!matrix?.a || !matrix.d) return;
      const inverse=matrix.inverse();
      const rect=svg.getBoundingClientRect();
      setViewport({w:Math.max(0,rect.width/2-15)/matrix.a,h:Math.max(0,rect.height/2-16)/matrix.d});
      setOverlayBoxes(panels.map(panel=>{
        const rect=panel.getBoundingClientRect();
        const center=new DOMPoint(rect.left+rect.width/2,rect.top+rect.height/2).matrixTransform(inverse);
        return {x:center.x,y:center.y,w:(rect.width/2+5)/matrix.a,h:(rect.height/2+5)/matrix.d};
      }));
    };
    const observer=new ResizeObserver(measure);
    observer.observe(svg);
    panels.forEach(panel=>observer.observe(panel));
    measure();
    return ()=>observer.disconnect();
  },[focusedCampaign?.id,!!guide,supportVisible]);
  const economy = economyRecord(worldState.date);
  const [showEconomy, setShowEconomy] = useState(false);
  useEffect(()=>setShowEconomy(false),[layers.policy,worldState.date]);
  const diplomatic = politicalStep(worldState.date);
  const record=showCivic ? civicRecord(worldState.date,layers.transport) : undefined;
  const snapshot=selectedRailwayId && record?.entry.railway===selectedRailwayId ? undefined : record?.entry;
  const civicFrame=record?.frame;
  useEffect(()=>setOpenSnapshot(''), [worldState.date, layers.policy]);
  const linkedEvent = civicLink(snapshot,worldState.activeEvents);
  const transportSnapshot=snapshot?.topic==='logistics' && snapshot.date<totals.date && supportVisible;
  function toggleSnapshot() {
    if (transportSnapshot) {setSupportOpen(!supportOpen);return;}
    onPauseReading();
    onSelectRailway(null);
    setOpenSnapshot(current=>current === snapshot?.date ? '' : snapshot?.date ?? '');
  }
  const snapshotPoint = snapshot && worldState.regions[snapshot.region];
  const railNote = selectedRailwayId ? activeRailwayInfo?.record : undefined;
  const railPoint = railNote && worldState.regions[railNote.region];
  const { seatLabels,passLabel, crossingOffsets, blockingOffsets, terrainLabels, rearLabels, supportOffset, pocketLabels, outcomeOffsets, cityOffsets, battleOffsets, unitOffsets, blockadeOffsets, shortcutOffsets, railOffset, snapshotOffset, civicPins, hqLabel, supplyTags, arcLabels } = useMemo(() => {
    // SVG uses xMidYMid meet. Convert the actual clip rectangle to label units.
    const { reserve, place } = labelSpace(labelScale,viewport && {
      left:(cxView+(-viewport.w-pan.x)/zoom)/labelScale,
      right:(cxView+(viewport.w-pan.x)/zoom)/labelScale,
      top:(cyView+(-viewport.h-pan.y)/zoom)/labelScale,
      bottom:(cyView+(viewport.h-pan.y)/zoom)/labelScale,
    });
    for (const bannerBox of overlayBoxes) reserve({x:cxView+(bannerBox.x-cxView-pan.x)/zoom,y:cyView+(bannerBox.y-cyView-pan.y)/zoom},
      bannerBox.w/(zoom*labelScale),bannerBox.h/(zoom*labelScale));

    const cityOffsets = new Map<string, number[]>();
    const battleOffsets = new Map<string, number[]>();
    const unitOffsets = new Map<string, number[]>();
    const counters = layers.military ? visibleUnits.filter(u => (unitArcMorphMap.get(u.unit.id) ?? 1) > 0.02) : [];
    if (layers.zones) for (const r of visibleRegions) reserve(r, 9, 9);
    const hqStar = cpcHqStarPose(worldState, labelScale);
    if (hqStar) reserve(hqStar, 10, 10);
    const hqLabel = hqStar && !focusedCampaign && !mapBattles.some(b=>b.kind==='peaceful' && Math.hypot(b.x-hqStar.x,b.y-hqStar.y)<38*labelScale) && (detail==='全国' || hqStar.regionId==='xibaipo')
      ? place(hqStar,25,8,[[-42,-15],[-42,15],[42,-15],[42,15],[-42,0],[0,-25],[0,25],[48,32],[-48,32],[48,-32],[-48,-32],[0,48],[0,-48]]) : undefined;
    if (layers.military) for (const u of visibleUnits) {
      const pts = u.actionTrail?.points;
      if (!pts || pts.length < 2) continue;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (5 * labelScale)));
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          reserve({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, 2.4, 2.4);
        }
      }
    }
    const crossingOffsets=new Map<string,number[]>();
    const outcomeOffsets = new Map<string,number[]>();
    for (const u of counters) {
      const radius=Math.max(15,Math.ceil(14*(u.strengthScale ?? 1))+3);
      reserve(u,radius,radius);
    }
    if(layers.military) for(const cp of worldState.activeCrossings){
      const offset=place(cp,11,11,[[0,0],[0,-32],[0,32],[32,0],[-32,0],[32,28],[-32,-28],[32,-28],[-32,28]]);
      if(!offset) continue;
      crossingOffsets.set(cp.id,offset);
      if(zoom>=2){
        const w=cp.label.length*4+4;
        const [x,y]=offset;
        const label=place(cp,w,7,[[x,y-21],[x,y+21],[x+w+15,y],[x-w-15,y]]);
        if(label) crossingOffsets.set(cp.id+'-text',label);
      }
    }
    for (const u of counters) {
      if (!u.inResolutionWindow || !u.unit.outcomeLabel) continue;
      const w=Math.max(23,u.unit.outcomeLabel.length*4+5);
      const pos=place(u,w,9,[[0,-29],[0,29],[w+22,0],[-w-22,0],[w+22,-24],[-w-22,-24],[0,-46],[0,46], ...[39,52,65,78].flatMap(r=>Array.from({length:16},(_,i)=>[r*Math.cos(i*Math.PI/8),r*Math.sin(i*Math.PI/8)]))]);
      if (pos) outcomeOffsets.set(u.unit.id,pos);
    }
    if (layers.military && zoom >= 1.8) for (const r of visibleRegions) {
      if (!r.encircledLabel || (r.encirclementStage ?? 2) < 2 || (overview && sectors.includes(r))) continue;
      const [dx,dy] = pocketLabelOffset(r);
      reserve(r,26,26);
      reserve(r, r.encircledLabel.length * 4 + 3, 6, dx, dy);
    }
    // Reserve blocking and assault symbols before placing the first label, including nearby relief forces.
    if (layers.military) for (const b of mapBattles) {
      if (b.kind === 'blocking') reserve(b, 11, 7);
      if (b.kind === 'assault') reserve(b, 20, 17);
    }
    const shownBattles: typeof mapBattles = [];
    if (layers.military) for (const b of [...mapBattles].sort((a,b)=>(accents.get(a.id)??4)-(accents.get(b.id)??4)||Number(!!b.eliminatedNote)-Number(!!a.eliminatedNote))) {
      const near=shownBattles.filter(p=>Math.hypot(p.x-b.x,p.y-b.y)<14*labelScale);
      if (near.length>=2 || near.some(p=>p.label===b.label)) continue;
      if (!b.fromMarker && b.actors && b.kind==='siege' && !b.eliminatedNote && detail !== '区域') continue;
      reserve(b, 11, 11);
      if (detail === '全国' && !b.eliminatedNote && b.kind !== 'peaceful') continue;
      const w = Math.max(27, (b.label.length + (b.eliminatedNote ? b.eliminatedNote.length + 3 : 0))*4.6 + 7);
      const offset = place(b,w,8,[[0,-22],[0,22],[w+15,0],[-w-15,0],[0,-34],[0,34],[w+24,-24],[-w-24,-24],[w+24,24],[-w-24,24],[0,-48],[0,48],[-w-18,44],[-w-18,-44],[w+18,44],[w+18,-44]]);
      if (offset) { battleOffsets.set(b.id,offset); shownBattles.push(b); }
    }
    const supplyTags = new Map<string,Point>();
    if (layers.military && zoom>=2) for (const r of visibleRegions) {
      if (!r.supplyFromPoint || !r.supplyLabel || !r.encircledLabel || (overview && sectors.includes(r))) continue;
      const point = {x:r.x+(r.supplyFromPoint.x-r.x)*0.48, y:r.y+(r.supplyFromPoint.y-r.y)*0.48};
      reserve(point,6,6);
      const shift = place(point,29,7,[[38,-10],[38,12],[-38,12],[-38,-10],[0,22],[0,-22]]);
      if (shift) supplyTags.set(r.region.id,{x:point.x+shift[0]*labelScale,y:point.y+shift[1]*labelScale});
    }
    const blockadeOffsets = new Map<string,number[]>();
    if (layers.military && zoom >= 1.45) for (const line of worldState.activeBlockadeLines) {
      const mid = line.points[Math.floor(line.points.length / 2)];
      if (!mid) continue;
      const w = (line.label.length + (line.broken ? 5 : 0))*4.2;
      const offset = place(mid,w,7,[[0,-16],[0,17],[w+22,-14],[-w-22,14],[0,33]]);
      if (offset) blockadeOffsets.set(line.id,offset);
    }
    const supportOffset=routes.length && snapshot?.topic!=='logistics'
      ? place(worldState.regions.xuzhou,49,10,[[-77,-25],[-84,22],[76,32],[75,-32],[-30,-65],[35,-66],[-106,0],[105,0],
        ...[75,92,110,128].flatMap(d=>[[d,-52],[-d,52],[-d,-52],[d,52],[d,0],[-d,0]])]) : undefined;
    const snapshotOffset = snapshotPoint && place(snapshotPoint, 53, 10,
      [[74,-30],[-74,-30],[74,30],[-74,30],[0,-46],[0,46],[86,-58],[-86,-58],[86,58],[-86,58],[108,0],[-108,0]]);
    const civicPins = showCivic ? civicMarkers(worldState.activeEvents,worldState.date).flatMap(pin=>{
      const pt = worldState.regions[pin.region];
      if (!pt || (snapshotOffset && snapshot?.eventId === pin.event.id)) return [];
      const offset=civicLabel(place,pt,pin.label);
      return offset ? [{...pin,pt,...offset}] : [];
    }) : [];
    const railOffset = railPoint && place(railPoint, 60, 14,
      [[-82,-22],[82,-22],[-82,22],[82,22],[0,-50],[0,50]]);
    // Reserve short names for moving forces before secondary place names.
    for (const u of counters) {
      if (!u.actionTrail) continue;
      const side = u.actionTrail.kind === 'march' ? -1 : 1;
      const w = Math.max(26, mapUnitName(u).length * 4.5 + 5);
      const dx = side*(w+16);
      const offset = place(u,w,8,[[dx,0],[dx,-19],[dx,19],[-dx,0],[-dx,-19],[-dx,19],[0,-24],[0,24],[dx,-36],[dx,36],[-dx,-36],[-dx,36],[dx,53],[-dx,53],[dx,-56],[-dx,-56],[0,-60]]);
      if (offset) unitOffsets.set(u.unit.id,offset);
    }
    // Focused main formations survive the zero-opacity frame at a keyframe boundary.
    for (const u of counters) {
      if (unitOffsets.has(u.unit.id) || !focusUnitName(u,focusedCampaign?.id,zoom,worldState.date)) continue;
      const w = Math.max(26,mapUnitName(u).length*4.6+5);
      const dx = w+19;
      const offset = place(u,w,9,[[-dx,0],[dx,0],[-dx,22],[dx,22],[-dx,-22],[dx,-22],
        [0,33],[0,-33],[-dx,40],[dx,40],[-dx,-40],[dx,-40],[-dx-32,0],[dx+32,0]]);
      if (offset) unitOffsets.set(u.unit.id,offset);
    }
    const blockingOffsets=new Map<string,number[]>();
    if(layers.military && zoom>=1.8) for(const r of visibleRegions){
      if(!r.blockingPoint || !r.blockingLabel || r.arcSegments?.some(a=>a.task==='blocking')) continue;
      const w=r.blockingLabel.length*3.6+3;
      const offset=place(r.blockingPoint,w,7,[[w+10,0],[-w-10,0],[0,-16],[0,16]]);
      if(offset) blockingOffsets.set(r.region.id,offset);
    }
    const arcLabels = new Map<string,Point>();
    if (layers.military && zoom>=2.2) for (const r of visibleRegions) {
      if (!r.encircledLabel || (r.encirclementStage ?? 2)<2 || (overview && sectors.includes(r))) continue;
      const arc = r.arcSegments?.find(a=>a.task==='blocking' && !hideArc.has(a.id) &&
        !mapBattles.some(b=>hideBar.has(b.id) && a.label.startsWith(b.label)));
      if (!arc) continue;
      const theta = (arc.startAngle+arc.endAngle)*Math.PI/360;
      const w = Math.max(18,arc.label.split(/[（(]/)[0].length*3.5+4);
      const candidates = [0,0.65,-0.65,1.15,-1.15].flatMap(delta=>[44,61,80].map(radius=>
        [Math.cos(theta+delta)*(radius+w),Math.sin(theta+delta)*radius]));
      const offset = place(r,w,9,candidates);
      if (offset) arcLabels.set(arc.id,{x:r.x+offset[0]*labelScale,y:r.y+offset[1]*labelScale});
    }
    const shortcutOffsets = new Map<string,number[]>();
    const priority = (r: RegionState) => stop?.region===r.region.id || stop?.compareRegions?.includes(r.region.id) ? 6 : r.region.id === selectedRegionId ? 5 :
      ['guangzhou','shanghai'].includes(r.region.id) ? 4.5 : r.region.importance === 'capital' ? 4 : r.isHighlighted ? 3 : r.region.importance === 'major' ? 2 : 1;
    if (layers.zones) for (const r of [...visibleRegions].sort((a,b) => priority(b)-priority(a))) {
      const minor = r.region.theaterOnly || r.region.isMinor || r.region.importance === 'battlefield';
      if (minor && focusedCampaign && zoom < 5.5 && !r.isHighlighted && r.region.campaignId !== focusedCampaign.id &&
          !focusedCampaign.regionIds?.includes(r.region.id) && !focusedCampaign.childStages?.some(st => st.regionId === r.region.id)) continue;
      const local = guide && focusedCampaign?.regionIds?.includes(r.region.id);
      if (minor && !local && zoom < (r.isHighlighted ? 2.5 : 4)) continue;
      if (minor && local && zoom < 1.45) continue;
      const dual = r.activeGarrisons.some((g) => g.factionId !== r.pointOwner);
      const w = cityLabelMetrics(Math.max(r.region.historicalShortName.length,r.region.modernShortName.length),
        !!minor,['capital','major'].includes(r.region.importance??''),r.region.importance==='frontier',dual).halfWidth;
      const offset = place(r,w+2,10,[r.region.labelOffset ?? [0,-15],[0,-15],[0,15],[w+8,0],[-w-8,0],
        [17,-16],[-17,-16],[17,16],[-17,16],[0,-24],[0,24],[-31,-13],[31,-13],[-31,13],[31,13],
        [0,-32],[0,32],[40,0],[-40,0],[28,-20],[-28,-20],[28,20],[-28,20],...(local || r.isHighlighted || (stop && zoom>=2.5) ? [[0,-44],[0,44],[48,24],[-48,24],[48,-24],[-48,-24],[-54,0],[54,0],[36,44],[-36,44],[36,-44],[-36,-44],[0,60],[0,-60],[-66,18],[66,18],[-66,-18],[66,-18]] : [])]);
      const fallback = !offset && (priority(r)===4.5 || zoom>=2.5 && (dual || r.region.id===selectedRegionId ||
        (stop && (local || r.isHighlighted || r.region.campaignId===focusedCampaign?.id))))
        ? place(r,w+2,10,[48,60,72,84].flatMap(radius=>Array.from({length:16},(_,i)=>
          [Math.round(radius*Math.cos(i*Math.PI/8)),Math.round(radius*Math.sin(i*Math.PI/8))])))
        : undefined;
      const position = offset ?? fallback;
      if (position) cityOffsets.set(r.region.id,position);
    }
    for (const u of counters) {
      if (unitOffsets.has(u.unit.id)) continue;
      if (!(stop?.units.includes(u.unit.id) && zoom>=4) && !layers.unitLabels && u.unit.id !== selectedUnitId && (detail === '全国' || !u.introLabelOpacity)) continue;
      const w = Math.max(26, mapUnitName(u).length * 4.5 + 5);
      const [x,y] = u.unit.labelOffset ?? [0,-20];
      const offset = place(u,w,8,[[x*0.6,y],[0,-21],[0,21],[w+13,0],[-w-13,0],[0,-31],[0,31],[-w-17,-32],[w+17,-32],[0,-47],[-w-17,-54],[w+17,-54],[0,-67]]);
      if (offset) unitOffsets.set(u.unit.id,offset);
    }
    if (zoom < 2.2) {
      // Place banners last so cities and military actions keep their positions.
      if (layers.transport) for (const line of projectedRailLines) for (const seg of line.segments) {
        const pts=seg.projected;
        for (let i=1; i<pts.length; i++) {
          const a=pts[i-1], b=pts[i];
          const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/(12*labelScale)));
          for (let j=0;j<=steps;j++) reserve({x:a.x+(b.x-a.x)*j/steps,y:a.y+(b.y-a.y)*j/steps},2,2);
        }
      }
      for (const camp of activeTheaterCampaigns) {
        if (!camp.theaterCenterLonLat) continue;
        const center = projectLonLat(camp.theaterCenterLonLat, DEFAULT_CHINA_PROJECTION);
        const w = Math.max(30,shortEvent(camp,worldState.date,true).length*4.6+12);
        const offset = place(center,w,15,[[92,-6],[92,-42],[-92,-42],[92,42],[-92,42],[124,-64],[-124,-64],[120,65],[-120,65],[0,-80],[0,80],[148,0],[-148,0]]);
        if (offset) shortcutOffsets.set(camp.id,offset);
      }
    }
    const allow = hotspotLabels(labelScale);
    const pocketLabels = new Set<string>();
    for (const r of visibleRegions) {
      if (cityOffsets.has(r.region.id) && !allow(r,r.region.historicalShortName)) cityOffsets.delete(r.region.id);
    }
    for (const b of shownBattles) {
      if (!allow(b,b.label)) battleOffsets.delete(b.id);
    }
    for (const u of counters) {
      if (outcomeOffsets.has(u.unit.id) && !allow(u,u.unit.outcomeLabel!)) outcomeOffsets.delete(u.unit.id);
    }
    for (const r of visibleRegions) {
      if (layers.military && zoom>=1.8 && r.encircledLabel && (r.encirclementStage??2)>=2 &&
          !(overview && sectors.includes(r)) && allow(r,r.encircledLabel)) pocketLabels.add(r.region.id);
    }
    for (const u of counters) {
      if (unitOffsets.has(u.unit.id) && !allow(u,mapUnitName(u))) unitOffsets.delete(u.unit.id);
    }
    const rearLabels=routes.map(({point})=>place(point,22,9,[[0,-18],[0,18],[32,0],[-32,0],[24,-18],[-24,18]]));
    const seatLabels=seats.flatMap(seat=>{
      const half=seat.label.length*5+10;
      const dx=half+20;
      const pos=place(seat.city,half,11,[[dx,-25],[-dx,-25],[dx,26],[-dx,26],[0,-45],[0,45],[dx+19,-49],[-dx-19,49],[-dx-19,-49],[dx+19,49],[0,-68],[0,68],[dx,-72],[-dx,-72]]);
      return pos?[{...seat,pos,half}]:[];
    });
    // Background names are optional. Do not displace action or city labels.
    const terrainLabels=new Set<string>();
    {
      const names=new Set(visibleRegions.filter(r=>cityOffsets.has(r.region.id)).map(r=>r.region.historicalShortName));
      function keep(key:string,name:string,pt:Point,dy:number) {
        if (names.has(name) || !place(pt,name.length*5.6+3,7,[[0,dy]])) return;
        terrainLabels.add(key);
        names.add(name);
      }
      if(!focusedCampaign && layers.historicalProvinces) for(const p of projectedHistProvinces) {
        if(p.priority!=='secondary'||zoom>=2.5) keep('province:'+p.id,p.name,p.pt,0);
      }
      if(layers.terrain) {
        if(zoom>=1.3) for(const river of projectedTerrain.rivers) if(!focusedCampaign || geography?.river===river.id) keep('river:'+river.id,river.name,river.mid,-6);
        for(const m of projectedTerrain.mountains) if(!focusedCampaign || geography?.mountain===m.id) keep('mountain:'+m.id,m.name,m.mid,7);
      }
    }
    const passLabel=geography?.pass && zoom>=1.45 && place(geography.pass,24,8,[[0,-16],[0,16],[32,0],[-32,0],[-32,-24],[32,24],[-36,22],[36,-22],[0,40],[-48,-14]]);
    return { seatLabels,passLabel, crossingOffsets, blockingOffsets, terrainLabels, rearLabels, supportOffset, pocketLabels, outcomeOffsets, cityOffsets, battleOffsets, unitOffsets, blockadeOffsets, shortcutOffsets, railOffset, snapshotOffset, civicPins, hqLabel, supplyTags, arcLabels };
  }, [accents, visibleRegions, visibleUnits, labelScale, layers, selectedUnitId, selectedRegionId, unitArcMorphMap, mapBattles, worldState.activeHqs, worldState.dayFraction, detail, zoom, focusedCampaign, showCivic, stop, overview, sectors, snapshot, snapshotPoint, worldState.activeEvents, worldState.date, worldState.regions, railPoint, worldState.activeBlockadeLines, activeTheaterCampaigns, tactical, pan, worldState.activeCrossings, projectedRailLines,overlayBoxes,viewport,routes,projectedTerrain,projectedHistProvinces,geography,seats]);

  const getCityShortLabel = (rs: RegionState) =>
    placeNameMode === 'historical' ? rs.region.historicalShortName : rs.region.modernShortName;

  return (
    <div className="map-viewport">
      <svg
        ref={mapSvg}
        className={isPlaying ? 'map-svg' : 'map-svg paused'}
        viewBox={`0 0 ${DEFAULT_CHINA_PROJECTION.width} ${DEFAULT_CHINA_PROJECTION.height}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={history.coverage.from.slice(0,4)+"至"+history.coverage.until.slice(0,4)+"年中国历史战略地图（WGS84地理投影）"}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={stopDrag}
        onMouseLeave={stopDrag}
        onClick={() => onSelectRailway(null)}
      >
        <defs>
          <pattern id="retroGrid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,0.045)" strokeWidth="1" />
          </pattern>
          <pattern id="landBase" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform={'scale('+1/Math.sqrt(zoom)+')'}>
            <rect width="8" height="8" fill="#d9dbd9" />
            {layers.voronoi && <circle cx="4" cy="4" r="0.85" fill="#55646a" opacity=".22"/>}
          </pattern>
          <clipPath id="chinaMainlandClip">
            {baseGeo.clipPaths.map((d, i) => (
              <path key={`clip-${i}`} d={d} />
            ))}
          </clipPath>
          <marker id="arrowSmall" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="2.6" markerHeight="2.6" orient="auto">
            <path d="M0 0 L10 5 L0 10Z" fill="#352d29" />
          </marker>
          <marker id="arrowSolid" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#f4c95d" stroke="#11161c" strokeWidth="1" />
          </marker>
          <marker id="arrowDashed" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(200, 62, 55, 0.85)" />
          </marker>
          <marker id="arrowTransfer" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#f7e3a1" stroke="#11161c" strokeWidth="0.8" />
          </marker>
        </defs>

        <rect
          x={0}
          y={0}
          width={DEFAULT_CHINA_PROJECTION.width}
          height={DEFAULT_CHINA_PROJECTION.height}
          fill="url(#retroGrid)"
        />

        <g
          className={guide?.follow ? "map-camera-group camera-follow" : "map-camera-group"}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) translate(${cxView}px, ${cyView}px) scale(${zoom}) translate(${-cxView}px, ${-cyView}px)`,
            transformOrigin: '0px 0px',
          }}
        >
          {/* Base Land Layer: selected geographic reference */}
          <g className="layer-geography-base">
            {baseGeo.outlines.map((o) => (
              <g key={o.key}>
                <path d={o.d} fill="#1b2631" transform="translate(3, 4)" opacity={0.35} />
                <path
                  d={o.d}
                  fill="url(#landBase)"
                  stroke="#5a503f"
                  strokeWidth={1.1 / Math.sqrt(zoom)}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </g>
            ))}

            {baseGeo.outlines.length === 0 && placeNameMode === 'historical' && (
              <>
                {/* Pass 1: Outer silhouette stroke only */}
                {baseGeo.provinces.map((p) => (
                  <path
                    key={`sil-${p.key}`}
                    d={p.d}
                    fill="#5a503f"
                    stroke="#5a503f"
                    strokeWidth={2.0 / Math.sqrt(zoom)}
                    strokeLinejoin="round"
                  />
                ))}
                {/* Pass 2: Seamless landmass fill with stroke="none" — ZERO modern internal borders! */}
                {baseGeo.provinces.map((p) => (
                  <path
                    key={`fill-${p.key}`}
                    d={p.d}
                    fill="url(#landBase)"
                    stroke="none"
                  />
                ))}
              </>
            )}

            {baseGeo.outlines.length === 0 && placeNameMode === 'modern' &&
              baseGeo.provinces.map((p) => (
                <path
                  key={`base-${p.key}`}
                  d={p.d}
                  fill="url(#landBase)"
                  stroke="#6b604b"
                  strokeWidth={0.85 / Math.sqrt(zoom)}
                  strokeLinejoin="round"
                >
                  <title>{p.name}</title>
                </path>
              ))}
          </g>

          {/* Radius-Clamped Voronoi Territory Layer clipped to the selected land mask */}
          {layers.voronoi && (
            <g className="layer-voronoi" clipPath="url(#chinaMainlandClip)">
              {voronoiCells.map((cell) => {
                const rs = worldState.regions[cell.id];
                if (!rs || !cell.pathD || !hasInfluence(rs)) return null;
                const fill=factionMap.get(rs.surfaceOwner)?.surfaceColor;
                if(!fill)return null;
                return (
                  <path
                    key={cell.id} data-influence={cell.id}
                    d={cell.pathD}
                    fill={fill}
                    stroke="rgba(60,52,40,0.12)"
                    strokeWidth={0.7 / Math.sqrt(zoom)}
                  />
                );
              })}
              {compareBase && voronoiCells.filter(c=>c.pathD && compareBase[c.id]?.surfaceOwner!==worldState.regions[c.id]?.surfaceOwner).map(c=>
                <g key={c.id} fill="none" strokeLinejoin="round" pointerEvents="none">
                  <path d={c.pathD} stroke="#553910" strokeWidth={6} vectorEffect="non-scaling-stroke"/>
                  <path d={c.pathD} stroke="#ffda44" strokeWidth={3.5} vectorEffect="non-scaling-stroke"/>
                </g>)}
            </g>
          )}

          {/* SINGLE Clean Set of Inner Administrative Divider Lines */}
          <g className="layer-boundaries" clipPath="url(#chinaMainlandClip)" style={{ pointerEvents: 'none' }}>
            {placeNameMode === 'historical' ? (
              <>
                {innerHistoricalGeo.dividers.map((p) => (
                  <path
                    key={p.key}
                    data-division={p.name}
                    d={p.d}
                    fill="none"
                    stroke="rgba(92, 58, 28, 0.54)"
                    strokeWidth={(p.isHist ? 1.1 : 0.85) / Math.sqrt(zoom)}
                    strokeDasharray={p.isHist ? '5 3' : undefined}
                    strokeLinejoin="round"
                  />
                ))}
                {innerHistoricalGeo.hints.map((h) => (
                  <path
                    key={h.key}
                    d={h.d}
                    fill="none"
                    stroke="rgba(90, 80, 63, 0.36)"
                    strokeWidth={0.85 / Math.sqrt(zoom)}
                    strokeDasharray="4 4"
                  />
                ))}
              </>
            ) : (
              <>
                {baseGeo.hints.map((h) => (
                  <path
                    key={h.key}
                    d={h.d}
                    fill="none"
                    stroke="rgba(90, 80, 63, 0.34)"
                    strokeWidth={0.85 / Math.sqrt(zoom)}
                    strokeDasharray="4 4"
                  />
                ))}
              </>
            )}
          </g>

          {/* Lightweight Vintage Terrain Layer */}
          {layers.terrain && (
            <g className="layer-terrain" style={{ pointerEvents: 'none' }}>
              {projectedTerrain.rivers.map((r) => (
                <g key={r.id} data-river={r.id}>
                  <path
                    d={r.d}
                    fill="none"
                    stroke={r.id==='river_yellow'||r.id==='river_yangtze'?'rgba(73,125,161,0.8)':'rgba(78,128,164,0.49)'}
                    strokeWidth={(r.name === '长江' || r.name === '黄河' ? 2.1 : 1.4) / Math.sqrt(zoom)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {geography?.river===r.id && <>
                    {!!geography.banks?.length && <clipPath id="active-bank-area">
                      {geography.banks.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={17}/>)}
                    </clipPath>}
                    <path data-river-focus={r.id} d={r.d} fill="none" stroke="#266989"
                      strokeWidth={2.7/Math.sqrt(zoom)} strokeLinecap="round"
                      clipPath={geography.banks?.length?'url(#active-bank-area)':undefined}/>
                  </>}
                  {terrainLabels.has('river:'+r.id) && (
                    <text
                      x={r.mid.x}
                      y={r.mid.y - 3 * labelScale}
                      textAnchor="middle"
                      fill="#345f75"
                      style={{paintOrder:'stroke',stroke:'#eee7d8',strokeWidth:1.9*labelScale}}
                      fontSize={8.8 * labelScale}
                      fontStyle="italic"
                    >
                      {r.name}
                    </text>
                  )}
                </g>
              ))}
              {projectedTerrain.mountains.map((m) => (
                <g key={m.id}>
                  <path
                    d={m.d}
                    fill="none"
                    stroke={geography?.mountain===m.id?'#82522c':'rgba(105, 86, 62, 0.28)'}
                    data-ridge-focus={geography?.mountain===m.id?m.id:undefined}
                    strokeWidth={1.5 / Math.sqrt(zoom)}
                    strokeDasharray="3 4"
                  />
                  {m.pts.map((pt, i) => (
                    <path
                      key={`${m.id}-${i}`}
                      d={`M ${pt.x - 4 * labelScale} ${pt.y + 2.5 * labelScale} L ${pt.x} ${pt.y - 3.2 * labelScale} L ${pt.x + 4 * labelScale} ${pt.y + 2.5 * labelScale}`}
                      fill="none"
                      stroke="rgba(96, 76, 54, 0.45)"
                      strokeWidth={1.1 / Math.sqrt(zoom)}
                    />
                  ))}
                  {terrainLabels.has('mountain:'+m.id) && (
                    <text
                      x={m.mid.x}
                      y={m.mid.y + 10 * labelScale}
                      textAnchor="middle"
                      fill="#392b21" style={{paintOrder:'stroke',stroke:'#efe2ce',strokeWidth:2*labelScale}}
                      fontSize={9 * labelScale}
                      letterSpacing="0.8"
                    >
                      {m.name}
                    </text>
                  )}
                </g>
              ))}
            </g>
          )}

          {geography?.pass && passLabel && (
            <g transform={`translate(${geography.pass.x} ${geography.pass.y}) scale(${labelScale})`} pointerEvents="none">
              <line x2={passLabel[0]} y2={passLabel[1]} stroke="#68482c" strokeWidth="0.9"/>
              <path transform={`translate(${passLabel[0]-17} ${passLabel[1]})`}
                d="M-5 4 V-4 H-2 V4 Z M2 4 V-4 H5 V4 Z" fill="#67401f" stroke="#ffebbd" strokeWidth="1"/>
              <text x={passLabel[0]+6} y={passLabel[1]+3} textAnchor="middle" fontSize="10" fontWeight="bold"
                fill="#4f321e" style={{paintOrder:'stroke',stroke:'#fff1d0',strokeWidth:2.5}}>{geography.pass.name}</text>
            </g>
          )}

          {/* Historical Province Labels */}
          {layers.historicalProvinces && !focusedCampaign && (
            <g className="layer-historical-provinces" style={{ pointerEvents: 'none' }}>
              {projectedHistProvinces.map((hp) => {
                if (!terrainLabels.has('province:'+hp.id)) return null;
                return (
                  <g key={hp.id} transform={`translate(${hp.pt.x}, ${hp.pt.y}) scale(${labelScale})`}>
                    <text
                      x={0}
                      y={0}
                      textAnchor="middle"
                      fill="#49321e"
                      fontSize={hp.priority === 'primary' ? '9.8' : '8.8'}
                      fontWeight="700"
                      letterSpacing="1"
                      style={{ paintOrder: 'stroke', stroke: 'rgba(244,235,208,0.85)', strokeWidth: 2.5 }}
                    >
                      {hp.name}
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {contact && (
            <g className="layer-contact" clipPath="url(#chinaMainlandClip)" pointerEvents="none" fill="none">
              {contact.removed && detail!=='全国' && <path data-contact="removed" d={contact.removed} stroke="#475462" strokeWidth={2} strokeDasharray="2 5" vectorEffect="non-scaling-stroke"/>}
              <path d={contact.current} stroke="#fff4d5" strokeWidth={3.6} vectorEffect="non-scaling-stroke" opacity={0.75} />
              <path d={contact.current} stroke="#60405c" strokeWidth={1.65} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
              {contact.added && <path data-contact="added" d={contact.added} stroke="#ad4611" strokeWidth={2.6} strokeDasharray="6 4" vectorEffect="non-scaling-stroke"/>}
            </g>
          )}
          {routes.length>0 && <g data-support="directions" pointerEvents="none">
            {routes.map(({point,end,angle,name},i)=>{
              const line='M'+point.x+' '+point.y+'L'+end.x+' '+end.y;
              const off=rearLabels[i];
              return <g key={name} data-rear={name}>
                <path d={line} stroke="#1c5659" strokeOpacity=".55" strokeWidth={3.6*labelScale}/>
                <path d={line} stroke="#98f1e9" strokeOpacity=".88" strokeWidth={2*labelScale}
                  strokeDasharray={6*labelScale+' '+4*labelScale} className="support-map-line"
                  style={{'--flow-distance':-20*labelScale} as React.CSSProperties}/>
                <path transform={`translate(${end.x} ${end.y}) rotate(${angle}) scale(${labelScale})`}
                  d="M2 0L-8 -4L-6 0L-8 4Z" stroke="#285453" strokeWidth="1.2" fill="#a1f7ed"/>
                <g transform={`translate(${point.x} ${point.y}) scale(${labelScale})`}>
                  <circle r="4" fill="#a1f7ed" stroke="#23494b" strokeWidth="1.6"/>
                  {off && <g transform={`translate(${off.join(' ')})`}>
                    <rect x="-21" y="-8" width="42" height="16" rx="3" fill="#164449" opacity=".92"/>
                    <text fill="#bcfff9" textAnchor="middle" y="3.4" fontSize="10">{name}</text>
                  </g>}
                </g>
              </g>;
            })}
          </g>}
          {/* Clickable & Hoverable Trunk Railways */}
          {layers.transport && (
            <g className="layer-railways">
              {projectedRailLines.map(({ line, segments }) => {
                const isLineHighlighted = activeRailwayId === line.id;
                return (
                  <g
                    key={line.id}
                    className={`railway-line-group ${isLineHighlighted ? 'highlighted' : ''}`}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => setHoveredRailwayId(line.id)}
                    onMouseLeave={() => setHoveredRailwayId((h) => (h === line.id ? null : h))}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectRailway(selectedRailwayId === line.id ? null : line.id);
                    }}
                  >
                    {segments.map((seg) => {
                      const fromOwner = worldState.regions[seg.fromRegionId]?.pointOwner;
                      const toOwner = worldState.regions[seg.toRegionId]?.pointOwner;
                      const repaired = isLineHighlighted && activeRailwayInfo?.progress.segments.has(seg.id);
                      const marked = seg.disruption?.date === worldState.date;
                      const direction=corridor(seg.id);
                      const opening=record?.entry.repair?.segments.includes(seg.id) && line.id===record.entry.railway;
                      const mixed = fromOwner && toOwner && fromOwner !== toOwner;
                      return (
                        <g key={seg.id} data-corridor={direction||undefined}>
                          <path
                            d={seg.d}
                            fill="none"
                            stroke="transparent"
                            strokeWidth={10 / Math.sqrt(zoom)}
                          />
                          <path
                            d={seg.d}
                            fill="none"
                            stroke={
                              marked ? '#b02d24' : repaired ? '#007664' : isLineHighlighted
                                ? '#e6b84c'
                                : mixed
                                ? '#995c26'
                                : '#2a241d'
                            }
                            strokeDasharray={direction?"6 5":undefined}
                            strokeWidth={(isLineHighlighted || marked ? 3.6 : mixed ? 1.85 : 1.55) / Math.sqrt(zoom)}
                            strokeLinecap="round"
                            opacity={isLineHighlighted ? 0.96 : marked ? 1 : mixed ? 0.68 : 0.51}
                          />
                          <path
                            d={seg.d}
                            fill="none"
                            display={direction?'none':undefined}
                            stroke={marked ? '#fff0ca' : repaired ? '#97ffe0' : isLineHighlighted ? '#11161c' : mixed ? '#fde68a' : '#f1e8d2'}
                            strokeWidth={0.95 / Math.sqrt(zoom)}
                            strokeDasharray={mixed ? '4 4' : '2.5 3.5'}
                            opacity={isLineHighlighted ? 1 : 0.68}
                          />
                          {opening && !direction && <path data-reopened={seg.id} className={isPlaying?'civic-trace':''}
                            pathLength="1" d={seg.d} stroke={templates.transport.color} strokeWidth={2/Math.sqrt(zoom)}
                            pointerEvents="none" fill="none" strokeLinecap="round"/>}
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </g>
          )}

          {/* 3-Stage Encirclement Visuals: Segmented Tactical Arcs + Supply-Cut Line (v6.1) */}
          {layers.military && (
            <g className="layer-encirclements">
              {visibleRegions.map((rs) => {
                if (!rs.encircledLabel || (overview && sectors.includes(rs))) return null;
                const stage = rs.encirclementStage ?? 2;
                const color = rs.encircledColor || '#f4c95d';
                const hasArcs = Boolean(rs.arcSegments && rs.arcSegments.length > 0);
                const progress = rs.siegeProgress ?? 1;
                const pocketR = ((stage === 1 ? 24 : stage === 2 ? 20 : 17) + 5 * (1 - progress)) * labelScale;
                const gap = rs.breakoutAngle;
                const opening = 22 + 24 * progress;
                const blockingOffset=blockingOffsets.get(rs.region.id);
                const [elx, ely] = pocketLabelOffset(rs);
                const supplyTag = supplyTags.get(rs.region.id);
                const duplicatePocket = !pocketLabels.has(rs.region.id) || mapBattles.some(b=>battleOffsets.has(b.id) &&
                  b.label===rs.encircledLabel && Math.hypot(b.x-rs.x,b.y-rs.y)<1);

                return (
                  <g key={`enc-${rs.region.id}`} data-pocket={tactical && sectors.includes(rs) ? undefined : rs.region.id}>
                    {/* Faint dashed supply-cut line from Nanjing toward encircled pocket */}
                    {rs.supplyFromPoint && (
                      <g style={{ pointerEvents: 'none' }}>
                        <g transform={`translate(${rs.x+(rs.supplyFromPoint.x-rs.x)*0.48} ${rs.y+(rs.supplyFromPoint.y-rs.y)*0.48}) scale(${labelScale})`}>
                          <path d="M-4 -4 L4 4 M-4 4 L4 -4" stroke="#172838" strokeWidth={4}/>
                          <path d="M-4 -4 L4 4 M-4 4 L4 -4" stroke="#ffcd73" strokeWidth={2}/>
                        </g>
                        <line
                          x1={rs.supplyFromPoint.x}
                          y1={rs.supplyFromPoint.y}
                          x2={rs.x + (rs.supplyFromPoint.x - rs.x) * 0.22}
                          y2={rs.y + (rs.supplyFromPoint.y - rs.y) * 0.22}
                          stroke="rgba(65, 95, 130, 0.8)"
                          strokeWidth={1.25 / Math.sqrt(zoom)}
                          strokeDasharray="4 4"
                        />
                        {supplyTag && rs.supplyLabel && (
                          <g
                            transform={`translate(${supplyTag.x}, ${supplyTag.y}) scale(${labelScale})`}
                          >
                            <rect
                              x={-28}
                              y={-6.5}
                              width={56}
                              height={12}
                              rx={2}
                              fill="rgba(17,22,28,0.88)"
                              stroke="rgba(169,198,232,0.58)"
                              strokeWidth={0.85}
                            />
                            <text x={0} y={2} textAnchor="middle" fill="#cbd8e8" fontSize="6.4" fontWeight="600">
                              {rs.supplyLabel}
                            </text>
                          </g>
                        )}
                      </g>
                    )}

                    {/* Converging operational lines */}
                    {!tactical && rs.convergingFromPoints && stage <= 2 && (
                      <g opacity={stage === 1 ? 0.88 : 0.36} style={{ pointerEvents: 'none' }}>
                        {rs.convergingFromPoints.map((fp, i) => (
                          <line
                            key={`cv-${rs.region.id}-${i}`}
                            x1={fp.x}
                            y1={fp.y}
                            x2={rs.x}
                            y2={rs.y}
                            stroke={color}
                            strokeWidth={1.45 / Math.sqrt(zoom)}
                            strokeDasharray="5 3"
                            markerEnd="url(#arrowSolid)"
                          />
                        ))}
                      </g>
                    )}

                    {/* Segmented Tactical Arc Ring (replaces redundant overlapping red counter!) */}
                    {stage >= 2 && hasArcs && (
                      <g className="encirclement-arc-ring">
                        <circle
                          cx={rs.x}
                          cy={rs.y}
                          r={pocketR - 2.5 * labelScale}
                          fill={stage === 3 ? 'rgba(17,22,28,0.2)' : 'rgba(17,22,28,0.1)'}
                          stroke="none"
                          style={{ pointerEvents: 'none' }}
                        />
                        {rs.arcSegments!.map((seg) => {
                          if (hideArc.has(seg.id)) return null;
                          const isSiege = seg.task === 'siege';
                          const isSegHovered = hoveredArc?.id === seg.id;
                          const isParentSelected = selectedUnitId === seg.unitId;
                          const arcR = (isSiege ? pocketR : pocketR + 3.2 * labelScale);
                          const inset = isSiege ? (seg.endAngle - seg.startAngle) * 0.28 * (1 - progress) : 0;
                          const d = describeArcPath(rs.x, rs.y, arcR, seg.startAngle + inset, seg.endAngle - inset);
                          const midDeg = (seg.startAngle + seg.endAngle) / 2;
                          const lblPos = arcLabels.get(seg.id);
                          const arcTip = polarToCartesian(rs.x,rs.y,arcR,midDeg);
                          const shortSegLabel = isSiege ? '围攻' : '阻援';

                          return (
                            <g
                              key={seg.id} data-arc={seg.id}
                              style={{ cursor: 'pointer' }}
                              onMouseEnter={() => setHoveredArc(seg)}
                              onMouseLeave={() => setHoveredArc((h) => (h?.id === seg.id ? null : h))}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectUnit(seg.unitId);
                              }}
                            >
                              {/* Generous invisible hit path */}
                              <path d={d} fill="none" stroke="transparent" strokeWidth={10 * labelScale} />
                              {/* Dark crisp backing stroke */}
                              <path
                                d={d}
                                fill="none"
                                stroke="#11161c"
                                strokeWidth={(isSiege ? 5.6 : 4.2) * labelScale}
                                strokeLinecap="butt"
                                opacity={0.82}
                              />
                              {/* Visible tactical arc slice */}
                              <path
                                d={d}
                                fill="none"
                                stroke={
                                  isSegHovered || isParentSelected
                                    ? '#ffe082'
                                    : isSiege
                                    ? '#c83e37'
                                    : '#ffd269'
                                }
                                strokeWidth={(isSegHovered || isParentSelected ? 4.4 : isSiege ? 3.8 : 2.5) * labelScale}
                                strokeDasharray={isSiege ? undefined : `${3.8 * labelScale} ${2.8 * labelScale}`}
                                strokeLinecap="butt"
                              />
                              {lblPos && <line x1={arcTip.x} y1={arcTip.y} x2={lblPos.x} y2={lblPos.y}
                                stroke="#634322" strokeWidth={labelScale} pointerEvents="none"/>}
                              {lblPos && (
                                <text data-arc-label={seg.id}
                                  x={lblPos.x}
                                  y={lblPos.y}
                                  textAnchor="middle" dominantBaseline="central"
                                  fill="#ffe082"
                                  fontSize={6.5 * labelScale}
                                  fontWeight="700"
                                  style={{
                                    pointerEvents: 'none',
                                    paintOrder: 'stroke',
                                    stroke: '#11161c',
                                    strokeWidth: 2 * labelScale,
                                  }}
                                >
                                  {seg.label.split(/[（(]/)[0] || shortSegLabel}
                                </text>
                              )}
                            </g>
                          );
                        })}
                        {zoom >= 1.8 && !assaults.some(b=>Math.hypot(b.x-rs.x,b.y-rs.y)<1) && (
                          <text
                            x={rs.x + elx * labelScale}
                            y={rs.y + ely * labelScale}
                            textAnchor="middle"
                            fill="#ffe082"
                            fontSize={7.8 * labelScale}
                            fontWeight="700"
                            style={{
                              pointerEvents: 'none',
                              paintOrder: 'stroke',
                              stroke: '#11161c',
                              strokeWidth: 2.2 * labelScale,
                            }}
                          >
                            {!duplicatePocket && rs.encircledLabel}
                          </text>
                        )}
                      </g>
                    )}

                    {/* Fallback dashed ring when no arcSegments are defined */}
                    {stage >= 2 && !hasArcs && (
                      <g style={{ pointerEvents: 'none' }}>
                        {gap !== undefined ? (
                          <g data-action="breakout">
                          <path d={describeArcPath(rs.x, rs.y, pocketR, gap + opening, gap + 360 - opening)}
                            stroke={color} strokeWidth={2 * labelScale} strokeDasharray="5 3" fill="none">
                            <title>突围方向示意</title>
                          </path>
                          <g transform={`translate(${rs.x} ${rs.y}) rotate(${gap}) scale(${labelScale})`}>
                            <path d="M13 0H34 M27 -5L34 0 27 5" stroke="#fff5d2" fill="none" strokeWidth="5"/>
                            <path d="M13 0H34 M27 -5L34 0 27 5" stroke="#703322" fill="none" strokeWidth="2.6"/>
                          </g>
                          </g>
                        ) : <circle
                          cx={rs.x}
                          cy={rs.y}
                          r={pocketR}
                          fill={stage === 3 ? 'rgba(17,22,28,0.24)' : 'rgba(17,22,28,0.12)'}
                          stroke={color}
                          strokeWidth={(stage === 3 ? 1.8 : 2.4) / Math.sqrt(zoom)}
                          strokeDasharray="5 3"
                          className={stage === 2 ? 'encircle-ring-spin' : 'encircle-ring-fade'}
                        />}
                        {zoom >= 1.8 && (
                          <text
                            x={rs.x + elx * labelScale}
                            y={rs.y + ely * labelScale}
                            textAnchor="middle"
                            fill="#ffe082"
                            fontSize={7.8 * labelScale}
                            fontWeight="700"
                            style={{ paintOrder: 'stroke', stroke: '#11161c', strokeWidth: 2.2 * labelScale }}
                          >
                            {!duplicatePocket && rs.encircledLabel}
                          </text>
                        )}
                      </g>
                    )}

                    {/* Blocking X marker only when no segmented blocking arc is already shown */}
                    {rs.blockingPoint && !rs.arcSegments?.some((a) => a.task === 'blocking') && (
                      <g
                        transform={`translate(${rs.blockingPoint.x}, ${rs.blockingPoint.y}) scale(${labelScale})`}
                        style={{ pointerEvents: 'none' }}
                      >
                        <title>{rs.blockingLabel ?? '阻援位置示意'}</title>
                        <path d="M-6 -2.5H6M-6 2.5H6" stroke="#352719" strokeWidth="4"/>
                        <path d="M-6 -2.5H6M-6 2.5H6" stroke="#ffd269" strokeWidth="2"/>
                        {blockingOffset && rs.blockingLabel && (
                          <text
                            x={blockingOffset[0]}
                            y={blockingOffset[1]+3}
                            textAnchor="middle"
                            fill="#ffd7d2"
                            fontSize="7.0"
                            fontWeight="700"
                            style={{ paintOrder: 'stroke', stroke: '#11161c', strokeWidth: 2 }}
                          >
                            {rs.blockingLabel}
                          </text>
                        )}
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* City Dots & Micro-Nodes */}
          {layers.zones && (
            <g className="layer-zones">
              {visibleRegions.map((rs) => {
                const { region } = rs;
                const pointFaction = factionMap.get(rs.pointOwner);
                const isSelected = selectedRegionId === region.id && !selectedUnitId;
                const isHovered = hoveredRegionId === region.id;
                const isMajor = region.importance === 'capital' || region.importance === 'major';
                const isFrontier = region.importance === 'frontier';
                const isBattlefield = region.importance === 'battlefield';
                const isMinorNode = Boolean(region.theaterOnly || region.isMinor || isBattlefield);
                const showDetailPill = isMinorNode
                  ? isHovered || (isSelected && layers.cityStats)
                  : isHovered || layers.cityStats;
                const showLabel = cityOffsets.has(region.id) || isHovered || isSelected || showDetailPill;
                const isSplit = !isMinorNode && hasInfluence(rs) && rs.pointOwner !== rs.surfaceOwner && rs.pointOwner!=='neutral';
                const record=controlRecord(rs,worldState.date);
                const unknown=rs.pointOwner==='neutral' && !record;
                const ringColor=isSplit ? factionMap.get(rs.surfaceOwner)?.color : undefined;
                const garrisonMismatch = rs.activeGarrisons.find((g) => g.factionId !== rs.pointOwner);
                const cityName=getCityShortLabel(rs);
                const metrics=cityLabelMetrics(cityName.length,!!isMinorNode,isMajor,isFrontier,!!garrisonMismatch);
                const dotR = (isMinorNode ? 2.6 : isMajor ? 5.2 : isFrontier ? 3.5 : 4.1) * labelScale;
                const [ox, oy] = cityOffsets.get(region.id) ?? region.labelOffset ?? [0, -10];
                const clusterCount = eventCountByRegion.get(region.id) ?? 0;

                return (
                  <g
                    key={region.id} data-city={region.id} data-control={record?.kind} data-split={isSplit||undefined}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectRegion(region.id);
                    }}
                    onMouseEnter={() => setHoveredRegionId(region.id)}
                    onMouseLeave={() => setHoveredRegionId((h) => (h === region.id ? null : h))}
                    style={{ cursor: 'pointer' }}
                  >
                    {!guideMarker && (stop?.compareRegions?.includes(region.id) ?? (stop?.region === region.id)) && (
                      <circle cx={rs.x} cy={rs.y} r={11*labelScale} fill="none" stroke="#fff2b8"
                        strokeWidth={2.1*labelScale} strokeDasharray={3*labelScale} pointerEvents="none" />
                    )}
                    {/* Generous invisible hit area for tiny neutral micro-nodes */}
                    {isMinorNode && (
                      <circle cx={rs.x} cy={rs.y} r={9 * labelScale} fill="transparent" />
                    )}

                    {showCivic && rs.isHighlighted && !rs.encircledLabel && !isMinorNode && (
                      <circle
                        cx={rs.x}
                        cy={rs.y}
                        r={dotR + 5.2 * labelScale}
                        fill="none"
                        stroke={rs.activePolicies[0]?.highlightColor || '#f4c95d'}
                        strokeWidth={1.9 / Math.sqrt(zoom)}
                        opacity={0.85}
                      />
                    )}

                    {isMinorNode ? (
                      <>
                        {/* Soft muted outer ring for minor battlefield micro-nodes */}
                        <circle
                          cx={rs.x}
                          cy={rs.y}
                          r={(isHovered || isSelected ? 4.8 : 4.2) * labelScale}
                          fill={isHovered || isSelected ? 'rgba(230,184,76,0.16)' : 'rgba(65,58,48,0.08)'}
                          stroke={isSelected ? '#e6b84c' : isHovered ? '#6e6250' : 'rgba(72,64,52,0.42)'}
                          strokeWidth={(isSelected ? 1.4 : 0.85) * labelScale}
                        />
                        <circle
                          cx={rs.x}
                          cy={rs.y}
                          r={dotR}
                          fill={isSelected ? '#5a503f' : isHovered ? '#4a5562' : '#586068'}
                          stroke="#d9dbd9"
                          strokeWidth={0.7 * labelScale}
                        />
                      </>
                    ) : (
                      <>
                        {isSelected && <circle cx={rs.x} cy={rs.y} r={dotR+5*labelScale}
                          fill="none" stroke="#f6bf35" strokeWidth={1.8*labelScale}/>}
                        {(isMajor || isSplit || !!record || unknown) && (
                          <circle
                            cx={rs.x}
                            cy={rs.y}
                            r={dotR + 2.2 * labelScale}
                            fill="none"
                            stroke={ringColor??(unknown?'#6e6453':'#11161c')}
                            strokeDasharray={record?.kind==='contested'||record?.kind==='occupation' ? '3 2' : undefined}
                            strokeWidth={(isSplit ? 2.2 : 1.2) * labelScale}
                          />
                        )}
                        <circle
                          cx={rs.x}
                          cy={rs.y}
                          r={dotR}
                          fill={unknown?'#faf2da':record?.kind==='administration'?'#17756e':pointFaction?.color??'#faf2da'}
                          stroke="#11161c"
                          strokeWidth={1.2 * labelScale}
                        />
                      </>
                    )}

                    {showLabel && Math.hypot(ox,oy) > 21 && (
                      <line x1={rs.x} y1={rs.y} x2={rs.x + ox*labelScale} y2={rs.y + oy*labelScale}
                        stroke="#342e29" strokeOpacity={0.52} strokeWidth={0.85} vectorEffect="non-scaling-stroke" pointerEvents="none" />
                    )}
                    {showLabel && (
                      <g transform={`translate(${rs.x + ox * labelScale}, ${rs.y + oy * labelScale}) scale(${labelScale})`}>
                        <text data-city-name={region.id}
                          x={-metrics.badge/2}
                          y={3}
                          textAnchor="middle"
                          fill={isMinorNode ? '#3b3328' : '#171d24'}
                          fontSize={metrics.font}
                          fontWeight={isMajor ? '800' : isMinorNode ? '600' : '700'}
                          style={{ paintOrder: 'stroke', stroke: '#f8f2e4', strokeWidth: isMinorNode ? 2.6 : 3.1 }}
                        >
                          {cityName}
                        </text>
                        {garrisonMismatch && <g data-garrison={region.id} transform={`translate(${cityName.length*metrics.font/2+1} -1)`}>
                          <title>{cityName} · 城点驻控与驻军记录分列，点击查看详情</title>
                          <rect x="-7" y="-7" width="14" height="14" rx="3" fill="#253548" stroke="#fff1cf" strokeWidth="1.2"/>
                          <text textAnchor="middle" y="3.6" fill="#ffdf95" fontSize="10" fontWeight="700">驻</text>
                        </g>}

                        {showDetailPill && (
                          <g transform="translate(0, 13)">
                            <rect
                              x={-36}
                              y={-7}
                              width={72}
                              height={13}
                              rx={2}
                              fill="rgba(23,29,36,0.92)"
                              stroke={isMinorNode ? '#8f856d' : pointFaction?.color ?? '#e6b84c'}
                              strokeWidth={1.1}
                            />
                            <text
                              x={0}
                              y={2.5}
                              textAnchor="middle"
                              fill="#f7f2e7"
                              fontSize="7.4"
                              fontFamily="monospace"
                            >
                              {formatTroopsWan(rs.troopsWan)} · 经{rs.economyTotal}
                            </text>
                          </g>
                        )}
                      </g>
                    )}

                    {!focusedCampaign && clusterCount >= 2 && (
                      <g
                        transform={`translate(${rs.x + 11 * labelScale}, ${rs.y - 10 * labelScale}) scale(${labelScale})`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenEventsForRegion(region.id);
                        }}
                      >
                        <title>{`当前事件（${clusterCount}）：${(eventTitlesByRegion.get(region.id) ?? []).join('、')}`}</title>
                        <circle cx={0} cy={0} r={7.2} fill="#e6b84c" stroke="#11161c" strokeWidth={1.4} />
                        <text x={0} y={3} textAnchor="middle" fill="#11161c" fontSize="8.2" fontWeight="800">
                          {clusterCount}
                        </text>
                      </g>
                    )}

                    {layers.policy && rs.recentDeltaText && (isHovered || (isSelected && zoom >= 1.8 && !focusedCampaign)) && (
                      <g transform={`translate(${rs.x}, ${rs.y - 20 * labelScale}) scale(${labelScale})`}>
                        <rect
                          x={-40}
                          y={-8}
                          width={80}
                          height={13}
                          fill="#171d24"
                          stroke={rs.activePolicies[0]?.highlightColor || '#e6b84c'}
                          strokeWidth={1.1}
                        />
                        <text
                          x={0}
                          y={1.5}
                          textAnchor="middle"
                          fill={rs.activePolicies[0]?.highlightColor || '#e6b84c'}
                          fontSize="7.2"
                          fontFamily="monospace"
                          fontWeight="700"
                        >
                          {rs.recentDeltaText}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {layers.military && <g className="layer-action-trails">
            {visibleUnits.map(u => {
              const trail = u.actionTrail;
              if (!trail || trail.points.length < 2) return null;
              const color = factionMap.get(u.currentFactionId ?? u.unit.factionId)?.color ?? '#614632';
              const movement = movementStyles[trail.kind];
              const inFocus=trail.eventId===focusedCampaign?.id;
              const secondary=!!focusedCampaign && !inFocus && selectedUnitId!==u.unit.id && hoveredUnitId!==u.unit.id && !highlightedUnitIds?.includes(u.unit.id);
              const points = trail.points.map(p => p.x+','+p.y).join(' ');
              const movingLeg = u.moving && trail.points.length>1;
              const past = movingLeg ? trail.points.slice(0,-1) : trail.points;
              const prev = trail.points[trail.points.length-2];
              const angle = Math.atan2(u.y-prev.y,u.x-prev.x)*180/Math.PI;
              const selected = selectedUnitId === u.unit.id || hoveredUnitId === u.unit.id;
              return <g key={u.unit.id} data-action={trail.kind} data-unit={u.unit.id} opacity={secondary ? .28 : 1}
                onClick={e=>{e.stopPropagation();onSelectUnit(u.unit.id)}} cursor="pointer">
                <title>{u.currentName} · {trail.label ?? movement.label}（示意）</title>
                <polyline points={points} fill="none" stroke="transparent" strokeWidth={9/zoom}/>
                <polyline points={points} fill="none" stroke="#fff4ce" opacity=".85" strokeWidth={4*labelScale}/>
                {past.length>1 && <polyline data-leg="past" points={past.map(p=>p.x+','+p.y).join(' ')} fill="none" stroke={color}
                  strokeWidth={2*labelScale} strokeDasharray={movement.dash.map(n=>n*labelScale).join(' ')} opacity={selected ? .9 : .65}/>}
                {!secondary && routeDirections(past,labelScale).map(({x,y,angle},i)=>
                  <path key={i} data-leg="direction" transform={`translate(${x} ${y}) rotate(${angle}) scale(${labelScale})`}
                    d="M-3 -4 L3 0 L-3 4 Z" fill={color} stroke="#fff4ce" strokeWidth="1" pointerEvents="none"/>)}
                {movingLeg && <polyline data-leg="current" points={prev.x+','+prev.y+' '+u.x+','+u.y} fill="none" stroke={color} strokeWidth={(selected?3:2.6)*labelScale}
                  style={u.moving ? {animation: "march-flow 1.5s linear infinite", "--dash-cycle": -movement.dash.reduce((sum,n)=>sum+n,0)*labelScale} as React.CSSProperties : undefined}
                  strokeDasharray={movement.dash.map(n=>n*labelScale).join(' ')} opacity={1}/>}
                {zoom>=2.5 && trail.points.slice(0,-1).map((p,i)=>
                  <circle key={i} cx={p.x} cy={p.y} r={2*labelScale} fill={color} stroke="#fff4ce" strokeWidth={labelScale}/>)}
                {(zoom >= 1.45 || selected || inFocus) && (detail==='全国' && !selected ? trail.milestones.slice(-1) : trail.milestones).map(m =>
                  <path key={m.date} data-evidence={m.date} onClick={e=>{e.stopPropagation();inspectRoutePoint(m)}} transform={`translate(${m.x} ${m.y}) scale(${labelScale})`}
                    d="M0 -5 L5 0 0 5 -5 0Z" fill="#ffcf58" stroke="#34271c" strokeWidth={1.4}>
                    <title>{m.date} · {m.label}（地点示意）</title>
                  </path>)}
                {movingLeg && !secondary && <g transform={`translate(${u.x} ${u.y}) rotate(${angle}) scale(${labelScale})`} pointerEvents="none">
                  {marchCues(Math.hypot(u.x-prev.x,u.y-prev.y)/labelScale,trail.kind).map(distance=>
                    <g key={distance} data-leg="heading" transform={`translate(-${distance} 0)`} fill="none" strokeLinejoin="round">
                      <path d={movement.arrow} stroke="#fff4ce" strokeWidth="4.6"/>
                      <path d={movement.arrow} stroke={color} strokeWidth="2.5"/>
                    </g>)}
                </g>}
              </g>;
            })}
          </g>}

          {/* Compact Tactical Geometric Counters + Intro Flash Labels (v6!) */}
          {layers.military && (
            <g className="layer-units">
              {visibleUnits.map((us) => {
                // v11.1: Smooth morph into segmented arc ring during encirclement (2-day fade out/in)
                const morphAlpha = unitArcMorphMap.get(us.unit.id) ?? 1;
                if (morphAlpha <= 0.02) return null;

                const faction = factionMap.get(us.currentFactionId ?? us.unit.factionId);
                const isCovert = !us.spotted;
                const isDetachment = us.unit.role === 'blocking' || us.unit.role === 'detachment';
                const isUnitSelected = selectedUnitId === us.unit.id;
                const isHovered = hoveredUnitId === us.unit.id;

                const isUprising = us.currentTransitionType === 'uprising';
                const isSurrendered = us.currentTransitionType === 'surrender';
                const isPeacefulTr = us.currentTransitionType === 'peaceful';
                const isEliminating = Boolean(us.inResolutionWindow && us.unit.outcome === 'eliminated' && !isSurrendered && !isPeacefulTr);
                const isRippleOutcome = Boolean(isUprising && us.inResolutionWindow);
                const outcome = us.inResolutionWindow ? us.unit.outcomeLabel : undefined;
                const badgeWidth = Math.max(44, (outcome?.length ?? 0) * 8 + 8);
                const badgePos=outcomeOffsets.get(us.unit.id);
                const resP = us.resolutionProgress ?? 0;
                const isEnclosedTarget =
                  !isEliminating &&
                  !isRippleOutcome &&
                  enclosedIds.has(us.unit.id);
                const stageDim =
                  highlightedUnitIds && highlightedUnitIds.length > 0 && !highlightedUnitIds.includes(us.unit.id)
                    ? 0.3
                    : 1;
                const isUnknownTier = us.strengthTier === 'unknown';
                const isResolvedExit = Boolean(us.isResolvedExit);
                const strengthScale = us.strengthScale ?? 1.0;
                const resOpacity =
                  (isResolvedExit
                    ? (us.lifecycleFadeOpacity ?? Math.max(0.18, 0.68 - resP * 0.5))
                    : isEliminating
                    ? Math.max(0.18, 1 - resP * 0.85)
                    : isEnclosedTarget
                    ? 0.65
                    : 1) *
                  morphAlpha *
                  stageDim;
                const resScale = isResolvedExit
                  ? (us.lifecycleScale ?? 0.85)
                  : isEliminating
                  ? Math.max(0.56, 1 - resP * 0.42)
                  : 1;

                const isGreyExit = isSurrendered || (isResolvedExit && !isPeacefulTr && us.unit.outcome !== 'eliminated' && us.unit.outcome !== 'withdrew');
                const unitFill = isGreyExit
                  ? '#6b7280'
                  : isRippleOutcome
                  ? lerpHexColor('#2e67a3', '#c83e37', 0.3 + resP * 0.7)
                  : isCovert
                  ? faction?.covertColor ?? 'rgba(200, 62, 55, 0.38)'
                  : faction?.color ?? '#c83e37';
                const accentBorder = isUnitSelected
                  ? '#ffffff'
                  : isResolvedExit
                  ? '#8a95a5'
                  : isUnknownTier
                  ? '#b8c4d4'
                  : isRippleOutcome
                  ? '#ffe082'
                  : us.unit.commandGroup?.accentColor ?? '#11161c';
                const parentState = currentParent(us);
                const baseCounterSize = isDetachment ? 9 : isHovered || isUnitSelected ? 17 : focusedCampaign ? 12 : 13;
                const counterSize = Number((baseCounterSize * strengthScale).toFixed(1));

                // Show compact name tag on: toggle ON, hover, selected, resolution badge, OR brief intro flash!
                const introOpacity = us.introLabelOpacity ?? 0;
                const forceLabel = focusUnitName(us,focusedCampaign?.id,zoom,worldState.date) || !!us.actionTrail || layers.unitLabels || isHovered || isUnitSelected || (zoom >= 4 && stop?.units.includes(us.unit.id));
                const labelOpacity = forceLabel ? 1 : detail === '全国' || introOpacity<=0 ? 0 : Math.max(0.92,introOpacity);
                const offset = unitOffsets.get(us.unit.id);
                const [ulx, uly] = offset ?? [0, outcome ? 21 : -21];
                const nameWidth = Math.max(52, mapUnitName(us).length * 9 + 10);

                return (
                  <g key={us.unit.id}>
                    {/* Subtle movement trail */}
                    {!us.actionTrail && us.trailPoints && us.trailPoints.length > 1 && (zoom >= 1.4 || isHovered || isUnitSelected) && (
                      <polyline
                        points={us.trailPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                        fill="none"
                        stroke={faction?.color ?? '#e6b84c'}
                        strokeWidth={1.1 / Math.sqrt(zoom)}
                        strokeDasharray="3 3"
                        opacity={isHovered || isUnitSelected ? 0.72 : 0.34}
                      />
                    )}

                    {/* Dashed link to parent unit for split blocking detachments */}
                    {isDetachment && parentState && (
                      <line
                        x1={parentState.x}
                        y1={parentState.y}
                        x2={us.x}
                        y2={us.y}
                        stroke={accentBorder}
                        strokeWidth={(isHovered || isUnitSelected ? 1.8 : 1.1) / Math.sqrt(zoom)}
                        strokeDasharray={isResolvedExit || isUnknownTier ? '2.5 2' : '3 3'}
                        opacity={0.78}
                      />
                    )}

                    {/* Live maneuver / rail / curved sea & air transfer arrow */}
                    {!us.actionTrail && us.moving && us.fromPoint && us.toPoint && (() => {
                      const fx = us.fromPoint.x;
                      const fy = us.fromPoint.y;
                      const tx = us.toPoint.x;
                      const ty = us.toPoint.y;
                      const isSea = us.transferMode === 'sea';
                      const isAir = us.transferMode === 'air';
                      const curveD=(isSea||isAir) && us.pathPoints?.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');

                      if (isSea || isAir) {
                        return (
                          <g>
                            <path
                              d={curveD || undefined}
                              fill="none"
                              stroke={isSea ? 'rgba(114, 213, 255, 0.88)' : 'rgba(247, 227, 161, 0.86)'}
                              strokeWidth={(isSea ? 2.0 : 1.7) / Math.sqrt(zoom)}
                              strokeDasharray={isSea ? '5 3.5' : '2.5 3.5'}
                              markerEnd={isSea ? 'url(#arrowSolid)' : 'url(#arrowTransfer)'}
                            />
                          </g>
                        );
                      }

                      const pathPts = us.pathPoints && us.pathPoints.length > 1 ? us.pathPoints : [{ x: fx, y: fy }, { x: tx, y: ty }];
                      const pathD = pathPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
                      return (
                        <g>
                          {us.transferMode === 'rail' && (
                            <path
                              d={pathD}
                              fill="none"
                              stroke="#11161c"
                              strokeWidth={3.1 / Math.sqrt(zoom)}
                              opacity={0.62}
                            />
                          )}
                          <path
                            d={pathD}
                            fill="none"
                            stroke={
                              us.transferMode === 'rail'
                                ? '#f4c95d'
                                : isCovert
                                ? 'rgba(200, 62, 55, 0.85)'
                                : faction?.color ?? '#f4c95d'
                            }
                            strokeWidth={(us.transferMode === 'rail' ? 1.9 : isCovert ? 1.9 : 2.1) / Math.sqrt(zoom)}
                            strokeDasharray={
                              us.transferMode === 'rail' ? '3.5 3.5' : isCovert ? '6 4' : undefined
                            }
                            opacity={0.82}
                            markerEnd={tactical || overview ? "url(#arrowSmall)" : isCovert ? 'url(#arrowDashed)' : 'url(#arrowSolid)'}
                          />
                        </g>
                      );
                    })()}

                    {/* Compact Tactical Counter + Dignified Resolution Animations (v6.1) */}
                    <g
                      transform={`translate(${us.x}, ${us.y}) scale(${labelScale * resScale})`}
                      opacity={resOpacity}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectUnit(us.unit.id);
                      }}
                      onMouseEnter={() => setHoveredUnitId(us.unit.id)}
                      onMouseLeave={() => setHoveredUnitId((h) => (h === us.unit.id ? null : h))}
                      style={{ cursor: 'pointer' }}
                    >
                      {isRippleOutcome && (
                        <>
                          <circle
                            cx={0}
                            cy={0}
                            r={counterSize * (0.85 + resP * 1.45)}
                            fill="none"
                            stroke="#ffe082"
                            strokeWidth={1.8 * (1 - resP * 0.6)}
                            opacity={Math.max(0.12, 1 - resP * 0.85)}
                          />
                          <circle
                            cx={0}
                            cy={0}
                            r={counterSize * (0.65 + resP * 0.85)}
                            fill="none"
                            stroke="#ffffff"
                            strokeWidth={1.2}
                            opacity={Math.max(0.1, 0.9 - resP * 0.8)}
                          />
                        </>
                      )}

                      {isEliminating && (
                        <circle
                          cx={0}
                          cy={0}
                          r={counterSize * 0.92}
                          fill="none"
                          stroke="#f4c95d"
                          strokeWidth={1.4}
                          strokeDasharray="4 4"
                          opacity={0.78}
                        />
                      )}

                      {(isUnitSelected || (us.encircled && !assaults.some(b=>b.targets?.includes(us.unit.id)))) && !isEliminating && (
                        <circle
                          cx={0}
                          cy={0}
                          r={counterSize * 0.78}
                          fill="none"
                          stroke={isUnitSelected ? '#ffffff' : '#f4c95d'}
                          strokeWidth={isUnitSelected ? 2.0 : 1.6}
                          strokeDasharray={us.encircled ? '3 2' : undefined}
                        />
                      )}

                      <CommandIcon
                        symbol={us.unit.commandGroup?.symbol ?? 'circle'}
                        x={0}
                        y={0}
                        size={counterSize}
                        fill={unitFill}
                        stroke={accentBorder}
                        strokeWidth={isUnitSelected ? 2.1 : 1.4}
                        strokeDasharray={isGreyExit || isResolvedExit || isUnknownTier ? '2.5 2' : isCovert ? '3 2' : undefined}
                      />

                      {isEliminating && (
                        <path
                          d={`M ${-counterSize * 0.28} ${-counterSize * 0.28} L ${counterSize * 0.28} ${counterSize * 0.28} M ${counterSize * 0.28} ${-counterSize * 0.28} L ${-counterSize * 0.28} ${counterSize * 0.28}`}
                          stroke="#fff"
                          strokeWidth={1.6}
                          opacity={0.92}
                        />
                      )}

                      {outcome && badgePos && (
                        <g transform={`translate(${badgePos.join(",")})`} style={{ pointerEvents: 'none' }}>
                          <line x2={-badgePos[0]} y2={-badgePos[1]} stroke="#583329" strokeWidth={1} />
                          <rect
                            x={-badgeWidth / 2}
                            y={-6.5}
                            width={badgeWidth}
                            height={12}
                            rx={2}
                            fill={isRippleOutcome ? 'rgba(130, 32, 26, 0.92)' : 'rgba(20, 24, 30, 0.9)'}
                            stroke={isRippleOutcome ? '#ffe082' : '#d6b672'}
                            strokeWidth={0.9}
                          />
                          <text
                            x={0}
                            y={2}
                            textAnchor="middle"
                            fill={isRippleOutcome ? '#ffe082' : '#f1ede4'}
                            fontSize="9"
                            fontWeight="700"
                          >
                            {outcome}
                          </text>
                        </g>
                      )}

                    </g>
                    <g transform={`translate(${us.x}, ${us.y}) scale(${labelScale * resScale})`}
                      opacity={stageDim<1 && !isUnitSelected && !isHovered ? 0 : (isResolvedExit || isEliminating ? resOpacity : 1)}
                      pointerEvents="none">
                      {(Math.abs(uly)>38 || us.actionTrail || focusUnitName(us,focusedCampaign?.id,zoom,worldState.date)) && offset && <line x2={ulx} y2={uly} stroke={accentBorder} strokeWidth={1.2} pointerEvents="none"/>}
                      {(offset || isHovered || isUnitSelected) && labelOpacity > 0.04 && (
                        <g
                          data-unit-label={us.unit.id} transform={`translate(${ulx}, ${uly})`}
                          style={{ opacity: labelOpacity, transition: 'opacity 0.28s ease', pointerEvents: 'none' }}
                        >
                          <rect
                            x={-nameWidth / 2}
                            y={-8}
                            width={nameWidth}
                            height={15}
                            rx={2}
                            fill="#101d2b"
                            stroke={accentBorder}
                            strokeWidth={0.9}
                          />
                          <text
                            x={0}
                            y={2}
                            textAnchor="middle"
                            fill="#fff9e9"
                            fontSize="9.2"
                            fontWeight="700"
                          >
                            {mapUnitName(us)}
                          </text>
                        </g>
                      )}
                    </g>
                  </g>
                );
              })}
            </g>
          )}

          {/* Consistent Red Five-Pointed Star (★) for 中共中央 throughout 1945–1951 (smoothly interpolated along waypoints) */}
          {(() => {
            const hqStar = cpcHqStarPose(worldState, labelScale);
            if (!hqStar) return null;
            const hq = worldState.activeHqs.find(h=>h.timeline.id==='hq_cpc');
            const s = hqStar.scale;
            const trail = layers.policy && hq ? seatTrail(hq.timeline,worldState.date,worldState.dayFraction ?? 0)
              .map(ll=>projectLonLat(ll)) : [];
            const starPts = '0,-7.5 2.0,-2.3 7.5,-2.3 3.0,1.2 4.6,6.6 0,3.3 -4.6,6.6 -3.0,1.2 -7.5,-2.3 -2.0,-2.3';
            return (
              <g
                className="layer-cpc-hq-star"
                transform={`translate(${hqStar.x.toFixed(1)}, ${hqStar.y.toFixed(1)}) scale(${hqStar.scale.toFixed(3)})`}
                style={{ cursor: 'pointer' }}
                onClick={()=>onSelectRegion(diplomatic?.kind==='seat' ? diplomatic.region : hqStar.regionId)}
              >
                <title>{`中共中央 · ${hqStar.label}（${hqStar.from}–${hqStar.to}）`}</title>
                {hqLabel && <g transform={`scale(${labelScale/s})`}>
                  <line x2={hqLabel[0]} y2={hqLabel[1]} stroke="#85372d"/>
                  <g transform={`translate(${hqLabel.join(' ')})`}>
                    <rect x="-24" y="-7" width="48" height="14" rx="2" fill="#56231f" stroke="#f9d387"/>
                    <text textAnchor="middle" y="3" fontSize="9" fontWeight="bold" fill="#ffedc9">{hqStar.regionId==='xibaipo' ? '西柏坡' : '中共中央'}</text>
                  </g>
                </g>}
                {trail.length>1 && <polyline data-seat-trail="cpc" pointerEvents="none"
                  points={trail.map((p,i)=>i===trail.length-1 ? '0,0' :
                    [(p.x-hqStar.x+1.5)/s,(p.y-hqStar.y)/s-9].join(',')).join(' ')}
                  fill="none" stroke="#962c27" strokeWidth="2.2" strokeDasharray="4 3"/>}
                <polygon
                  points={starPts}
                  fill="#d93829"
                  stroke="#f4c95d"
                  strokeWidth={1.1}
                  strokeLinejoin="round"
                />
              </g>
            );
          })()}

          {/* Subtle Xibaipo HQ Telegraph Lines during the Three Great Campaigns */}
          {layers.military && worldState.date >= '1948-05-26' && worldState.date <= '1949-03-25' && (() => {
            const xbp = worldState.regions['xibaipo'];
            if (!xbp) return null;
            const targets = worldState.activeEvents.filter((e) =>
              (e.id === 'evt_1948_liaoshen' || e.id === 'evt_1948_huaihai_stub' || e.id === 'evt_1948_pingjin') &&
              e.theaterCenterLonLat
            );
            if (targets.length === 0) return null;
            return (
              <g className="layer-hq-telegraph" style={{ pointerEvents: 'none' }}>
                {targets.map((t) => {
                  const pt = projectLonLat(t.theaterCenterLonLat!);
                  const mx = (xbp.x + pt.x) / 2;
                  const my = (xbp.y + pt.y) / 2 - 18;
                  return (
                    <path
                      key={`tel_${t.id}`}
                      d={`M ${xbp.x.toFixed(1)},${xbp.y.toFixed(1)} Q ${mx.toFixed(1)},${my.toFixed(1)} ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`}
                      fill="none"
                      stroke="rgba(244,201,93,0.36)"
                      strokeWidth={1.1 * labelScale}
                      strokeDasharray={`${3 * labelScale},${4 * labelScale}`}
                    />
                  );
                })}
              </g>
            );
          })()}

          {/* Reusable Blockade / Defense Lines with Breakthrough Flash */}
          {layers.military && worldState.activeBlockadeLines.length > 0 && (
            <g className="layer-blockade-lines" style={{ pointerEvents: 'none' }}>
              {worldState.activeBlockadeLines.map((bl) => {
                if (bl.points.length < 2) return null;
                const d = bl.points
                  .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                  .join(' ');
                const mid = bl.points[Math.floor(bl.points.length / 2)];
                const offset = blockadeOffsets.get(bl.id);
                return (
                  <g key={bl.id} opacity={bl.broken ? 0.52 : 0.9}>
                    {bl.flashIntensity > 0 && (
                      <path
                        d={d}
                        fill="none"
                        stroke={`rgba(244,201,93,${(bl.flashIntensity * 0.85).toFixed(2)})`}
                        strokeWidth={(5 + bl.flashIntensity * 4) * labelScale}
                        strokeLinecap="round"
                      />
                    )}
                    <path
                      d={d}
                      fill="none"
                      stroke={bl.broken ? 'rgba(200,104,72,0.55)' : 'rgba(91,142,196,0.85)'}
                      strokeWidth={2.0 * labelScale}
                      strokeDasharray={bl.broken ? `${3 * labelScale},${6 * labelScale}` : `${6 * labelScale},${4 * labelScale}`}
                      strokeLinecap="round"
                    />
                    {offset && <text
                      x={mid.x + offset[0]*labelScale}
                      y={mid.y + offset[1]*labelScale}
                      textAnchor="middle"
                      fontSize={8.2 * labelScale}
                      fontWeight={600}
                      fill={bl.broken ? '#f4c95d' : '#c9e0f5'}
                      stroke="rgba(22,26,32,0.88)"
                      strokeWidth={2.4 * labelScale}
                      paintOrder="stroke"
                    >
                      {bl.broken ? `${bl.label} · 已突破` : bl.label}
                    </text>}
                  </g>
                );
              })}
            </g>
          )}

          {/* Shanghai Beat 2 Protective Ring (1949-05-24..1949-05-27: 禁用重武器 · 完好接管) */}
          {layers.military && worldState.date >= '1949-05-24' && worldState.date <= '1949-05-27' && (() => {
            const sh = worldState.regions['shanghai'];
            if (!sh) return null;
            return (
              <g className="layer-shanghai-protect" transform={`translate(${sh.x}, ${sh.y}) scale(${labelScale})`} style={{ pointerEvents: 'none' }}>
                <circle cx={0} cy={0} r={19} fill="rgba(125,211,168,0.10)" stroke="#7dd3a8" strokeWidth={1.6} strokeDasharray="4,3" opacity={0.92} />
                <circle cx={0} cy={0} r={22.5} fill="none" stroke="#f4c95d" strokeWidth={0.9} opacity={0.62} />
                <text
                  x={0}
                  y={-25}
                  textAnchor="middle"
                  fontSize={7.8}
                  fontWeight={600}
                  fill="#9ef0c8"
                  stroke="rgba(18,22,28,0.9)"
                  strokeWidth={2.2}
                  paintOrder="stroke"
                >
                  禁用重武器 · 完好接管
                </text>
              </g>
            );
          })()}

          {/* Civic / Conference / Policy Markers (v15.1, moved outside battle conditional in v15.2) */}
          {showCivic && <g className="layer-civic-markers">
              {civicPins.map(({event:evt,label:shortTag,pt,dx,dy})=>{
                  const kind=civicKind(evt);
                  const stroke =
                    evt.factionId === 'kmt'
                      ? '#8cc2ff'
                      : evt.factionId === 'neutral' || evt.id === 'evt_1946_armistice' || evt.id === 'evt_1949_beiping_talks'
                      ? '#e6edf3'
                      : '#f4c95d';
                  const cx = pt.x + dx * labelScale;
                  const cy = pt.y + dy * labelScale;
                  return (
                    <g
                      key={evt.id}
                      data-civic={evt.id} tabIndex={0} role="button" aria-label={'查看'+shortTag}
                      onMouseDown={e=>e.stopPropagation()}
                      onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();onCivicEvent(evt.id)}}}
                      transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) scale(${labelScale})`}
                      style={{ cursor: 'pointer', opacity: 0.9 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCivicEvent(evt.id);
                      }}
                    >
                      <title>{`${evt.date}${evt.endDate && evt.endDate<=worldState.date && evt.endDate !== evt.date ? `—${evt.endDate}` : ''} · ${evt.title}`}</title>
                      <line x1={-dx} y1={-dy} stroke="#263443" strokeWidth={0.9} pointerEvents="none"/>
                      {kind ? <CivicMark kind={kind} animate={isPlaying && evt.date===worldState.date}/> :
                        <rect x="-4" y="-4" width="8" height="8" transform="rotate(45)" fill="#10161d" stroke={stroke}/>}
                      <text
                        x={9}
                        y={2.5}
                        fontSize={7.5}
                        fill={stroke}
                        stroke="rgba(10,14,18,0.85)"
                        strokeWidth={2.2}
                        paintOrder="stroke"
                        style={{ pointerEvents: 'none', userSelect: 'none' }}
                      >
                        {shortTag}
                      </text>
                    </g>
                  );
              })}
            </g>}
          {supportOffset && <g data-topic="logistics" role="button" tabIndex={0} aria-label="支前 · 双向运输"
            aria-expanded={supportOpen} cursor="pointer" onMouseDown={e=>e.stopPropagation()}
            onClick={e=>{e.stopPropagation();setSupportOpen(!supportOpen)}}
            onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();setSupportOpen(!supportOpen)}}}
            transform={`translate(${worldState.regions.xuzhou.x} ${worldState.regions.xuzhou.y}) scale(${labelScale}) translate(${supportOffset.join(' ')})`}>
            <rect x="-48" y="-9" width="96" height="18" rx="4" fill="#163c44" stroke="#a6f9ed"/>
            <text textAnchor="middle" y="3" fontSize="9" fill="#bcfff9">支前 · 双向运输</text>
          </g>}
          {snapshot && snapshotPoint && snapshotOffset && (
            <g transform={`translate(${snapshotPoint.x} ${snapshotPoint.y}) scale(${labelScale})`} data-topic={snapshot.topic ?? civicFrame?.kind ?? 'talks'}>
              <line x2={snapshotOffset[0]} y2={snapshotOffset[1]} stroke="#154950" strokeWidth={1.3} pointerEvents="none"/>
              <g transform={`translate(${snapshotOffset.join(' ')})`} cursor="pointer" role="button" tabIndex={0}
                aria-label={snapshot.title} aria-expanded={transportSnapshot ? supportOpen : openSnapshot === snapshot.date}
                onMouseDown={e=>e.stopPropagation()}
                onClick={e=>{e.stopPropagation(); toggleSnapshot()}}
                onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();toggleSnapshot()}}}>
                <title>{civicFrame?.style.name??'支前'} · {snapshot.title} · 点击查阅史料</title>
                <rect x="-52" y="-9" width="104" height="18" rx="3" fill="#153137" stroke="#82ebdb"/>
                {civicFrame && <g transform="translate(-43 0)"><CivicMark kind={civicFrame.kind}
                  animate={isPlaying && snapshot.date===worldState.date}/></g>}
                <text textAnchor="middle" x={civicFrame?6:0} y="3" fontSize="9" fill="#abfff1">
                  {civicFrame?snapshot.title.replace(' · ','·'):'支前 · '+snapshot.title.split(' · ').pop()}
                </text>
              </g>
            </g>
          )}

          {/* Stage-Synchronized Battle Ripples, Ambush/Siege Pulses & Outcome Badges (v9) */}
          {layers.military && mapBattles && mapBattles.length > 0 && (
            <g className="layer-stage-battles" style={{ pointerEvents: 'none' }}>
              {mapBattles.map((sb) => {
                const compactSiege = !sb.fromMarker && sb.actors && sb.kind==='siege' && !sb.eliminatedNote;
                if (compactSiege && detail !== '区域') return null;
                const isPeace = sb.kind === 'peaceful' || sb.kind === 'arrival';
                const isRetreat = sb.kind === 'retreat';
                const isSupply = sb.kind === 'supply';
                const isSiege = sb.kind === 'siege' || sb.kind === 'assault';
                const ringColor = sb.kind === 'blocking' ? '#ffd269' : (sb.kind === 'landing' || sb.kind==='sail') ? '#66e2ee' : isPeace
                  ? '#f4c95d'
                  : isRetreat
                    ? '#8ea8c3'
                    : isSupply
                      ? '#f2a65a'
                      : isSiege
                        ? '#ff7a59'
                        : '#e64c44';
                const coreFill = sb.kind === 'landing' ? '#187284' : isPeace
                  ? 'rgba(244,201,93,0.78)'
                  : isRetreat
                    ? 'rgba(110,138,168,0.68)'
                    : 'rgba(220,62,55,0.76)';
                const rank=parallel?accents.get(sb.id):undefined;
                const pillText = sb.eliminatedNote ? `${sb.label} · ${sb.eliminatedNote}` : sb.label;
                const pillW = Math.max(54, Math.round(pillText.length * 9.2 + 14));
                const pill = battleOffsets.get(sb.id);
                const glyph = sb.kind==='assault' ? assaultGlyph(sb.progress,zoom) : undefined;
                const assaultArc = sb.kind==='assault' && visibleRegions.some(r=>
                  r.arcSegments?.length && r.encircledLabel && Math.hypot(sb.x-r.x,sb.y-r.y)<1);
                return (
                  <g key={sb.id} data-priority={rank} className={parallel && !rank?"action-quiet":undefined} data-stage={sb.stageId} data-action-kind={sb.kind} transform={`translate(${sb.x.toFixed(1)}, ${sb.y.toFixed(1)}) scale(${labelScale})`}>
                    <title>{`${sb.label}${sb.eliminatedNote ? `（${sb.eliminatedNote}）` : ''} · ${mapPeriod(sb.date,sb.endDate,worldState.date)}`}</title>
                    {rank && !hideBar.has(sb.id) && !compactSiege && <circle className="action-accent" r={rank===1?16:13} fill="none" stroke={ringColor}
                      strokeWidth={rank===1?2.5:1.5} style={{animationDelay:(rank-1)*.55+'s'}}/>}
                    {compactSiege || hideBar.has(sb.id) ? null : sb.kind==='objective' ? (
                      <g fill="none" strokeLinecap="round">
                        <circle r={9} stroke="#ffedc4" strokeWidth="4"/>
                        <circle r={9} stroke="#674515" strokeWidth="2" strokeDasharray="5 4"/>
                      </g>
                    ) : sb.siteOnly ? (
                      <g stroke="#233644" fill="none">
                        <rect x="-7" y="-7" width="14" height="14" stroke="#fff3ca" strokeWidth="4"/>
                        <rect x="-7" y="-7" width="14" height="14" strokeWidth="2"/>
                      </g>
                    ) : sb.kind==='sail' ? (
                      <g fill="#163e52" stroke="#a6f2ff" strokeWidth="1.6">
                        <circle className="crossing-ripple" r="12" fill="none" />
                        <path d="M-10 -2H10L5 4H-6Z M-4 -2V-7H3V-2"/>
                        <path d="M-10 7Q-7 4 -4 7T2 7T8 7" fill="none"/>
                      </g>
                    ) : sb.kind==='landing' && sb.actors ? (
                      <g stroke="#07536b" fill="none" strokeWidth="2">
                        <circle r="10" stroke="#bcf6ff" strokeWidth="4"/>
                        <circle r="10" strokeDasharray="11 5"/>
                        <circle r="4" fill="#67e5f4"/>
                      </g>
                    ) : sb.kind === 'engage' ? (
                      <g className="contact-phase" fill="none" strokeLinecap="round">
                        <path d="M-8 -6L-4 0 -8 6 M8 -6L4 0 8 6" stroke="#fff3dc" strokeWidth="4"/>
                        <path d="M-8 -6L-4 0 -8 6 M8 -6L4 0 8 6" stroke="#ae3b2a" strokeWidth="2.4"/>
                      </g>
                    ) : sb.kind === 'blocking' ? (() => {
                      let barAngle = 0;
                      let dx = 0;
                      let dy = 0;
                      const tgt = sb.targets?.map((id) => unitById.get(id)).find((u) => u && Math.hypot(u.x - sb.x, u.y - sb.y) > 0.6);
                      if (tgt) {
                        dx = tgt.x - sb.x;
                        dy = tgt.y - sb.y;
                      } else {
                        const nearPocket = Object.values(worldState.regions)
                          .filter((r) => r.encircledLabel && Math.hypot(sb.x - r.x, sb.y - r.y) > 2 && Math.hypot(sb.x - r.x, sb.y - r.y) < 80)
                          .sort((a, b) => Math.hypot(sb.x - a.x, sb.y - a.y) - Math.hypot(sb.x - b.x, sb.y - b.y))[0];
                        if (nearPocket) {
                          dx = sb.x - nearPocket.x;
                          dy = sb.y - nearPocket.y;
                        }
                      }
                      if (Math.hypot(dx, dy) > 0.6) {
                        barAngle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
                      }
                      return (
                        <g transform={`rotate(${barAngle.toFixed(1)})`} strokeLinecap="round">
                          <path d="M-8 -3H8M-8 3H8" stroke="#352719" strokeWidth="4"/>
                          <path className="battle-emphasis" d="M-8 -3H8M-8 3H8" stroke={ringColor} strokeWidth="2"/>
                        </g>
                      );
                    })()
                    : isPeace && sb.actors ? (
                      <path d="M0 -11L11 0 0 11 -11 0Z" fill="none" stroke="#79561b" strokeWidth="1.7"/>
                    ) : assaultArc ? null : glyph ? (
                      <g data-phase="assault" fill="none" strokeDasharray={glyph.dash} transform="rotate(-90)">
                        <circle r={glyph.r} stroke="#ffedce" strokeWidth="4.6"/>
                        <circle r={glyph.r} stroke="#a32923" strokeWidth="2.8"/>
                      </g>
                    ) : <>
                    <circle
                      cx={0}
                      cy={0}
                      r={11 + sb.progress * 4}
                      fill="none"
                      stroke={ringColor}
                      strokeWidth={1.6}
                      strokeDasharray={isRetreat ? '3 2' : isPeace ? '2 2' : undefined}
                      opacity={0.55 + sb.progress * 0.35}
                      className="crossing-ripple"
                    />
                    <circle
                      cx={0}
                      cy={0}
                      r={6.5 + sb.progress * 2}
                      fill="none"
                      stroke={ringColor}
                      strokeWidth={1.1}
                      opacity={0.45 + sb.progress * 0.25}
                    />
                    <circle cx={0} cy={0} r={3.6} fill={coreFill} stroke="#fff" strokeWidth={0.9} />
                    </>}
                    {pill && sb.kind === 'blocking' && <line x2={pill[0]} y2={pill[1]} stroke="#6e4611" strokeWidth={1.1}/>}
                    {pill && (
                      <g transform={`translate(${pill[0]}, ${pill[1]})`}>
                        <rect
                          x={-pillW / 2}
                          y={-7}
                          width={pillW}
                          height={15}
                          rx={2}
                          fill="rgba(17,22,28,0.9)"
                          stroke={ringColor}
                          strokeWidth={0.9}
                        />
                        <text
                          x={0}
                          y={2.5}
                          textAnchor="middle"
                          fill="#f7f1e3"
                          fontSize="9"
                          fontWeight="700"
                        >
                          {pillText}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {compareBase && visibleRegions.filter(r=>compareBase[r.region.id]?.pointOwner!==r.pointOwner).map(r=>
            <g key={r.region.id} fill="none"><circle cx={r.x} cy={r.y} r={11*labelScale} stroke="#533514" strokeWidth={6*labelScale}/><circle cx={r.x} cy={r.y} r={11*labelScale} stroke="#ffdf55" strokeWidth={3.6*labelScale}/></g>)}
          {layers.military && pulse && turnPoint && <g key={pulse.eventId+pulse.date} pointerEvents="none"
            transform={`translate(${turnPoint.x} ${turnPoint.y}) scale(${labelScale})`} data-turn={pulse.date}>
            <circle className="turn-pulse" r="14" fill="none" stroke="#ffdf73" strokeWidth="3"/>
          </g>}
          {guideMarker && (
            <circle data-guide-marker={guideMarker.id} cx={guideMarker.x} cy={guideMarker.y}
              r={13*labelScale} stroke="#fff2b8" strokeWidth={2*labelScale} strokeDasharray={3*labelScale}
              fill="none" pointerEvents="none" />
          )}
          {/* Subtle Yangtze / Yellow / Ru River Crossing Ripples */}
          {layers.military && worldState.activeCrossings.length > 0 && (
            <g className="layer-river-crossings" style={{ pointerEvents: 'none' }}>
              {worldState.activeCrossings.map((cp) => {
                const [x,y]=crossingOffsets.get(cp.id)??[0,0];
                const label=crossingOffsets.get(cp.id+"-text");
                return (
                <g key={cp.id} transform={`translate(${cp.x}, ${cp.y}) scale(${labelScale})`}>
                  {(x!==0||y!==0) && <line x2={x} y2={y} stroke="#225570" strokeWidth="1.2"/>}
                  <circle cx={x} cy={y} r={9} fill="none" stroke="#8fd3ff" strokeWidth={1.3} opacity={0.78} className="crossing-ripple" />
                  <circle cx={x} cy={y} r={4.5} fill="rgba(200,62,55,0.68)" stroke="#fff" strokeWidth={0.9} />
                  {label && (
                    <text
                      x={label[0]}
                      y={label[1]+2}
                      textAnchor="middle"
                      fill="#d6efff"
                      fontSize="6.6"
                      fontWeight="700"
                      style={{ paintOrder: 'stroke', stroke: '#11161c', strokeWidth: 2 }}
                    >
                      {cp.label}
                    </text>
                  )}
                </g>
              );})}
            </g>
          )}

          {/* Compact Theater Camera Zoom-In Shortcuts (auto-hide when zoom >= 2.2 so battlefields stay unobstructed) */}
          {zoom < 2.2 && activeTheaterCampaigns.map((camp) => {
            if (!camp.theaterCenterLonLat) return null;
            const pt = projectLonLat(camp.theaterCenterLonLat, DEFAULT_CHINA_PROJECTION);
            const rawTitle = shortEvent(camp,worldState.date,true)
              .replace(/[（(][^）)]*[）)]/g, '')
              .replace(/\s*·\s*放大战区/g, '')
              .trim();
            const labelText = `★ ${rawTitle}`;
            const pillW = Math.max(58, Math.round(rawTitle.length * 9.2 + 24));
            const halfW = pillW / 2;
            const offset = shortcutOffsets.get(camp.id);
            if (!offset) return null;
            const [dx,dy] = offset;
            const badgeX = pt.x + dx * labelScale;
            const badgeY = pt.y + dy * labelScale;
            const lineEndX = dx < 0 ? badgeX + halfW * labelScale : badgeX - halfW * labelScale;
            return (
              <g
                key={`camp-badge-${camp.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onEnterCampaign(camp.id);
                }}
                style={{ cursor: 'pointer' }}
              >
                <line
                  x1={pt.x + (dx < 0 ? -5 : 5) * labelScale}
                  y1={pt.y}
                  x2={lineEndX}
                  y2={badgeY}
                  stroke="#e6b84c"
                  strokeWidth={1.1 / Math.sqrt(zoom)}
                  strokeDasharray="3 2"
                  opacity={0.85}
                />
                <g transform={`translate(${badgeX}, ${badgeY}) scale(${labelScale})`}>
                  <rect
                    x={-halfW}
                    y={-11}
                    width={pillW}
                    height={20}
                    rx={3}
                    fill="rgba(23,29,36,0.93)"
                    stroke="#e6b84c"
                    strokeWidth={1.4}
                  />
                  <text x={0} y={-1.2} textAnchor="middle" fill="#e6b84c" fontSize="7.6" fontWeight="700">
                    {labelText}
                  </text>
                  <text x={0} y={6.5} textAnchor="middle" fill="#cfd6df" fontSize="5.8" fontFamily="monospace">
                    {mapPeriod(camp.date,camp.endDate,worldState.date,true)}
                  </text>
                </g>
              </g>
            );
          })}

          {seatLabels.map(({id,name,city,label,accent,half,pos:[x,y]})=>(
            <g key={id} data-government={id} transform={`translate(${city.x} ${city.y}) scale(${labelScale})`}
              style={{cursor:'pointer'}} onMouseDown={e=>e.stopPropagation()} onClick={()=>onSelectRegion(city.region.id)}>
              <title>{name} · {city.region.historicalShortName}</title>
              <line x2={x} y2={y} stroke="#343a41" strokeWidth={1} pointerEvents="none"/>
              <rect x={x-half} y={y-9} width={2*half} height={18} fill="#142433" stroke={accent} rx={3}/>
              <text x={x} y={y+3.4} fontSize={10} fontWeight={700} fill={accent} textAnchor="middle">{label}</text>
            </g>
          ))}
          {railPoint && railNote && railOffset && (
            <g transform={`translate(${railPoint.x} ${railPoint.y}) scale(${labelScale})`} pointerEvents="none" data-rail-record={railNote.date}>
              <line x2={railOffset[0]} y2={railOffset[1]} stroke="#533d22" strokeWidth={1.2}/>
              <circle r="8" fill="none" stroke="#ffdf81" strokeWidth={2}/>
              <g transform={`translate(${railOffset[0]} ${railOffset[1]})`} textAnchor="middle">
                <rect x="-57" y="-13" width="114" height="26" rx="3" fill="#172630" stroke="#ffce70"/>
                <text y="-3" fill="#bbd9ed" fontSize="8">{railNote.date}{railNote.repair?.bridge === 'pending' && ' · 蚌埠桥未通'}</text>
                <text y="8" fill="#ffda84" fontWeight="bold" fontSize="9">{railNote.title}</text>
              </g>
            </g>
          )}
          {layers.military && overview && sectors.map(p => (
            <g key={p.region.id} data-pocket={p.region.id} cursor="pointer"
              transform={`translate(${p.x} ${p.y})`}
              onMouseDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();inspectSector(p)}}>
              <title>放大查看{sectorInfo(p.region.id)?.place}合围态势</title>
              <circle r={detail === '全国' ? 4 : 9/zoom} fill="transparent"/>
              {p.arcSegments?.length && (p.encirclementStage ?? 2) >= 2 ? p.arcSegments.filter(seg=>!hideArc.has(seg.id)).map(seg => (
                <path key={seg.id} data-arc={seg.id} d={describeArcPath(0,0,seg.task === 'siege' ? 3 : 4,seg.startAngle,seg.endAngle)}
                  stroke={seg.task === 'siege' ? '#a32f29' : '#91651a'} strokeWidth={1.6/zoom} fill="none"/>
              )) : <circle r={3} stroke="#8a432d" strokeDasharray="2 1" strokeWidth={1.5/zoom} fill="none"/>}
            </g>
          ))}
          {tactical && sectors.map(p => (
            <g key={p.region.id} data-pocket={p.region.id} cursor="pointer"
              transform={`translate(${p.x} ${p.y}) scale(${1/zoom})`}
              onMouseDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();inspectSector(p)}}>
              <title>放大查看{sectorInfo(p.region.id)?.place}合围态势</title>
              <circle r={21} fill="#24384b" pointerEvents="stroke" fillOpacity={0} stroke="#382a23" strokeWidth="6"/>
              <circle r={21} fill="none" stroke="#ffcd5a" strokeWidth="3" strokeDasharray="15 4"/>
            </g>
          ))}
          {layers.zones && visibleRegions.map(r=>{
            const row=controlRecord(r,worldState.date);
            if(row?.kind!=='transition')return null;
            return <circle key={row.region} data-transition={row.region} cx={r.x} cy={r.y} r={3.1*labelScale}
              fill="#ffde73" stroke="#412508" strokeWidth={labelScale} cursor="pointer"
              onMouseDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();onSelectRegion(row.region)}}>
              <title>{row.label} · 查看当地驻控</title>
            </circle>;
          })}
        </g>
      </svg>
      {supportPlan && supportVisible && <SupportFlow plan={supportPlan} playing={isPlaying} date={worldState.date}
        open={supportOpen} setOpen={setSupportOpen} visit={()=>{setSupportOpen(false);onLifeEntry(railwayEntry)}}/>}
      <div className="map-key" onWheel={e=>e.stopPropagation()}>
        <span><select className="zoom-choice" aria-label="地图缩放档位" value={atFull?"full":zoom} onChange={e=>chooseZoom(e.target.value)}>
          <option value="full">全图 · {Math.round(full.zoom*100)}%</option>

          {!atFull && !zoomPresets.includes(zoom) && <option value={zoom} disabled>{detail} · {guide?.follow ? "跟随" : "当前"} {Math.round(zoom*100)}%</option>}
          {zoomPresets.map(z=><option key={z} value={z}>{z===6?'战术细看':mapDetail(z)} · {Math.round(z*100)}%</option>)}
        </select> {area && <button className="support-key" onClick={()=>chooseZoom("area")}>定位{area.label}</button>} · {layers.voronoi ? '色块示意影响范围 · 灰底未推算' : '城点按驻控着色'}</span>
        {layers.zones && <span className="control-key">
          {factions.filter(f=>f.id!=='neutral' && visibleRegions.some(r=>!r.region.theaterOnly && r.pointOwner===f.id)).map(f=>
            <span key={f.id}><i style={{background:f.color}}/>{sideName(f.id)}</span>)}
          {layers.zones && viewport && visibleRegions.some(r=>controlRecord(r,worldState.date)?.kind==='transition' &&
            Math.abs(pan.x+(r.x-cxView)*zoom)<viewport.w && Math.abs(pan.y+(r.y-cyView)*zoom)<viewport.h) &&
            <span>金芯 · 地方起义部队驻守，点选查看</span>}
          {visibleRegions.some(r=>controlRecord(r,worldState.date)?.kind==='administration') && <span>青色 · 军管</span>}
          {visibleRegions.some(r=>r.pointOwner==='neutral' && !r.region.theaterOnly && !controlRecord(r,worldState.date)) && <span>空心 · 待核</span>}
        </span>}
        {snapshot && !snapshotOffset && civicFrame && <button className="support-key" data-template={civicFrame.kind}
          aria-expanded={openSnapshot===snapshot.date} onClick={toggleSnapshot}>查看 · {snapshot.title}</button>}
        {layers.governmentSeats && seats.map(s=><button className="support-key" key={s.id}
          onClick={()=>onSelectRegion(s.city.region.id)}>{s.name} · {s.city.region.historicalShortName}</button>)}
        {geography && <a className="support-key" href={geography.source} target="_blank" rel="noreferrer"
          title="打开相关地理或战史资料">{geography.note}{geography.banks?.length?' · 渡口示意':''} ↗</a>}
        <span className="sheet-caption">{historical ? sheet ? sheet.title+' · 部分省界示意 · '+sheet.reference : '本期底图待核' : '现代政区对照'}</span>
        {layers.zones && visibleRegions.some(r=>(r.region.id===hoveredRegionId || r.region.id===selectedRegionId) && r.activeGarrisons.some(g=>g.factionId!==r.pointOwner)) && <span>驻 · 城点驻控与驻军所属不同</span>}
        {layers.military && localBattle && <span className="map-action-date">{localBattle.label} · {mapPeriod(localBattle.date,localBattle.endDate,worldState.date)}</span>}
        {routes.length>0 && <button type="button" className="support-key" aria-expanded={supportOpen}
          onClick={()=>setSupportOpen(!supportOpen)}>{supportOffset || (snapshot?.topic==='logistics' && snapshotOffset) ? '' : '支前 · 双向运输　'}青箭头为前送大方向示意，非具体线路</button>}
        {routeStops.length>0 && <div className="route-inspector" aria-label="已到达的行动节点">
          {routeStops.slice(detail==='全国' ? -1 : detail==='区域' ? -2 : -3).map(m=><div key={m.unitId+m.date}>
            <button type="button" title="在战术视角定位，保留当前日期" onClick={()=>inspectRoutePoint(m)}>◆ {m.date.slice(5)} {m.label}</button>
            {detail==='战术' && <a href={m.url} target="_blank" rel="noreferrer" title={m.source}>出处 ↗</a>}
          </div>)}
        </div>}
        {layers.military && detail==='区域' && focusedCampaign && mapBattles.length>0 && <span>放大至 250% 查看当前行动</span>}
        {layers.military && detail==='战区' && !!localBattle?.actors?.length && <span>放大至 400% 查看参战部队</span>}
        {layers.military && visibleUnits.some(u=>u.actionTrail) && <span>虚线与箭头 · 已走方向，流动段 · 当前机动{visibleUnits.some(u=>u.actionTrail?.milestones.length && (zoom >= 1.45 || u.unit.id === selectedUnitId)) && "　◆ 有出处的行动节点"}</span>}
        {layers.military && detail === '全国' && !layers.allUnits && !layers.unitLabels && <span>放大至 145% 查看分队</span>}
        {layers.contact && <span>紫虚线 · 推算接触线，非实测战线{contact?.added && ' · 橙色为今日新增'}{contact?.removed && detail!=='全国' && ' · 灰点线为今日消失'}</span>}
        {layers.military && assaults.length>0 && <span>红色围弧 · 攻坚时段示意</span>}
        {layers.military && visibleRegions.some(r=>r.breakoutAngle!==undefined && r.encircledLabel) && <span>缺口外箭头 · 突围方向</span>}
        {layers.military && visibleUnits.some(u=>u.actionTrail?.kind==='pursuit') && <span>点划线 · 追击或追堵</span>}
        {layers.military && visibleUnits.some(u=>u.actionTrail?.kind==='withdraw') && <span>短虚线 · 撤出</span>}
        {layers.military && mapBattles.some(b=>b.kind==='peaceful' && b.actors?.length) && <span>◇ 协议、起义或接管 · 城点按实际记录变色</span>}
        {layers.military && mapBattles.some(b=>b.kind==='sail') && <span>船形 · 渡海行动，位置示意</span>}
        {layers.military && mapBattles.some(b=>b.kind==='landing' && b.actors) && <span>蓝色环 · 登陆区域示意</span>}
        {layers.military && localBattle && <>
          {localBattle.eventId === 'evt_1949_kinmen'
            ? <span>金门 · 第十兵团一部参战，图示不标精确航路</span>
            : detail === '战术' && localBattle.actors && <span>{localBattle.actors.length
              ? '行动关联 · ' + localBattle.actors.map(id=>unitById.get(id)?.currentName).filter(Boolean).slice(0,3).join('、')
              : '仅标行动地点，未定位参战分队'}</span>}
        </>}
        {layers.military && mapBattles.some(b=>b.kind==='objective') && <span>虚圈 · 行动目标，不表示已到达</span>}
        {layers.military && mapBattles.some(b=>b.siteOnly) && <span>□ 行动地点 · 无部队定位</span>}
        {layers.military && mapBattles.some(b=>b.kind==='engage') && <span>相向折线 · 交战</span>}
        {layers.military && siege && <span>红色实弧 · 围攻方向</span>}
        {layers.military && (blockingArc || blockingBar) && <span>阻援 · {[blockingArc && '金色弧段示方向', blockingBar && '金色双杠示位置'].filter(Boolean).join('，')}</span>}
        {layers.transport && <span>棕色铁路 · 两端阵营不同</span>}
        {layers.transport && railways.some(r=>r.segments.some(s=>s.disruption?.date===worldState.date)) && <span>红色路段 · 当日军事联系中断</span>}
        {layers.military && visibleRegions.some(r=>r.supplyFromPoint && r.encircledLabel && !(overview && sectors.includes(r))) && <span>虚线 × · 补给受阻示意</span>}
      </div>

      {guide && <CampaignGuide {...guide} />}
      {focusedCampaign && !guide && (
        <div className="campaign-focus-banner">
          <span>🎯 战区视角：{focusedCampaign.theaterLabel || focusedCampaign.title}</span>

        </div>
      )}

      {snapshot && openSnapshot === snapshot.date && !activeRailwayInfo && (
        <div className="map-floating-card">
          <button className="related-btn" style={{float:'right'}} onClick={()=>setOpenSnapshot('')}>关闭</button>
          <strong>{snapshot.date} · {snapshot.title}</strong>
          <div className="rail-history"><div>{snapshot.text}</div>
            {linkedEvent && <button className="related-btn" onClick={()=>{setOpenSnapshot('');onCivicEvent(linkedEvent)}}>查看当日关联事件</button>}
            <a href={snapshot.source} target="_blank" rel="noreferrer">查阅史料 ↗</a>
          </div>
        </div>
      )}
      {activeRailwayInfo && (
        <div className="map-floating-card railway-card">
          <div className="floating-card-head">
            <span>🛤 {activeRailwayInfo.line.name}</span>
            <span
              className="rail-status-pill"
              style={{
                background: activeRailwayInfo.mixedCount > 0 ? '#b45309' : '#2d7a56',
              }}
            >
              {activeRailwayInfo.mixedCount > 0 ? '跨阵营路段 ' + activeRailwayInfo.mixedCount : '未见跨阵营路段'}
            </span>
          </div>
          <div className="floating-card-sub">{activeRailwayInfo.endpoints}{!selectedRailwayId && ' · 点击分段查看'}</div>
          {activeRailwayInfo.line.segments.some(s=>corridor(s.id)) && <p>含方向示意段，不能据此判断两地间有直达铁路。</p>}
          {(() => {
            const record=railwayEvidence(activeRailwayInfo.line.id);
            if(!record) return activeRailwayInfo.progress.bridge ? null : <p>初次通车时间待核。</p>;
            const [title,url]=evidence(record.source);
            return <p>全线通车 · {record.opened}（各段通行状态另计） <a href={url} target="_blank" rel="noreferrer">{title} ↗</a> {record.note} {record.alternate && <a href={evidence(record.alternate)[1]} target="_blank" rel="noreferrer">对照出处 ↗</a>}</p>;
          })()}
          {selectedRailwayId && <RailSegments line={activeRailwayInfo.line} world={worldState}
            progress={activeRailwayInfo.progress} visit={onLifeEntry}/>}
          {activeRailwayInfo.record && <div className="rail-history">
            <strong>{activeRailwayInfo.record.date} · {activeRailwayInfo.record.title}</strong>
            <div>{activeRailwayInfo.record.text}</div>
            {selectedRailwayId && <a href={activeRailwayInfo.record.source} target="_blank" rel="noreferrer">查阅记录 ↗</a>}
          </div>}
          <div className="floating-card-sub">两端驻控不代表通行能力。修通记录不代表每日车次。</div>
          {selectedRailwayId && <button className="related-btn" onClick={()=>onSelectRailway(null)}>关闭铁路详情</button>}
        </div>
      )}

      {/* Segmented Encirclement Arc Hover Tooltip */}
      {hoveredArc && (
        <div className="map-floating-card arc-hover-card">
          <div className="floating-card-head">
            <span>{hoveredArc.label}</span>
            <span
              className="rail-status-pill"
              style={{
                background: hoveredArc.task === 'siege' ? '#9f2b25' : '#9c6e18',
              }}
            >
              {hoveredArc.task === 'siege' ? '围攻' : '阻援'}
            </span>
          </div>
          <div className="floating-card-sub">{hoveredArc.troopsDisplay}</div>
          <div className="floating-card-body">点击弧段可在右侧“编制”栏查看所属主力。</div>
        </div>
      )}

      {/* Universal Unit Hover Tooltip (compact counters reveal full details on hover) */}
      {hoveredUnit && (
        <div className="map-floating-card unit-hover-card">
          <div className="floating-card-head">
            <span>{hoveredUnit.unit.fullName}</span>
            <span style={{ fontFamily: 'monospace', color: '#ffcf70', flexShrink: 0 }}>
              约 {formatTroopsWan(hoveredUnit.troopsWan)}人
            </span>
          </div>
          {hoveredUnit.unit.commander && (
            <div className="floating-card-sub">指挥：{hoveredUnit.unit.commander}</div>
          )}
          {currentParent(hoveredUnit) && (
            <div className="floating-card-sub">
              隶属：{currentParent(hoveredUnit)?.currentFullName}
            </div>
          )}
          <div className="floating-card-body">
            {hoveredUnit.mission || hoveredUnit.unit.mission}
            {hoveredUnit.railMovement && !hoveredUnit.actionTrail && <div>沿{hoveredUnit.railMovement.name}方向机动 · 乘车情况待核</div>}
          </div>
        </div>
      )}

      <div className="map-layer-bar" role="toolbar" aria-label="图层显隐控制">
        <button type="button" className="layer-chip" aria-expanded={moreLayers} onClick={()=>setMoreLayers(!moreLayers)}>
          {moreLayers?'收起图层':'更多图层'}
        </button>
        {LAYER_BUTTONS.filter(btn=>moreLayers || ['voronoi','transport','military','policy'].includes(btn.key)).map((btn) => (
          <button
            key={btn.key}
            type="button"
            disabled={!!guide && ['military','zones','transport'].includes(btn.key)}
            title={guide && ['military','zones','transport'].includes(btn.key) ? '导览期间保持开启' : undefined}
            aria-pressed={layers[btn.key]}
            className={`layer-chip ${layers[btn.key] ? 'on' : 'off'}`}
            onClick={() => onToggleLayer(btn.key)}
          >
            {layers[btn.key] ? '☑' : '☐'} {btn.label}
          </button>
        ))}
      </div>

      <div className="map-zoom-controls">
        <button type="button" className="pixel-btn" onClick={() => adjustZoom(1.3)} title="放大 (最高 7.5x)">
          +
        </button>
        <button type="button" className="pixel-btn" onClick={() => adjustZoom(0.77)} title="缩小">
          −
        </button>
        <button type="button" className="pixel-btn" onClick={resetView} title="重置视角">
          ↺
        </button>
      </div>

      {showCivic && activePolicyEvents.length > 0 && (
        <div className="map-overlay-hud">
          {activePolicyEvents.map((pe) => (
            <div className="hud-banner" key={pe.id}>
              <div className="hud-banner-title">
                <button className="related-btn" onClick={()=>onCivicEvent(pe.id)}>查看政策 · {pe.title}</button>
                <span style={{ fontFamily: 'monospace', fontSize: 10 }}>{pe.date}</span>
              </div>
              <div className="hud-banner-body">
                对照地图上的 {pe.patches.policy?.affectedRegionIds.length} 座示意城市，查看政策影响范围。
              </div>
              {economy && pe.id===economy.eventId && <>
                <button type="button" className="related-btn" aria-expanded={showEconomy}
                  onClick={()=>{onPauseReading();setShowEconomy(!showEconomy)}}>上海民生 · {economy.date} {showEconomy?'收起':'查看'}</button>
                {showEconomy && <div className="rail-history">
                  <div>{economy.text}</div>
                  <a href={economy.source} target="_blank" rel="noreferrer">查阅史料 ↗</a>
                </div>}
              </>}
            </div>
          ))}
        </div>
      )}


    </div>
  );
};
