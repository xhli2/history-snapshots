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

export const App: React.FC = () => {
  const [currentDate, setCurrentDate] = useState<string>('1945-09-05');
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>('chongqing');
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>('unit_liu_deng');
  const [selectedRailwayId, setSelectedRailwayId] = useState<string | null>(null);
  const [focusedCampaignId, setFocusedCampaignId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('event');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(2);
  const [smartPacing, setSmartPacing] = useState<boolean>(true);
  const [smartPacingLabel, setSmartPacingLabel] = useState<string>('正常节奏');
  const [stageToast, setStageToast] = useState<string | null>(null);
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

  const milestones = useMemo(() => dataset.events.filter((e) => e.milestone), []);
  const focusedCampaign = useMemo(
    () => dataset.events.find((e) => e.id === focusedCampaignId) ?? null,
    [focusedCampaignId]
  );

  const KEY_CAMPAIGN_IDS = useMemo(
    () => new Set(['evt_1948_liaoshen', 'evt_1948_huaihai_stub', 'evt_1948_pingjin', 'evt_1949_crossing', 'evt_1949_shanghai_campaign']),
    []
  );

  // Brief auto-fade toast when crossing a campaign childStage start/end date during playback
  useEffect(() => {
    if (!isPlaying) return;
    for (const evt of dataset.events) {
      for (const st of evt.childStages ?? []) {
        if (st.date === currentDate || st.endDate === currentDate) {
          const msg = st.battleMarker?.eliminatedNote
            ? `${st.battleMarker.label}：${st.battleMarker.eliminatedNote}`
            : st.title;
          setStageToast(msg);
          const tid = window.setTimeout(() => setStageToast((cur) => (cur === msg ? null : cur)), 2400);
          return () => window.clearTimeout(tid);
        }
      }
    }
  }, [currentDate, isPlaying]);

  useEffect(() => {
    if (!isPlaying) {
      dayAccumRef.current = 0;
      return;
    }
    const intervalMs = 120;
    const timer = window.setInterval(() => {
      let stepSpeed = speed;
      if (smartPacing) {
        const d = currentDateRef.current;
        let inBattle = false;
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
          if (!inBattle && evt.childStages) {
            for (const st of evt.childStages) {
              if (st.battleMarker && d >= st.date && d <= (st.endDate || e)) {
                inBattle = true;
                break;
              }
            }
          }
          if (inBattle) break;
        }
        const target = inBattle ? 0.45 : nearEvent ? 1.0 : 2.75;
        smoothedSpeedRef.current = smoothedSpeedRef.current * 0.72 + target * 0.28;
        stepSpeed = smoothedSpeedRef.current;
        setSmartPacingLabel(inBattle ? '智能慢放·交战' : nearEvent ? '正常节奏' : '智能快进');
      } else {
        setSmartPacingLabel(`固定 ${speed}x`);
      }

      dayAccumRef.current += stepSpeed;
      const wholeDays = Math.floor(dayAccumRef.current);
      if (wholeDays <= 0) return;
      dayAccumRef.current -= wholeDays;

      setCurrentDate((prev) => {
        const next = addDays(prev, wholeDays);
        if (daysBetween(next, TIMELINE_END) <= 0) {
          setIsPlaying(false);
          return TIMELINE_END;
        }
        return next;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, speed, smartPacing, KEY_CAMPAIGN_IDS]);

  const handlePlaceNameModeChange = (mode: PlaceNameMode) => {
    setPlaceNameMode(mode);
    setLayers((prev) => ({
      ...prev,
      historicalProvinces: mode === 'historical',
    }));
  };

  const handleToggleLayer = (key: keyof LayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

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
    const camp = dataset.events.find((e) => e.id === campaignId);
    if (!camp) return;
    setIsPlaying(false);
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
    setFocusedCampaignId(null);
  };

  const handleJumpToDate = (
    date: string,
    focusRegionId?: string,
    focusUnitId?: string,
    tab?: InspectorTab
  ) => {
    setIsPlaying(false);
    setCurrentDate(date);
    if (focusRegionId) setSelectedRegionId(focusRegionId);
    if (focusUnitId) setSelectedUnitId(focusUnitId);
    if (tab) setInspectorTab(tab);
    setInspectorOpen(true);
  };

  return (
    <div className="app-shell">
      <Header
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
          worldState={worldState}
          factions={dataset.factions}
          geoJsonModern={chinaGeoJsonModern}
          geoJson1947={chinaGeoJson1947}
          historicalProvinces={historicalProvinces}
          railways={dataset.railways}
          terrain={dataset.terrain}
          placeNameMode={placeNameMode}
          layers={layers}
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
          highlightedUnitIds={highlightedUnitIds}
        />

        {inspectorOpen && (
          <InspectorPanel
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
            onSelectUnit={handleSelectUnit}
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
          setIsPlaying(false);
          setCurrentDate(date);
        }}
        isPlaying={isPlaying}
        onTogglePlay={() => setIsPlaying((p) => !p)}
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
        stageToast={stageToast}
      />
    </div>
  );
};

export default App;
