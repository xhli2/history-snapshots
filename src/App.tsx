import { guideEvent, guideNext, stopIndex, stops } from './engine/guide';
import { Explore } from './components/Explore';
import { initialDestination, progressKey, shareURL, type Destination } from './engine/navigation';
import { buildPlaybackIndex, stagePacing } from './engine/playback';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  chinaGeoJson1947,
  chinaGeoJsonModern,
  dataset,
  historicalProvinces,
  TIMELINE_END,
  TIMELINE_START,
} from './data';
import { addDays, computeWorldState, daysBetween } from './engine/timelineEngine';
import type { EventCategory, InspectorTab, LayerVisibility, PlaceNameMode } from './types/schema';
import { Header } from './components/Header';
import { StrategyMap } from './components/StrategyMap';
import { TimelineBar } from './components/TimelineBar';
import { InspectorPanel } from './components/InspectorPanel';

const playback = buildPlaybackIndex(dataset.events, dataset.units);

export const App: React.FC = () => {
  const [initial] = useState(() => {
    let saved = null;
    try { saved = localStorage.getItem(progressKey); } catch { /* Storage may be disabled. */ }
    return initialDestination(window.location.search, saved);
  });
  const [destination, setDestination] = useState(initial);
  const syncAddress = useRef(['date','event','person','region','unit'].some(k=>new URLSearchParams(location.search).has(k)));
  const [currentDate, setCurrentDate] = useState(initial.date);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(initial.kind === 'region' ? initial.id : 'chongqing');
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(initial.kind === 'unit' ? initial.id : 'unit_liu_deng');
  const [selectedRailwayId, setSelectedRailwayId] = useState<string | null>(null);
  const [focusedCampaignId, setFocusedCampaignId] = useState<string | null>(
    initial.kind === 'event' && dataset.events.find(e=>e.id===initial.id)?.theaterCenterLonLat ? initial.id : null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>(initial.kind === 'unit' || initial.kind === 'region' ? initial.kind : 'event');
  const [guided, setGuided] = useState(false);
  const [follow, setFollow] = useState(true);
  const guideIndex = guided ? stopIndex(currentDate) : 0;
  const holdUntil = useRef(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(2);
  const [smartPacing, setSmartPacing] = useState<boolean>(true);
  const [smartPacingLabel, setSmartPacingLabel] = useState<string>('正常节奏');
  const [notice, setNotice] = useState<{ date: string; text: string } | null>(null);
  const dayAccumRef = useRef<number>(0);
  const smoothedSpeedRef = useRef<number>(1);
  const currentDateRef = useRef<string>(currentDate);
  currentDateRef.current = currentDate;
  const [showPatchPreview, setShowPatchPreview] = useState<boolean>(false);
  const [highlightedUnitIds, setHighlightedUnitIds] = useState<string[] | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const [placeNameMode, setPlaceNameMode] = useState<PlaceNameMode>('historical');
  const [categoryFilter, setCategoryFilter] = useState<EventCategory | 'all'>('all');
  const [layers, setLayers] = useState<LayerVisibility>({
    voronoi: true,
    contact: false,
    terrain: true,
    zones: true,
    cityStats: false,
    transport: true,
    military: true,
    allUnits: false,
    unitLabels: false,
    policy: true,
    characters: true,
    historicalProvinces: true,
  });

  const worldState = useMemo(
    () => computeWorldState(currentDate, dataset, TIMELINE_START),
    [currentDate]
  );

  useEffect(() => {
    const save = () => {
      try { localStorage.setItem(progressKey, currentDateRef.current); } catch { /* Local storage is optional. */ }
    };
    if (!isPlaying) save();
    window.addEventListener('pagehide', save);
    return () => window.removeEventListener('pagehide', save);
  }, [currentDate, isPlaying]);

  const milestones = useMemo(() => dataset.events.filter((e) => e.milestone), []);
  const focusedCampaign = useMemo(
    () => dataset.events.find((e) => e.id === focusedCampaignId) ?? null,
    [focusedCampaignId]
  );

  const KEY_CAMPAIGN_IDS = useMemo(
    () => new Set(['evt_1948_liaoshen', 'evt_1948_huaihai_stub', 'evt_1948_pingjin', 'evt_1949_crossing', 'evt_1949_shanghai_campaign']),
    []
  );

  useEffect(() => {
    if (!isPlaying) {
      setNotice(null);
      return;
    }
    const text = playback.message(currentDate);
    if (text) setNotice({ date: currentDate, text });
  }, [currentDate, isPlaying]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!isPlaying) {
      dayAccumRef.current = 0;
      return;
    }
    if (guided && stops[guideIndex].date === currentDateRef.current) {
      holdUntil.current = performance.now() + 6500;
    } else holdUntil.current = 0;
    const intervalMs = 120;
    const timer = window.setInterval(() => {
      if (guided && performance.now() < holdUntil.current) return;
      let stepSpeed = speed;
      if (smartPacing) {
        const d = currentDateRef.current;
        const pacing = stagePacing(dataset.events, d);
        let inBattle = pacing !== null;
        let nearEvent = false;
        for (const evt of dataset.events) {
          const s = evt.date;
          const e = evt.endDate || evt.date;
          if (d >= s && d <= e) {
            nearEvent = true;
            if (KEY_CAMPAIGN_IDS.has(evt.id)) inBattle = true;
          } else {
            const distS = Math.abs(daysBetween(d, s));
            const distE = Math.abs(daysBetween(d, e));
            if (Math.min(distS, distE) <= 4) nearEvent = true;
          }
          if (inBattle) break;
        }
        const target = inBattle ? 0.45 : nearEvent ? 1.0 : 2.75;
        smoothedSpeedRef.current = smoothedSpeedRef.current * 0.72 + target * 0.28;
        stepSpeed = smoothedSpeedRef.current;
        setSmartPacingLabel(inBattle ? '智能慢放·' + (pacing ?? '战役') : nearEvent ? '正常节奏' : '智能快进');
      } else {
        setSmartPacingLabel(`固定 ${speed}x`);
      }

      dayAccumRef.current += stepSpeed;
      const wholeDays = Math.floor(dayAccumRef.current);
      if (wholeDays <= 0) return;
      dayAccumRef.current -= wholeDays;

      const prev = currentDateRef.current;
      const proposed = addDays(prev, wholeDays);
      const boundary = playback.next(prev, proposed > TIMELINE_END ? TIMELINE_END : proposed);
      const next = guided ? guideNext(prev,boundary) : boundary;
      if (guided && next === stops[stops.length-1].date) setIsPlaying(false);
      currentDateRef.current = next;
      setCurrentDate(next);
      if (next >= TIMELINE_END) setIsPlaying(false);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, speed, smartPacing, KEY_CAMPAIGN_IDS, guided, guideIndex]);

  const handlePlaceNameModeChange = (mode: PlaceNameMode) => {
    setPlaceNameMode(mode);
    setLayers((prev) => ({
      ...prev,
      historicalProvinces: mode === 'historical',
    }));
  };

  const handleToggleLayer = (key: keyof LayerVisibility) => {
    if (guided && ['military','zones','transport'].includes(key)) return;
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  function navigate(next: Destination) {
    setGuided(false);
    const event = next.kind === 'event' ? dataset.events.find(e=>e.id===next.id) : undefined;
    setIsPlaying(false);
    syncAddress.current = true;
    setDestination(next);
    setCurrentDate(next.date);
    setFocusedCampaignId(event?.theaterCenterLonLat ? event.id : null);
    setSelectedRegionId(next.kind === 'region' ? next.id : event?.regionIds?.[0] ?? null);
    setSelectedUnitId(next.kind === 'unit' ? next.id : null);
    setSelectedRailwayId(null);
    setHighlightedUnitIds(null);
    setCategoryFilter('all');
    setInspectorTab(next.kind === 'region' || next.kind === 'unit' ? next.kind : 'event');
    setInspectorOpen(true);
    if (next.kind === 'unit' || next.kind === 'region') {
      setLayers(prev=>({...prev, [next.kind==='unit' ? 'military' : 'zones']:true}));
    }
  }

  const activeEvent = worldState.activeEvents.find(e => e.id === (focusedCampaignId ??
    (destination.kind === 'event' ? destination.id : null)));
  const person = destination.kind === 'person' ? dataset.characters.find(c=>c.id===destination.id) : undefined;
  function currentSelection(): Destination {
    const date = currentDate;
    if (inspectorTab === 'region' && selectedRegionId) return { kind:'region', id:selectedRegionId, date };
    if (inspectorTab === 'unit' && selectedUnitId && worldState.units.some(u=>u.active && u.unit.id===selectedUnitId))
      return { kind:'unit', id:selectedUnitId, date };
    if (inspectorTab === 'event' && person) return { kind:'person', id:person.id, date };
    if (activeEvent) return { kind:'event', id:activeEvent.id, date };
    return { kind:'date', id:'', date };
  }
  const current = currentSelection();
  const address = shareURL(location.href, current);
  useEffect(() => {
    if (syncAddress.current && !isPlaying && address !== location.href) {
      history.replaceState(history.state, '', address);
    }
  }, [address, isPlaying]);

  const handleSelectRegion = (regionId: string) => {
    setSelectedRegionId(regionId);
    setSelectedRailwayId(null);
    setInspectorTab('region');
    setInspectorOpen(true);
  };

  const handleSelectUnit = (unitId: string) => {
    setSelectedUnitId(unitId);
    setSelectedRailwayId(null);
    const u = worldState.units.find((x) => x.unit.id === unitId);
    if (u && u.currentRegionId) setSelectedRegionId(u.currentRegionId);
    setInspectorTab('unit');
    setInspectorOpen(true);
  };

  const handleOpenEventsForRegion = (regionId: string) => {
    setSelectedRegionId(regionId);
    setInspectorTab('event');
    setInspectorOpen(true);
  };

  const handleEnterCampaign = (campaignId: string) => {
    setGuided(false);
    const camp = dataset.events.find((e) => e.id === campaignId);
    if (!camp) return;
    setIsPlaying(false);
    setDestination({ kind:'event',id:campaignId,date:camp.date });
    setFocusedCampaignId(campaignId);
    setSelectedRailwayId(null);
    // Jump inside campaign window if currently outside
    const end = camp.endDate || camp.date;
    if (currentDate < camp.date || currentDate > end) {
      setCurrentDate(camp.childStages?.[1]?.date || camp.date);
    }
    if (camp.regionIds?.[0]) {
      setSelectedRegionId(camp.regionIds[0]);
    }
    setInspectorTab('event');
    setInspectorOpen(true);
  };

  const handleExitCampaign = () => {
    if (guided) setIsPlaying(false);
    setGuided(false);
    setFocusedCampaignId(null);
    setHighlightedUnitIds(null);
  };

  const handleJumpToDate = (
    date: string,
    focusRegionId?: string,
    focusUnitId?: string,
    tab?: InspectorTab
  ) => {
    setIsPlaying(false);
    if (guided && (date < stops[0].date || date > stops[stops.length-1].date)) handleExitCampaign();
    setCurrentDate(date);
    if (focusRegionId) setSelectedRegionId(focusRegionId);
    if (focusUnitId) setSelectedUnitId(focusUnitId);
    if (tab) setInspectorTab(tab);
    setInspectorOpen(true);
  };

  function startGuide() {
    navigate({kind:'event',id:guideEvent,date:stops[0].date});
    setHighlightedUnitIds(null);
    setGuided(true);
    setFollow(true);
    setIsPlaying(true);
  }
  function togglePlay() {
    if (guided && guideIndex===stops.length-1) startGuide();
    else setIsPlaying(p=>!p);
  }

  return (
    <div className="app-shell">
      <Header
        tools={<Explore current={current} navigate={navigate} pause={()=>setIsPlaying(false)} />}
        currentDate={currentDate}
        placeNameMode={placeNameMode}
        onChangePlaceNameMode={handlePlaceNameModeChange}
        showPatchPreview={showPatchPreview}
        onTogglePatchPreview={() => setShowPatchPreview((v) => !v)}
        inspectorOpen={inspectorOpen}
        onToggleInspector={() => setInspectorOpen((v) => !v)}
        activeHqs={worldState.activeHqs}
        onSelectHqRegion={(regionId) => {
          handleSelectRegion(regionId);
          setInspectorOpen(true);
          setInspectorTab('region');
        }}
      />

      <main className="app-main">
        <StrategyMap
          guide={guided ? {index:guideIndex, playing:isPlaying, follow, onFollow:setFollow, onPlay:togglePlay,
            onExit:handleExitCampaign, onStep:i=>{setIsPlaying(false); setFollow(true); setCurrentDate(stops[i].date);}
          } : null}
          destination={destination}
          isPlaying={isPlaying}
          worldState={worldState}
          factions={dataset.factions}
          geoJsonModern={chinaGeoJsonModern}
          geoJson1947={chinaGeoJson1947}
          historicalProvinces={historicalProvinces}
          railways={dataset.railways}
          terrain={dataset.terrain}
          placeNameMode={placeNameMode}
          layers={guided ? {...layers, military:true, zones:true, transport:true} : layers}
          onToggleLayer={handleToggleLayer}
          selectedRegionId={selectedRegionId}
          selectedUnitId={inspectorTab === 'unit' ? selectedUnitId : null}
          selectedRailwayId={selectedRailwayId}
          onSelectRegion={handleSelectRegion}
          onSelectUnit={handleSelectUnit}
          onSelectRailway={setSelectedRailwayId}
          onOpenEventsForRegion={handleOpenEventsForRegion}
          focusedCampaign={focusedCampaign}
          onEnterCampaign={handleEnterCampaign}
          onExitCampaign={handleExitCampaign}
          showPatchPreview={showPatchPreview}
          highlightedUnitIds={guided ? stops[guideIndex].units : highlightedUnitIds}
        />

        {inspectorOpen && (
          <InspectorPanel
            onStartGuide={startGuide}
            guiding={guided}
            person={person}
            destination={destination}
            navigate={navigate}
            activeTab={inspectorTab}
            onChangeTab={setInspectorTab}
            worldState={worldState}
            allEvents={dataset.events}
            factions={dataset.factions}
            garrisons={dataset.garrisons}
            hqTimelines={dataset.hqTimelines}
            ordersOfBattle={dataset.ordersOfBattle}
            campaignSnapshots={dataset.campaignSnapshots}
            formations={dataset.formations}
            highlightedUnitIds={highlightedUnitIds}
            onHighlightStageUnits={setHighlightedUnitIds}
            selectedRegionId={selectedRegionId}
            selectedUnitId={selectedUnitId}
            demoMilestones={milestones}
            categoryFilter={categoryFilter}
            onChangeCategoryFilter={setCategoryFilter}
            onJumpToDate={handleJumpToDate}
            onSelectRegion={handleSelectRegion}
            focusedCampaignId={focusedCampaignId}
            onEnterCampaign={handleEnterCampaign}
            onExitCampaign={handleExitCampaign}
          />
        )}
      </main>

      <TimelineBar
        startDate={TIMELINE_START}
        endDate={TIMELINE_END}
        currentDate={currentDate}
        onChangeDate={(date) => {
          if (guided && (date < stops[0].date || date > stops[stops.length-1].date)) handleExitCampaign();
          setIsPlaying(false);
          setCurrentDate(date);
        }}
        isPlaying={isPlaying}
        onTogglePlay={togglePlay}
        speed={speed}
        onChangeSpeed={setSpeed}
        milestones={milestones}
        categoryFilter={categoryFilter}
        focusedCampaign={focusedCampaign}
        onExitCampaign={handleExitCampaign}
        forceBalance={dataset.forceBalance}
        smartPacing={smartPacing}
        onToggleSmartPacing={() => setSmartPacing((v) => !v)}
        smartPacingLabel={smartPacingLabel}
        stageToast={notice ? notice.date + ' · ' + notice.text : null}
      />
    </div>
  );
};

export default App;
