import {reloadMissingChunk} from './engine/yearStore';
import {Spotlight,useSpotlight,ceremonyDay} from './components/Spotlight';
import {EraMenu} from './components/EraMenu';
import {currentVisit,restoreLayers} from './engine/eraVisit';
import { Compare,type CompareMode } from './components/Compare';
import { Reading, stories } from './components/Story';
import { FirstVisit } from './components/FirstVisit';
import type { LifeEntry } from './engine/life';
import { getGuide, guideNext, stopIndex } from './engine/guide';
import { Explore } from './components/Explore';
import { initialDestination, progressKey, shareURL, type Destination } from './engine/navigation';
import { selectTurn, type TurningPoint, buildPlaybackIndex, stagePacing } from './engine/playback';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  chinaGeoJsonModern,
  dataset,
  eventYears, currentEra,
  TIMELINE_END,
  TIMELINE_START,
} from './data';
import { addDays, daysBetween } from './engine/timelineEngine';
import type { HistoricalEvent, EventCategory, InspectorTab, LayerVisibility, PlaceNameMode } from './types/schema';
import { Header } from './components/Header';
import { StrategyMap } from './components/StrategyMap';
import { TimelineBar } from './components/TimelineBar';
import { InspectorPanel } from './components/InspectorPanel';

const turningPoints=Object.entries(stories).flatMap(([eventId,s])=>s.turns.map(t=>({...t,eventId})));
const playback = buildPlaybackIndex(dataset.events, dataset.units);

// Draft frames update only the map. The inspector, URL and reading progress
// share a single committed date until the pointer is released.
const PreviewMap = React.forwardRef<(date:string|null)=>void,React.ComponentProps<typeof StrategyMap>>(
  function PreviewMap(props,ref){
    const [date,setDate]=useState<string|null>(null);
    const timer=useRef<number>();
    const latest=useRef<string|null>(null);
    useEffect(()=>()=>{latest.current=null;window.clearTimeout(timer.current)},[]);
    React.useImperativeHandle(ref,()=>value=>{
      latest.current=value;
      window.clearTimeout(timer.current);
      if(value===null) setDate(null);
      else if(eventYears.has(value)) React.startTransition(()=>setDate(value));
      else timer.current=window.setTimeout(async()=>{
        await eventYears.load(value);
        if(latest.current===value && eventYears.has(value))React.startTransition(()=>setDate(value));
      },120);
    },[]);
    const frame=useMemo(()=>date ? currentEra.state(date) : null,[date]);
    return <StrategyMap {...props} worldState={frame??props.worldState}/>;
  }
);

export const App: React.FC = () => {
  const preview=useRef<((date:string|null)=>void)|null>(null);
  const [initial] = useState(() => {
    let saved = null;
    try { saved = localStorage.getItem(progressKey); } catch { /* Storage may be disabled. */ }
    return initialDestination(window.location.search, saved);
  });
  const [reviewId,setReviewId]=useState('');
  const [destination, setDestination] = useState(initial);
  const syncAddress = useRef(['date','event','person','region','unit'].some(k=>new URLSearchParams(location.search).has(k)));
  const [currentDate, setCurrentDate] = useState(initial.date);
  const [dayFraction, setDayFraction] = useState(0);
  const dayFractionRef = useRef(0);
  const pacingLabelRef = useRef('正常节奏');
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(initial.kind === 'region' ? initial.id : 'chongqing');
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(initial.kind === 'unit' ? initial.id : null);
  const [selectedRailwayId, setSelectedRailwayId] = useState<string | null>(null);
  const [focusedCampaignId, setFocusedCampaignId] = useState<string | null>(
    initial.kind === 'event' && dataset.events.find(e=>e.id===initial.id)?.theaterCenterLonLat ? initial.id : null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>(initial.kind === 'unit' || initial.kind === 'region' ? initial.kind : 'event');
  const [guided, setGuided] = useState(!!initial.stop);
  const [guideCampaignId, setGuideCampaignId] = useState<string | null>(initial.stop ? initial.id : null);
  const activeGuide = getGuide(guideCampaignId);
  const stops = activeGuide.stops;
  const [follow, setFollow] = useState(true);
  const guideIndex = guided ? stopIndex(currentDate, stops) : 0;
  const holdUntil = useRef(0);
  const spot=useSpotlight(currentDate);
  const [holdCeremony,setHoldCeremony]=useState(true);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(2);
  const [smartPacing, setSmartPacing] = useState<boolean>(true);
  const [smartPacingLabel, setSmartPacingLabel] = useState<string>('正常节奏');
  const [pulse,setPulse]=useState<{point:TurningPoint;date:string}>();
  useEffect(()=>{if (pulse && pulse.date!==currentDate) setPulse(undefined)},[pulse,currentDate]);
  const [notice, setNotice] = useState<{ date: string; text: string } | null>(null);
  const dayAccumRef = useRef<number>(0);
  const smoothedSpeedRef = useRef<number>(1);
  const currentDateRef = useRef<string>(currentDate);
  currentDateRef.current = currentDate;

  const [highlightedUnitIds, setHighlightedUnitIds] = useState<string[] | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const [placeNameMode, setPlaceNameMode] = useState<PlaceNameMode>('historical');
  const [categoryFilter, setCategoryFilter] = useState<EventCategory | 'all'>('all');
  const [savedView]=useState(()=>currentVisit('1945'));
  const [layers, setLayers] = useState<LayerVisibility>(()=>restoreLayers({
    voronoi: true,
    contact: false,
    governmentSeats: false,
    terrain: true,
    zones: true,
    cityStats: false,
    transport: true,
    military: true,
    allUnits: false,
    unitLabels: false,
    policy: true,
    historicalProvinces: true,
  },savedView));

  const [blocked,block]=useState('');
  const yearData=eventYears.read(currentDate);
  useEffect(()=>{
    if(isPlaying && currentDate.slice(5)>='12-25' && currentEra.covers(addDays(currentDate,7)))eventYears.load(addDays(currentDate,7));
  },[isPlaying,currentDate]);
  const worldState = useMemo(
    () => currentEra.state(currentDate,dayFraction),
    [currentDate, dayFraction, yearData]
  );

  const resetDayFraction = () => {
    dayFractionRef.current = 0;
    dayAccumRef.current = 0;
    setDayFraction(0);
  };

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
    () => yearData.events.find((e) => e.id === focusedCampaignId) ?? null,
    [focusedCampaignId,yearData]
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
    // Never consume time spent in a background tab as campaign progress.
    const pauseHidden = () => {
      if (document.hidden) setIsPlaying(false);
    };
    document.addEventListener('visibilitychange', pauseHidden);
    let raf = 0;
    let last = performance.now();
    let paceDay = '';
    let paceTarget = 1;
    let paceText = '';
    const frame = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (!(guided && now < holdUntil.current)) {
        let stepSpeed = speed;
        if (smartPacing) {
          const d = currentDateRef.current;
          if (d !== paceDay) {
            paceDay = d;
            const nearby=playback.nearby(d);
            const pacing = stagePacing(nearby, d);
            let inBattle = pacing !== null;
            let nearEvent = false;
            for (const evt of nearby) {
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
            paceTarget = inBattle ? 0.45 : nearEvent ? 1.0 : 2.75;
            paceText = inBattle ? '智能慢放·' + (pacing ?? '战役') : nearEvent ? '正常节奏' : '智能快进';
          }
          smoothedSpeedRef.current = smoothedSpeedRef.current * 0.72 + paceTarget * 0.28;
          stepSpeed = smoothedSpeedRef.current;
          const label = paceText;
          if (pacingLabelRef.current !== label) {
            pacingLabelRef.current = label;
            setSmartPacingLabel(label);
          }
        } else {
          const label = `固定 ${speed}x`;
          if (pacingLabelRef.current !== label) {
            pacingLabelRef.current = label;
            setSmartPacingLabel(label);
          }
        }

        // Keep the previous 120ms cadence, but advance a continuous intra-day clock.
        dayAccumRef.current += stepSpeed * (dt / 0.12);
        let date = currentDateRef.current;
        let frac = dayFractionRef.current + dayAccumRef.current;
        dayAccumRef.current = 0;
        let crossed = false;
        while (frac >= 1 && date < TIMELINE_END) {
          const prev = date;
          const proposed = addDays(prev, 1);
          const capped = proposed > TIMELINE_END ? TIMELINE_END : proposed;
          const boundary = playback.next(prev, capped);
          const next = guided ? guideNext(prev, boundary, stops) : boundary;
          const failure=eventYears.failure(next);
          if(failure){
            frac=0;
            setIsPlaying(false);
            block(next);
            reloadMissingChunk(failure);
            break;
          }
          if(eventYears.load(next)){frac=0.999;break;}
          date = next;
          frac = next === capped ? frac - 1 : 0;
          if (guided && stops.some((stop) => stop.date === next)) frac = 0;
          crossed = true;
          if (!guided && next===ceremonyDay && holdCeremony) {
            setIsPlaying(false);
            if(spot.automatic)spot.show(next);
            frac=0;
            break;
          }
          if (guided && next === stops[stops.length - 1].date) {
            setIsPlaying(false);
            frac = 0;
            break;
          }
          if (next >= TIMELINE_END) {
            setIsPlaying(false);
            frac = 0;
            break;
          }
        }
        if (date !== currentDateRef.current) {
          const point=selectTurn(turningPoints,currentDateRef.current,date,focusedCampaignId ?? undefined);
          setPulse(point ? {point,date}:undefined);
          currentDateRef.current = date;
          setCurrentDate(date);
        }
        if (crossed || Math.abs(frac - dayFractionRef.current) >= 0.004) {
          dayFractionRef.current = frac;
          setDayFraction(frac);
        } else {
          dayFractionRef.current = frac;
        }
      }
      raf = window.requestAnimationFrame(frame);
    };
    raf = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', pauseHidden);
    };
  }, [holdCeremony,spot.automatic,isPlaying, speed, smartPacing, KEY_CAMPAIGN_IDS, guided, guideIndex, stops,focusedCampaignId]);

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

  const camera=useRef({zoom:1,pan:{x:0,y:0}});
  const [restoredCamera,restoreCamera]=useState<typeof camera.current|undefined>(savedView?.camera);
  function snapshot(kind:'link'|'compare') {
    return {kind,currentDate,dayFraction,destination,reviewId,layers,inspectorTab,inspectorOpen,
      focusedCampaignId,selectedUnitId,selectedRegionId,selectedRailwayId,categoryFilter,
      guideCampaignId,guided,follow,highlightedUnitIds,placeNameMode,
      camera:camera.current,url:location.href,sync:syncAddress.current};
  }
  const [historyStack,setStack]=useState<ReturnType<typeof snapshot>[]>([]);
  const [comparison,setComparison]=useState<HistoricalEvent>();
  const [compareMode,chooseMode]=useState<CompareMode>('changes');
  const pair=useMemo(()=>comparison && ({
    before:currentEra.state(comparison.date===TIMELINE_START ? TIMELINE_START : addDays(comparison.date,-1)),
    after:currentEra.state(comparison.endDate ?? comparison.date)
  }),[comparison]);
  function compare(event:HistoricalEvent) {
    if (currentDate<(event.endDate??event.date)) return;
    const frame=snapshot('compare');
    setStack(s=>[...s,frame]);
    setIsPlaying(false);
    setComparison(event);
    chooseMode('changes');
  }
  function previous() {
    const frame=historyStack[historyStack.length-1];
    if (!frame) return;
    setStack(stack=>stack.slice(0,-1));
    if (frame.kind==='compare') {setComparison(undefined);restoreCamera({...frame.camera});return}
    setIsPlaying(false);
    setCurrentDate(frame.currentDate);
    dayFractionRef.current=frame.dayFraction;
    dayAccumRef.current=0;
    setDayFraction(frame.dayFraction);
    setDestination(frame.destination);
    setReviewId(frame.reviewId);
    setLayers(frame.layers);
    setPlaceNameMode(frame.placeNameMode);

    setInspectorTab(frame.inspectorTab);
    setInspectorOpen(frame.inspectorOpen);
    setSelectedUnitId(frame.selectedUnitId);
    setSelectedRegionId(frame.selectedRegionId);
    setSelectedRailwayId(frame.selectedRailwayId);
    setCategoryFilter(frame.categoryFilter);
    setFocusedCampaignId(frame.focusedCampaignId);
    setGuideCampaignId(frame.guideCampaignId);
    setGuided(frame.guided);
    setFollow(frame.follow);
    setHighlightedUnitIds(frame.highlightedUnitIds);
    restoreCamera({...frame.camera});
    syncAddress.current=frame.sync;
    history.replaceState(history.state,'',frame.url);
  }
  function navigate(next: Destination, linked=false) {
    if (linked) {
      const frame=snapshot('link');
      setStack(stack=>[...stack,frame]);
    } else setStack([]);
    setGuideCampaignId(null);
    setReviewId('');
    setGuided(false);
    const event = next.kind === 'event' ? dataset.events.find(e=>e.id===next.id) : undefined;
    setIsPlaying(false);
    resetDayFraction();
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
    // Between stops the shared link points to the last reached station.
    if (guided) return {kind:'event',id:activeGuide.eventId,date:stops[guideIndex].date,stop:guideIndex+1};
    const date = currentDate;
    if (inspectorTab === 'region' && selectedRegionId) return { kind:'region', id:selectedRegionId, date };
    if (inspectorTab === 'unit' && selectedUnitId && worldState.units.some(u=>u.active && u.unit.id===selectedUnitId))
      return { kind:'unit', id:selectedUnitId, date };
    if (inspectorTab === 'event' && person) return { kind:'person', id:person.id, date };
    if (inspectorTab==='event' && destination.kind==='region' && destination.id===selectedRegionId)
      return {kind:'region',id:selectedRegionId,date};
    if (activeEvent) return { kind:'event', id:activeEvent.id, date };
    return { kind:'date', id:'', date };
  }
  const current = currentSelection();
  const address = shareURL(location.href, current);
  useEffect(() => {
    if (!comparison && syncAddress.current && (guided || !isPlaying) && address !== location.href) {
      history.replaceState(history.state, '', address);
    }
  }, [address, isPlaying, comparison, guided]);

  const handleSelectRegion = (regionId: string) => {
    setSelectedUnitId(null);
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
    setReviewId('');
    setGuideCampaignId(null);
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
    setGuideCampaignId(null);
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
    resetDayFraction();
    if (guided && (date < stops[0].date || date > stops[stops.length-1].date)) handleExitCampaign();
    setCurrentDate(date);
    if (focusRegionId) setSelectedRegionId(focusRegionId);
    if (focusUnitId) setSelectedUnitId(focusUnitId);
    if (tab) setInspectorTab(tab);
    setInspectorOpen(true);
  };

  function visitLifeEntry(item:LifeEntry) {
    navigate({kind:'region',id:item.region,date:item.date},true);
    setInspectorTab('event');
    setSelectedRailwayId(item.railway ?? null);
    setLayers(prev=>({...prev,transport:!!item.railway || prev.transport,policy:'kind' in item || !!item.topic || prev.policy}));
  }

  function startGuide(campaignId = activeGuide.eventId) {
    const nextGuide = getGuide(campaignId);
    navigate({kind:'event',id:nextGuide.eventId,date:nextGuide.stops[0].date});
    setHighlightedUnitIds(null);
    setGuideCampaignId(nextGuide.eventId);
    setGuided(true);
    setFollow(true);
    setIsPlaying(true);
  }
  function togglePlay() {
    spot.close();
    if (guided && guideIndex===stops.length-1) startGuide(activeGuide.eventId);
    else setIsPlaying(p=>!p);
  }

  return (
    <div className="app-shell" data-comparing={comparison ? compareMode : undefined}>
      {comparison && pair && <Compare event={comparison} mode={compareMode} before={pair.before} after={pair.after} choose={chooseMode} exit={previous}/>}
      {blocked && <div role="alert" className="year-retry">
        {blocked.slice(0,4)} 年资料加载失败，已停在 {currentDate}。
        <button onClick={async()=>{
          await eventYears.retry(blocked);
          if(eventYears.has(blocked)){block('');setIsPlaying(true)}
        }}>重试并继续</button>
        <button onClick={()=>block('')}>保持暂停</button>
      </div>}
      <Header
        eras={<EraMenu spotlight={spot} hold={{enabled:holdCeremony,change:setHoldCeremony}} era="1945" pause={()=>setIsPlaying(false)} visit={()=>({
          query:new URL(address).search,layers,camera:comparison?undefined:camera.current
        })}/>}
        tools={<Explore current={current} navigate={navigate} pause={()=>setIsPlaying(false)} />}
        currentDate={currentDate}
        placeNameMode={placeNameMode}
        onChangePlaceNameMode={handlePlaceNameModeChange}


        inspectorOpen={inspectorOpen}
        onToggleInspector={() => setInspectorOpen((v) => !v)}
        activeHqs={worldState.activeHqs}
        onSelectHqRegion={(regionId) => {
          handleSelectRegion(regionId);
          setInspectorOpen(true);
          setInspectorTab('region');
        }}
      />

      <div className="landscape-note">建议横屏查看地图，可收起右栏扩大视野。</div>
      {!guided && !isPlaying && !focusedCampaignId && <FirstVisit start={()=>startGuide('evt_1948_huaihai_stub')} />}
      <main className="app-main">
        {!comparison && !guided && !isPlaying && currentDate===ceremonyDay &&
          <Spotlight state={spot} day={currentDate} resume={togglePlay}/>}
        <PreviewMap ref={preview} compareBase={compareMode==='changes'?pair?.before.regions:undefined} pulse={!pair && pulse?.date===currentDate ? pulse.point : undefined} camera={camera} restoredCamera={restoredCamera}
          guide={!pair && guided ? {date:currentDate,index:guideIndex, playing:isPlaying, follow, title:activeGuide.title, stops, onFollow:setFollow, onPlay:togglePlay,
            onExit:handleExitCampaign, onStep:i=>{setIsPlaying(false); resetDayFraction(); setFollow(true); setCurrentDate(stops[i].date);}
          } : null}
          destination={destination}
          isPlaying={isPlaying}
          worldState={pair ? compareMode==='before' ? pair.before : pair.after : worldState}
          factions={dataset.factions}
          geoJsonModern={chinaGeoJsonModern}
          terrain={dataset.terrain}
          placeNameMode={placeNameMode}
          layers={pair ? {...layers,voronoi:true,zones:true,military:false,policy:false,transport:false,cityStats:false,contact:false} : guided ? {...layers, military:true, zones:true, transport:true} : layers}
          onToggleLayer={handleToggleLayer}
          selectedRegionId={selectedRegionId}
          selectedUnitId={inspectorTab === 'unit' ? selectedUnitId : null}
          selectedRailwayId={selectedRailwayId}
          onSelectRegion={handleSelectRegion}
          onSelectUnit={handleSelectUnit}
          onSelectRailway={setSelectedRailwayId}
          onOpenEventsForRegion={handleOpenEventsForRegion}
          onLifeEntry={visitLifeEntry}
          onCivicEvent={id=>navigate({kind:'event',id,date:currentDate},true)}
          onPauseReading={()=>setIsPlaying(false)}
          focusedCampaign={focusedCampaign}
          onEnterCampaign={handleEnterCampaign}
          onExitCampaign={handleExitCampaign}

          highlightedUnitIds={guided ? stops[guideIndex].units : highlightedUnitIds}
        />

        {inspectorOpen && (
          <Reading.Provider value={{compare,jump:(id,date)=>navigate({kind:'event',id,date},true),reviewId,review:id=>{setIsPlaying(false);setReviewId(id)}}}>
          <InspectorPanel
            onPrevious={historyStack.length ? previous : undefined}
            onLifeEntry={visitLifeEntry}
            onStartGuide={startGuide}
            guiding={guided}
            guideCampaignId={guideCampaignId}
            person={person}
            destination={destination}
            navigate={dest=>navigate(dest,dest.kind==='event'||dest.kind==='region')}
            activeTab={inspectorTab}
            onChangeTab={setInspectorTab}
            worldState={worldState}
            allEvents={yearData.events}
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
          </Reading.Provider>
        )}
      </main>

      <TimelineBar onPause={()=>{spot.close();setIsPlaying(false)}} onPreview={date=>preview.current?.(date)}
        startDate={TIMELINE_START}
        endDate={TIMELINE_END}
        currentDate={currentDate}
        onMilestone={event=>navigate({kind:'event',id:event.id,date:event.date},true)}
        onChangeDate={(date) => {
          if (focusedCampaign && (date<focusedCampaign.date || date>(focusedCampaign.endDate??focusedCampaign.date))) {
            navigate({kind:'date',id:'',date});
            return;
          }
          if (guided && (date < stops[0].date || date > stops[stops.length-1].date)) handleExitCampaign();
          setIsPlaying(false);
          resetDayFraction();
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
