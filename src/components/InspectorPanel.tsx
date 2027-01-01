import {groupEvents,shortEvent} from '../engine/concurrent';
import {PoliticalContext} from './PoliticalContext';
import {PlaceHistory} from './PlaceHistory';
import { CampaignStrength } from './CampaignStrength';
import {sheetAt} from '../engine/atlas';
import { version } from '../../package.json';
import { stories, StoryCard } from './Story';
import { commandAt, activeParent, formationName, formationPaths } from '../engine/command';
import { eventReading } from '../engine/reading';
import { SupportRecord } from './SupportFlow';
import { railwayEntry, supportEvent } from '../engine/support';
import { SectorDiagram, sectorInfo } from './SectorDiagram';
import { Topics } from './Topics';
import { politicalSteps, politicalStep, lifeEntries, lastRecord, type LifeEntry } from '../engine/life';
import { GUIDES, getGuide } from '../engine/guide';
import { displayDate } from '../engine/unitHistory';
import { UnitHistory, PersonUnits } from './UnitHistory';
import type { Destination } from '../engine/navigation';
import React, { useMemo, useState } from 'react';
import type {
  CharacterDef,
  CommandSymbol,
  ConfidenceLevel,
  EventCategory,
  EventType,
  Faction,
  GarrisonRecord,
  HqTimeline,
  OrderOfBattleEntry,
  CampaignSnapshot,
  FormationRecord,
  HistoricalEvent,
  InspectorTab,
  SourceCitation,
  SourceType,
  WorldState,
} from '../types/schema';
import { formatTroopsWan } from '../engine/timelineEngine';
import { buildCityChronicle } from '../engine/cityChronicle';

interface InspectorPanelProps {
  onPrevious?: ()=>void;
  onLifeEntry: (item: LifeEntry) => void;
  onStartGuide: (campaignId: string) => void;
  guideCampaignId?: string | null;
  guiding: boolean;
  destination: Destination;
  person?: CharacterDef;
  navigate: (next: Destination) => void;
  activeTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  worldState: WorldState;
  allEvents: HistoricalEvent[];
  factions: Faction[];
  garrisons?: GarrisonRecord[];
  hqTimelines?: HqTimeline[];
  ordersOfBattle?: OrderOfBattleEntry[];
  campaignSnapshots?: CampaignSnapshot[];
  formations?: FormationRecord[];
  highlightedUnitIds?: string[] | null;
  onHighlightStageUnits?: (unitIds: string[] | null) => void;
  selectedRegionId: string | null;
  selectedUnitId: string | null;
  demoMilestones: HistoricalEvent[];
  categoryFilter: EventCategory | 'all';
  onChangeCategoryFilter: (cat: EventCategory | 'all') => void;
  onJumpToDate: (
    date: string,
    focusRegionId?: string,
    focusUnitId?: string,
    tab?: InspectorTab
  ) => void;
  onSelectRegion: (regionId: string) => void;
  focusedCampaignId: string | null;
  onEnterCampaign: (campaignId: string) => void;
  onExitCampaign: () => void;
}

const EVENT_TYPE_LABELS: Record<EventType, string> = {
  character_move: '人物移动',
  military_move: '军事机动',
  policy: '法令政策',
  region_update: '态势演变',
  encirclement: '合围接触',
  conference: '会议谈判',
  theater_campaign: '战区总览',
};

const CATEGORY_FILTERS: { id: EventCategory | 'all'; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'campaign', label: '战役' },
  { id: 'conference', label: '会议' },
  { id: 'policy', label: '政策' },
  { id: 'character', label: '人物' },
];

const CONFIDENCE_META: Record<ConfidenceLevel, { label: string; className: string }> = {
  confirmed: { label: '确凿', className: 'conf-confirmed' },
  estimated: { label: '估算', className: 'conf-estimated' },
  disputed: { label: '存在争议', className: 'conf-disputed' },
};

const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  archive: '档案',
  chronicle: '年谱',
  monograph: '专著',
  memoir: '回忆录',
  reference: '参考',
};

const COMMAND_SYMBOL_GLYPH: Record<CommandSymbol, string> = {
  square: '■',
  diamond: '◆',
  triangle: '▲',
  circle: '●',
};

const SourcesBlock: React.FC<{
  confidence?: ConfidenceLevel;
  confidenceNote?: string;
  sources?: SourceCitation[];
}> = ({ confidence, confidenceNote, sources }) => {
  if (!confidence && (!sources || sources.length === 0)) return null;
  const conf = confidence ? CONFIDENCE_META[confidence] : null;

  return (
    <details className="sources-details">
      <summary className="sources-summary">
        <span>史料与置信度</span>
        {conf && <span className={`conf-badge ${conf.className}`}>{conf.label}</span>}
      </summary>
      <div className="sources-body">
        {confidenceNote && <div className="conf-note">{confidenceNote}</div>}
        {sources && sources.length > 0 && (
          <ul className="source-list">
            {sources.map((s, idx) => (
              <li key={idx} className="source-item">
                {s.type && <span className="source-type-tag">{SOURCE_TYPE_LABELS[s.type]}</span>}
                {s.url ? (<a href={s.url} target="_blank" rel="noreferrer" style={{ color: '#8fd3ff', textDecoration: 'underline' }}><strong>《{s.title}》</strong></a>) : (<strong>《{s.title}》</strong>)}
                {s.date && <span> · {s.date}</span>}
                {s.author && <span className="source-author"> · {s.author}</span>}
                {s.note && <div className="source-note">{s.note}</div>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
};

const EconomyBar: React.FC<{ label: string; value: number; max?: number; color: string; signed?: boolean }> = ({
  label,
  value,
  max = 40,
  color,
  signed = false,
}) => {
  const pct = Math.min(100, (Math.abs(value) / max) * 100);
  const text = signed ? (value > 0 ? `+${value}` : `${value}`) : `${value}`;
  return (
    <div className="econ-bar-row">
      <span className="econ-bar-label">{label}</span>
      <div className="econ-bar-track">
        <div
          className="econ-bar-fill"
          style={{ width: `${pct}%`, background: value < 0 ? '#e06c65' : color }}
        />
      </div>
      <span className="econ-bar-val" style={{ color: value < 0 ? '#f08a7e' : '#e4e9ef' }}>
        {text}
      </span>
    </div>
  );
};

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  destination, person, navigate, onPrevious, onLifeEntry, onStartGuide, guiding, guideCampaignId,
  activeTab,
  onChangeTab,
  worldState,
  allEvents,
  factions,
  garrisons = [],
  hqTimelines = [],
  ordersOfBattle = [],
  campaignSnapshots = [],
  formations = [],
  highlightedUnitIds = null,
  onHighlightStageUnits,
  selectedRegionId,
  selectedUnitId,
  demoMilestones,
  categoryFilter,
  onChangeCategoryFilter,
  onJumpToDate,
  onSelectRegion,
  focusedCampaignId,
  onEnterCampaign,

}) => {
  const factionMap = new Map(factions.map((f) => [f.id, f]));
  const eventMap = useMemo(()=>new Map(allEvents.map((e) => [e.id, e])),[allEvents]);

  const {history,sheets:historicalSheets}=worldState.references;
  const {hasInfluence,sideName,controlRecord,governmentSeats}=worldState.references.control;
  const {armyLabel,provinceRecord,evidence,governmentsAt}=history;
  const selectedRegion = selectedRegionId ? worldState.regions[selectedRegionId] : null;
  const [chronicleOpen, setChronicleOpen] = useState<boolean>(true);
  const [demoJumpOpen, setDemoJumpOpen] = useState<boolean>(false);
  const [activeEventsOpen, setActiveEventsOpen] = useState<boolean>(true);
  React.useEffect(() => {
    if (destination.kind === 'event' || (destination.kind === 'date' && location.search.includes('date='))) setActiveEventsOpen(true);
    const frame = requestAnimationFrame(() => {
      const panel = document.querySelector('.inspector-scroll');
      if (panel) panel.scrollTop = 0;
      if (destination.kind === 'event') document.getElementById('event-' + destination.id)?.scrollIntoView({block:'nearest'});
    });
    return () => cancelAnimationFrame(frame);
  }, [destination]);
  const [unitListOpen, setUnitListOpen] = useState<boolean>(false);
  const cityChronicle = useMemo(
    () =>
      selectedRegionId
        ? buildCityChronicle(selectedRegionId, allEvents, garrisons, hqTimelines).filter(e=>e.date<=worldState.date)
        : [],
    [selectedRegionId, allEvents, garrisons, hqTimelines, worldState.date]
  );
  const nearestPastIndex = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < cityChronicle.length; i++) {
      if (cityChronicle[i].date <= worldState.date) idx = i;
    }
    return idx;
  }, [cityChronicle, worldState.date]);
  const control=selectedRegion && controlRecord(selectedRegion,worldState.date);
  const localSeat=selectedRegion && governmentSeats(worldState).filter(s=>s.city.region.id===selectedRegion.region.id);
  const pointFaction = selectedRegion ? factionMap.get(selectedRegion.pointOwner) : undefined;
  const surfaceFaction = selectedRegion ? factionMap.get(selectedRegion.surfaceOwner) : undefined;

  const selectedUnit = selectedUnitId
    ? worldState.units.find((u) => u.unit.id === selectedUnitId) ?? null
    : worldState.units.find((u) => u.active) ?? null;
  const selectableUnits=worldState.units.filter(u=>u.unit.activeFrom<=worldState.date);
  const nameCounts=new Map<string,number>();
  for(const u of selectableUnits)nameCounts.set(u.currentName ?? u.unit.shortLabel,(nameCounts.get(u.currentName ?? u.unit.shortLabel)??0)+1);
  const selectedUnitFaction = selectedUnit ? factionMap.get(selectedUnit.currentFactionId ?? selectedUnit.unit.factionId) : undefined;
  const unitRegionName = selectedUnit
    ? selectedUnit.currentLocationLabel ??
      (selectedUnit.currentRegionId
        ? worldState.regions[selectedUnit.currentRegionId]?.region.historicalShortName ??
          selectedUnit.currentRegionId
        : '行军途中 / 野外机动')
    : '';
  const parentUnit = selectedUnit?.unit.parentUnitId
    ? activeParent(selectedUnit, worldState.units.find(u=>u.unit.id === selectedUnit.unit.parentUnitId))
    : undefined;

  const paths = selectedUnit ? formationPaths(selectedUnit,formations,worldState.date) : [];
  const children = selectedUnit && worldState.units.filter(child=>activeParent(child,selectedUnit));
  const political = politicalStep(worldState.date);
  const record = lastRecord(worldState.date);
  const localReading = destination.kind==='region' && destination.date===worldState.date
    ? [...lifeEntries,...politicalSteps].find(item=>item.date===worldState.date && item.region===destination.id)
    : undefined;
  const matchingEvents =
    categoryFilter === 'all'
      ? worldState.activeEvents
      : worldState.activeEvents.filter((e) => e.category === categoryFilter);

  const primaryId=guiding ? guideCampaignId : focusedCampaignId ?? (destination.kind==='event' ? destination.id : null);
  const {ranked}=groupEvents(matchingEvents,worldState.date,primaryId);
  const compact=ranked.length>1 || matchingEvents.length>1;
  const filteredActiveEvents=compact ? ranked.slice(0,1).map(group=>group[0]) : matchingEvents;

  const nearby = useMemo(() => {
    const events = allEvents.filter(e=>categoryFilter === 'all' || e.category === categoryFilter);
    const earlier = events.filter(e=>(e.endDate ?? e.date) < worldState.date)
      .sort((a,b)=>(b.endDate ?? b.date).localeCompare(a.endDate ?? a.date));
    return earlier.slice(0,1);
  }, [allEvents, categoryFilter, worldState.date]);

  const filteredMilestones =
    categoryFilter === 'all'
      ? demoMilestones
      : demoMilestones.filter((e) => e.category === categoryFilter);

  return (
    <aside className="inspector-panel">
      {onPrevious && <button className="story-return pixel-btn" onClick={onPrevious}>← 返回上一事件</button>}
      {/* 3-Tab Switcher */}
      <div className="inspector-tabs" role="tablist" aria-label="详情栏分页">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'region'}
          className={`insp-tab ${activeTab === 'region' ? 'active' : ''}`}
          onClick={() => onChangeTab('region')}
        >
          区域
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'event'}
          className={`insp-tab ${activeTab === 'event' ? 'active' : ''}`}
          onClick={() => onChangeTab('event')}
        >
          事件 ({worldState.activeEvents.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'unit'}
          className={`insp-tab ${activeTab === 'unit' ? 'active' : ''}`}
          onClick={() => onChangeTab('unit')}
        >
          编制
        </button>
      </div>

      <div className="inspector-scroll">
        {/* TAB 1: 区域 */}
        {activeTab === 'region' && (
          <>
            <section className="panel-card">
              <div className="panel-card-header">
                <span>战略控制区详情</span>
                <span style={{ fontFamily: 'monospace', color: '#a9b4c2' }}>
                  {selectedRegion
                    ? `${(Number.isFinite(selectedRegion.region.lonLat[0]) ? selectedRegion.region.lonLat[0].toFixed(2) : '—')}°E, ${(Number.isFinite(selectedRegion.region.lonLat[1]) ? selectedRegion.region.lonLat[1].toFixed(2) : '—')}°N`
                    : '未选中'}
                </span>
              </div>

              {selectedRegion ? (
                <div>
                  <div className="region-title-row">
                    <div className="region-name">{selectedRegion.region.historicalShortName}</div>
                  </div>
                  <PlaceHistory key={selectedRegion.region.id+worldState.date} place={selectedRegion.region.id} day={worldState.date}/>
                  <div className="control-summary">
                    <div><i style={{background:control?.kind==='administration'?'#17756e':pointFaction?.color}}/>
                      城点驻控 <b>{control && (control.kind==='administration'||control.kind==='transition')?control.label:sideName(selectedRegion.pointOwner)}</b></div>
                    <div><i style={{background:hasInfluence(selectedRegion)?surfaceFaction?.color:'transparent'}}/>
                      外围影响 <b>{hasInfluence(selectedRegion)?sideName(selectedRegion.surfaceOwner):'范围待核'}</b></div>
                  </div>
                  {localSeat?.map(seat=><div className="control-record" key={seat.id}>
                    <strong style={{color:seat.accent}}>{seat.name} · {seat.label}</strong>
                    <div>此处为当日中枢位置参考，行政隶属与实际驻控分别记录。</div>
                  </div>)}
                  {control && <div className="control-record">
                    <strong>{control.label}</strong>　{control.note} <a href={control.source} target="_blank" rel="noreferrer">依据 ↗</a>
                  </div>}
                  {hasInfluence(selectedRegion) && selectedRegion.pointOwner!=='neutral' && selectedRegion.pointOwner!==selectedRegion.surfaceOwner &&
                    <div className="dual-label-note">城内与外围分属两方。内点表示城内驻控，外圈表示周边影响。</div>}
                  <PoliticalContext world={worldState} regionId={selectedRegion.region.id} navigate={navigate}/>
                  <div className="toponym-box">
                    <div>
                      <span className="toponym-label">历史地名 / 今名</span>
                      <div className="toponym-value">
                        {selectedRegion.region.historicalName} / {selectedRegion.region.modernName}
                      </div>
                    </div>
                    {selectedRegion.region.historicalProvince!==selectedRegion.region.modernProvince && <div style={{ marginTop: 3 }}>
                      <span className="toponym-label">历史政区 / 现政区</span>
                      <div className="toponym-value">
                        {selectedRegion.region.historicalProvince} / {selectedRegion.region.modernProvince}
                      </div>
                    </div>}
                  </div>

                  {(() => {
                    const record=provinceRecord(selectedRegion.region.id,worldState.date);
                    const name=selectedRegion.region.names?.filter(n=>n.date<=worldState.date).pop();
                    return <div className="source-list">
                      {name && <a href={name.source} target="_blank" rel="noreferrer">{name.date} 更名依据 ↗ </a>}
                      {record && <a href={evidence(record.source)[1]} target="_blank" rel="noreferrer">区划依据 ↗</a>}
                    </div>;
                  })()}
                  {!control && selectedRegion.region.note && (
                    <div style={{ fontSize: 11, color: '#cfd6df', lineHeight: 1.4, marginBottom: 6 }}>
                      {selectedRegion.region.note}
                    </div>
                  )}

                  {(() => {
                    const mismatch = selectedRegion.activeGarrisons?.find((g) => g.factionId !== selectedRegion.pointOwner);
                    if (!mismatch) return null;
                    const garrisonFaction = factions.find((f) => f.id === mismatch.factionId);
                    return (
                      <div className="dual-label-note">
                        城点表示驻控口径（{control && (control.kind==='administration'||control.kind==='transition')?control.label:sideName(selectedRegion.pointOwner)}），
                        驻军表示当时番号（{garrisonFaction?.shortName ?? mismatch.factionId} · {mismatch.unitName}）。
                        两种颜色并存，分别表示驻控口径和当时番号。
                      </div>
                    );
                  })()}

                  <div className="stat-grid">
                    <div className="stat-box">
                      <div className="stat-label">守备兵力（估）</div>
                      <div className="stat-val" style={{ color: '#ffcf70', fontSize: 13, whiteSpace:'nowrap' }}>
                        {selectedRegion.troopsWan==null?'待核':'约 '+formatTroopsWan(selectedRegion.troopsWan)+'人'}
                      </div>
                      {selectedRegion.region.troopsScope && (
                        <div style={{ fontSize: 9.2, color: '#9aa8b8', marginTop: 1 }}>
                          {selectedRegion.region.troopsScope}
                        </div>
                      )}
                    </div>
                    <div className="stat-box">
                      <div className="stat-label">综合经济指数</div>
                      <div className="stat-val" style={{ color: '#7dd3a8', fontSize: 15 }}>
                        {selectedRegion.economyTotal} / 100
                      </div>
                      <div style={{ fontSize: 9.2, color: '#9aa8b8', marginTop: 1 }}>
                        综合示意分（0–100），分项为模型估值
                      </div>
                    </div>
                  </div>

                  {selectedRegion.economyBreakdown.industrial===selectedRegion.economyBreakdown.commerceRail && selectedRegion.economyBreakdown.industrial===selectedRegion.economyBreakdown.agriculture ? <small>缺少独立分项依据，仅供综合比较。</small> : <div className="econ-breakdown">
                    <EconomyBar label="工业基础" value={selectedRegion.economyBreakdown.industrial} color="#68a0d4" />
                    <EconomyBar label="商贸铁路" value={selectedRegion.economyBreakdown.commerceRail} color="#7dd3a8" />
                    <EconomyBar label="农业腹地" value={selectedRegion.economyBreakdown.agriculture} color="#e6b84c" />
                    <EconomyBar label="战争/政策" value={selectedRegion.economyBreakdown.warModifier} max={35} color="#a78bfa" signed />
                  </div>}

                  {selectedRegion.activeGarrisons && selectedRegion.activeGarrisons.length > 0 && (
                    <div style={{ marginTop: 8, padding: '7px 9px', borderRadius: 6, background: 'rgba(20,26,34,0.85)', border: '1px solid rgba(154,168,184,0.22)' }}>
                      <div className="stat-label" style={{ marginBottom: 4, color: '#f4c95d' }}>
                        当地驻军与主要领导（{worldState.date}）
                      </div>
                      {selectedRegion.activeGarrisons.map((g) => {
                        const gf = factions.find((f) => f.id === g.factionId);
                        return (
                          <div key={g.id} style={{ marginBottom: 5, fontSize: 11, lineHeight: 1.4 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <span
                                style={{
                                  display: 'inline-block',
                                  width: 7,
                                  height: 7,
                                  borderRadius: 2,
                                  backgroundColor: gf?.color ?? '#8f856d',
                                }}
                              />
                              <strong style={{ color: '#e8edf2' }}>{g.unitName}</strong>
                              {g.troopsDisplay && (
                                <span style={{ fontSize: 10, color: '#ffcf70' }}>({g.troopsDisplay})</span>
                              )}
                            </div>
                            <div style={{ color: '#c4d0dc', marginLeft: 12, fontSize: 10.5 }}>
                              主要领导：{g.leaders.join('、')}
                            </div>
                            {g.note && (
                              <div style={{ color: '#9aa8b8', marginLeft: 12, fontSize: 10 }}>{g.note}</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {cityChronicle.length > 0 && (
                    <div
                      style={{
                        marginTop: 8,
                        borderRadius: 6,
                        background: 'rgba(18,23,30,0.88)',
                        border: '1px solid rgba(154,168,184,0.22)',
                        overflow: 'hidden',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setChronicleOpen((v) => !v)}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '6px 9px',
                          background: 'transparent',
                          border: 'none',
                          color: '#f4c95d',
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        <span>该城大事记（截至当日） · {cityChronicle.length} 条</span>
                        <span style={{ color: '#9aa8b8', fontSize: 10 }}>
                          {chronicleOpen ? '▾ 收起' : '▸ 展开'}
                        </span>
                      </button>
                      {chronicleOpen && (
                        <div style={{ maxHeight: 210, overflowY: 'auto', padding: '2px 6px 6px' }}>
                          {cityChronicle.map((entry, idx) => {
                            const isCurrent = idx === nearestPastIndex;
                            const isFuture = entry.date > worldState.date;
                            return (
                              <button
                                key={entry.id}
                                type="button"
                                onClick={() =>
                                  onJumpToDate(
                                    entry.date,
                                    selectedRegion.region.id,
                                    undefined,
                                    entry.eventId ? 'event' : 'region'
                                  )
                                }
                                title={`点击跳转至 ${entry.date}`}
                                style={{
                                  width: '100%',
                                  textAlign: 'left',
                                  display: 'flex',
                                  alignItems: 'flex-start',
                                  gap: 6,
                                  padding: '4px 5px',
                                  marginTop: 2,
                                  borderRadius: 4,
                                  border: isCurrent
                                    ? '1px solid rgba(244,201,93,0.55)'
                                    : '1px solid transparent',
                                  background: isCurrent
                                    ? 'rgba(244,201,93,0.12)'
                                    : 'rgba(255,255,255,0.02)',
                                  opacity: isFuture ? 0.52 : 1,
                                  cursor: 'pointer',
                                  color: '#dce5ee',
                                  fontSize: 10.5,
                                  lineHeight: 1.35,
                                }}
                              >
                                <span
                                  style={{
                                    width: 6,
                                    height: 6,
                                    borderRadius: '50%',
                                    backgroundColor: entry.dotColor,
                                    marginTop: 4,
                                    flexShrink: 0,
                                  }}
                                  title={entry.kindLabel}
                                />
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                                    <span style={{ fontFamily: 'monospace', fontSize: 9.5, color: isCurrent ? '#f4c95d' : '#9aa8b8' }}>
                                      {entry.date}
                                    </span>
                                    <span
                                      style={{
                                        fontSize: 9,
                                        padding: '0 4px',
                                        borderRadius: 3,
                                        backgroundColor: 'rgba(255,255,255,0.07)',
                                        color: entry.dotColor,
                                      }}
                                    >
                                      {entry.kindLabel}
                                    </span>
                                  </div>
                                  <div style={{ fontWeight: isCurrent ? 600 : 400, color: '#e8edf2' }}>
                                    {entry.title}
                                  </div>
                                  {entry.subtitle && (
                                    <div style={{ fontSize: 9.5, color: '#8f9fad' }}>
                                      {entry.subtitle}
                                    </div>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {selectedRegion.activePolicies.length > 0 && (
                    <div style={{ marginTop: 7 }}>
                      <div className="stat-label">持续生效政令</div>
                      <div>
                        {selectedRegion.activePolicies.map((p) => (
                          <span className="policy-pill" key={`${p.eventId}-${p.policyName}`}>
                            {p.policyName}: {p.badgeText}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <SourcesBlock
                    confidence={selectedRegion.region.confidence}
                    confidenceNote={selectedRegion.region.confidenceNote}
                    sources={selectedRegion.region.sources}
                  />
                </div>
              ) : (
                <div style={{ color: '#a9b4c2', fontSize: 11 }}>点击地图上任意城市点查看详情。</div>
              )}
            </section>

            {/* Pure Chinese Faction & Command Group Legend */}
            <section className="panel-card">
              <div className="panel-card-header">
                <span>阵营、番号与战争迷雾图例</span>
              </div>
              {factions.filter(f=>f.id!=='neutral').map((f) => (
                <div className="legend-row" key={f.id}>
                  <span className="legend-swatch" style={{ background: f.color }} />
                  <span>
                    <strong>{sideName(f.id)}</strong> · {f.id==='local'?'各地力量分别建制':f.name}
                  </span>
                </div>
              ))}
              <p className="control-guide">空心点表示驻控待核，青绿色点表示军管，金芯表示地方起义部队驻守。异色外圈表示城内外分属两方，虚线外圈提示占领或攻守争夺。灰色点纹表示依据不足或超出推算范围。城点有驻控记录，周围仍可能留灰，不代表无人区或第三方政权。</p>
              <p className="control-guide">时间轴按可见天数等分为最多四段。智能节奏在重点战役与指定进程慢放，普通事件期间及起止前后四天常速，空档快进。</p>
              <div className="symbol-legend-row">
                {[['■','fm_cpc_3ye'],['◆','fm_cpc_2ye'],['▲','fm_cpc_4ye']].map(([symbol,id])=>{
                  const label=armyLabel(id,worldState.date,formations);
                  return label ? <span key={id}>{symbol} {label}</span> : null;
                })}
                <span>● 国军主力</span>
                <span>× 阻援线</span>
              </div>
              <div className="fog-demo-grid">
                <div className="fog-demo-box">
                  <span className="fog-swatch-solid" />
                  <span>已暴露</span>
                </div>
                <div className="fog-demo-box">
                  <span className="fog-swatch-covert" />
                  <span>隐蔽行军</span>
                </div>
              </div>
            </section>
          </>
        )}

        {/* TAB 2: 事件 */}
        {activeTab === 'event' && (
          <>
            <details className="panel-card">
              <summary>地图图例与数据说明 · v{version}</summary>
              <h4>当日政权背景</h4>
              {governmentsAt(worldState.date).map(g=>{
                const [title,url]=evidence(g.source);
                return <p key={g.id}><strong>{g.name}</strong> · {g.note} <a href={url} target="_blank" rel="noreferrer">{title} ↗</a></p>;
              })}
              <p>政权、军队阵营、地方行政隶属与实际驻控分别记录。此处只列已收录的政权。政府中枢开关不影响中共中央标记。灰色点纹表示依据不足或超出推算范围。城点有驻控记录，周围仍可能留灰，不代表无人区或第三方政权。</p>
              <p>主线覆盖 1945-08-01 至 1951-11-01，末月仅收录至 11 月 1 日。</p>
              <p>红色表示解放军，蓝色表示国民党军。军标大小表示兵力档位，虚线框表示兵力待核。小黄点标记时间节点，带标题的标记用于快速定位。</p>
              <p>部队人数与战役总投入分开统计，估算范围见兵力快照。经济分取工业、商贸铁路、农业与战争政策修正之和，四舍五入后限于 0 至 100。分项缺少依据时不展示拆分。</p>
              {(() => {
                const sheet=sheetAt(historicalSheets,worldState.date);
                return sheet && <>
                  <h4>历史政区 · {sheet.title}</h4>
                  <p>{sheet.note}</p>
                  <p>底图依据 · {sheet.reference}。棕色虚线为项目收录的 1947 年部分省界示意，未核定完整界址。省名、界线和城点驻控分别记录。</p>
                  {sheet.retire.includes('hp_songjiang') && <p>原松江省界已撤下，名称仍可显示。调整日期按公布口径，地方交接时间可能不同。</p>}
                  <div className="source-list">{sheet.sources.map(id=>
                    <a key={id} href={evidence(id)[1]} target="_blank" rel="noreferrer">{evidence(id)[0]} ↗</a>)}</div>
                </>;
              })()}
              <p>边界、影响范围及行军轨迹仅供教学示意。历史省名按选定资料标注，不代表完整的逐年行政区划。</p>
            </details>
            {person && <section className="panel-card person-result">
              <strong>{person.name}</strong>
              <p>{person.roles?.find(r=>r.from<=worldState.date && r.to>=worldState.date)?.title ?? (person.roles?.length ? '当日职务待考' : person.title)}</p>
              <p>{person.description}</p>
              {person.sources?.filter(s=>s.url && s.date && s.date<=worldState.date).map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">查阅任命记录 ↗</a>)}
              {!worldState.characters.some(c=>c.character.id===person.id) && <p>当日无行程记录</p>}
              {allEvents.filter(e=>e.date<=worldState.date && (e.patches.characterMove?.characterId===person.id || (worldState.date>=(e.endDate??e.date) && e.summary.includes(person.name)))).map(e=>
                <button className="pixel-btn" key={e.id} onClick={()=>navigate({kind:'event',id:e.id,date:e.date})}>{e.date} · {e.title}</button>)}
              <PersonUnits id={person.id} date={worldState.date} navigate={navigate} />
            </section>}
            {!guiding && !person && GUIDES.filter(item=>item.eventId===focusedCampaignId).map(item=>
              <button key={item.eventId} type="button" className="guide-start focus-start" onClick={()=>onStartGuide(item.eventId)}>
                <strong>▶ 从头导览 · {item.title}</strong><span>{item.stops.length} 站</span>
              </button>)}
            {!guiding && localReading && <section className="life-notes" aria-label="当日地点史料">
              <strong>{localReading.date} · {localReading.title}</strong>
              <p>{localReading.text}</p>
              {localReading===railwayEntry && <button className="related-btn" onClick={()=>navigate({kind:'event',id:supportEvent,date:railwayEntry.date})}>查看当日淮海支前 ↗</button>}
              <a href={localReading.source} target="_blank" rel="noreferrer">查阅出处 ↗</a>
            </section>}
            {!guiding && !person && <details className="life-notes topic-library">
              <summary>专题导览 · 战役、政治与民生</summary>
              <Topics events={allEvents} date={worldState.date} onLifeEntry={onLifeEntry}/>
              <div className="topic-section">战役回放</div>
            {GUIDES.map((item) => (
              <button key={item.eventId} type="button" className="guide-start" onClick={() => onStartGuide(item.eventId)}>
                <strong>▶ {item.title}导览</strong><span>{item.stops.length} 个节点 · 自动镜头</span>
              </button>
            ))}
            <details className="life-notes">
              <summary>谈判、和平接管与中共中央进京</summary>
              {political && <div aria-live="polite">
                <strong>{political.title}</strong>
                <p>{political.text}</p>
                <a href={political.source} target="_blank" rel="noreferrer">查阅当年大事记 ↗</a>
              </div>}
              <div className="life-dates">
                {politicalSteps.filter(item=>item.date<=worldState.date).map(item=><button key={item.date} type="button"
                  aria-pressed={political === item} onClick={()=>onLifeEntry(item)}>
                  <time>{item.date}</time>{item.title}
                </button>)}
              </div>
            </details>
            <details className="life-notes">
              <summary>交通与民生 · 换币、支前与铁路抢修</summary>
              <div className="life-dates">
                {lifeEntries.filter(item=>item.date<=worldState.date).map(item=><button key={item.date} type="button"
                  aria-pressed={record === item} onClick={()=>onLifeEntry(item)}>
                  <time>{item.date}</time>{item.title}
                </button>)}
              </div>
              {record ? <div aria-live="polite">
                <strong>{record.date} · {record.title}</strong>
                <p>{record.text}</p>
                <a href={record.source} target="_blank" rel="noreferrer">查阅史料 ↗</a>
              </div> : <p>点击日期，在地图上查看当时的地点和史料。</p>}
            </details>
            <FormationTree history={history} formations={formations} date={worldState.date} />
            <section className="panel-card">
              <div className="panel-card-header">
                <button
                  type="button"
                  className="collapsible-header-btn"
                  aria-expanded={demoJumpOpen}
                  onClick={() => setDemoJumpOpen((prev) => !prev)}
                >
                  <span>历史节点导航</span>
                  <span className="collapsible-meta">
                    <span className="count-badge">节点 ({filteredMilestones.length + ((categoryFilter === 'all' || categoryFilter === 'campaign') ? 6 : 0)})</span>
                    <span>{demoJumpOpen ? '▾' : '▸'}</span>
                  </span>
                </button>
              </div>
              {demoJumpOpen && (
              <div className="demo-jump-list collapsible-scroll">
                {filteredMilestones.map((evt) => (
                  <button
                    key={evt.id}
                    type="button"
                    className="demo-jump-btn"
                    onClick={() => onJumpToDate(evt.date, evt.regionIds?.[0], undefined, 'event')}
                  >
                    <span>{shortEvent(evt,worldState.date,true)}</span>
                    <span className="demo-jump-date">{evt.date}</span>
                  </button>
                ))}
                {(categoryFilter === 'all' || categoryFilter === 'campaign') && (
                  <>
                    <button
                      type="button"
                      className="demo-jump-btn"
                      onClick={() => onJumpToDate('1945-10-20', 'shanghai', 'kmt_air_vanguard', 'event')}
                    >
                      <span>国军海空运抢占要地</span>
                      <span className="demo-jump-date">1945-10</span>
                    </button>
                    <button
                      type="button"
                      className="demo-jump-btn"
                      onClick={() => onEnterCampaign('evt_1947_menglianggu')}
                    >
                      <span>🎯 孟良崮战役</span>
                      <span className="demo-jump-date">1947-05</span>
                    </button>
                    <button
                      type="button"
                      className="demo-jump-btn"
                      style={{ borderColor: '#e6b84c' }}
                      onClick={() => onEnterCampaign('evt_1948_liaoshen')}
                    >
                      <span>🎯 辽沈战役（锦州·辽西）</span>
                      <span className="demo-jump-date">1948-09</span>
                    </button>
                    <button
                      type="button"
                      className="demo-jump-btn"
                      style={{ borderColor: '#e6b84c' }}
                      onClick={() => onEnterCampaign('evt_1948_huaihai_stub')}
                    >
                      <span>🎯 淮海战役（碾庄·双堆集·陈官庄）</span>
                      <span className="demo-jump-date">1948-11</span>
                    </button>
                    <button
                      type="button"
                      className="demo-jump-btn"
                      style={{ borderColor: '#e6b84c' }}
                      onClick={() => onEnterCampaign('evt_1948_pingjin')}
                    >
                      <span>🎯 平津战役（北宁线·和平解放）</span>
                      <span className="demo-jump-date">1948-11</span>
                    </button>
                    <button
                      type="button"
                      className="demo-jump-btn"
                      style={{ borderColor: '#7dd3a8' }}
                      onClick={() => onEnterCampaign('evt_1949_crossing')}
                    >
                      <span>🎯 渡江战役（南京·汉口·上海）</span>
                      <span className="demo-jump-date">1949-04</span>
                    </button>
                  </>
                )}
              </div>
              )}
            </section>

            </details>}
            <section className="panel-card">
              <div className="panel-card-header">
                <button
                  type="button"
                  className="collapsible-header-btn"
                  aria-expanded={activeEventsOpen}
                  onClick={() => setActiveEventsOpen((prev) => !prev)}
                >
                  <span>当前活跃事件</span>
                  <span className="collapsible-meta">
                    <span className="count-badge">{compact?ranked.length+" 组 · "+matchingEvents.length+" 条":"事件 ("+matchingEvents.length+")"}</span>
                    <span>{activeEventsOpen ? '▾' : '▸'}</span>
                  </span>
                </button>
              </div>
              {activeEventsOpen && (
              <div className="active-event-list">

              <div className="category-filter-bar" role="tablist" aria-label="事件分类筛选">
                {CATEGORY_FILTERS.filter(cat => cat.id === 'all' || allEvents.some(e => e.category === cat.id)).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`cat-chip ${categoryFilter === cat.id ? 'active' : ''}`}
                    onClick={() => onChangeCategoryFilter(cat.id)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {compact && <nav className="parallel-list" aria-label="同期事件">
                <small>{guiding?'选择其他事件将退出导览':'同期事件 · 点击切换，日期不变'}</small>
                {ranked.map(group=><div key={group[0].id}>
                  {group.map((e,i)=><button key={e.id} type="button"
                    aria-current={e===filteredActiveEvents[0]} disabled={guiding && e.id===guideCampaignId}
                    onClick={()=>navigate({kind:'event',id:e.id,date:worldState.date})}>
                    <span>{i?'↳ 关联':e===filteredActiveEvents[0]?'当前':e.date===worldState.date?'今日':'同期'}</span>
                    {shortEvent(e,worldState.date)}
                  </button>)}
                </div>)}
              </nav>}
              {filteredActiveEvents.length === 0 ? (
                <div style={{ color: '#a9b4c2', fontSize: 11, lineHeight: 1.45 }}>
                  当前日期和筛选条件下没有正在进行的事件。
                </div>
              ) : (
                filteredActiveEvents.map((evt) => {
                  if (guiding && evt.id !== guideCampaignId && evt.endDate && worldState.date < evt.endDate) {
                    return <article className="event-item" key={evt.id}>
                      <div className="event-meta">同期进行 · {evt.date} 起</div>
                      <div className="event-title">{shortEvent(evt,worldState.date)}</div>
                      <button type="button" className="related-btn"
                        onClick={()=>navigate({kind:'event',id:evt.id,date:worldState.date})}>
                        退出导览并查看完整事件
                      </button>
                    </article>;
                  }
                  const tour = getGuide(guideCampaignId);
                  const inTour = guiding && evt.id === tour.eventId && worldState.date < (evt.endDate ?? evt.date);
                  const {unfolding, stages, text} = eventReading(evt,worldState.date,worldState.activeStageBattles);
                  const isTheaterCapable = Boolean(evt.theaterCenterLonLat && evt.childStages?.length);
                  const isFocused = focusedCampaignId === evt.id;
                  const story = stories[evt.id];

                  return (
                    <article id={'event-'+evt.id} className={'event-item' + (destination.kind==='event' && destination.id===evt.id ? ' located' : '')} key={evt.id}>
                      <div className="event-meta">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span className="event-type-tag">{EVENT_TYPE_LABELS[evt.type]}</span>

                        </div>
                        <span>{evt.datePrecision === 'month' ? evt.date.slice(0,7) : evt.date}</span>
                      </div>
                      <div className="event-title">{shortEvent(evt,worldState.date)}</div>
                      <CampaignStrength event={evt} date={worldState.date} snapshots={campaignSnapshots}/>
                      {!guiding && evt.id===primaryId && <Topics eventId={evt.id} events={allEvents} date={worldState.date} onLifeEntry={onLifeEntry}/>}
                      {story && <StoryCard event={evt} date={worldState.date} events={allEvents}/>}
                      {evt.id===supportEvent && <SupportRecord date={worldState.date} visit={()=>onLifeEntry(railwayEntry)}/>}
                      {evt.id===supportEvent && evt.regionIds?.map(id=>{
                        const info=sectorInfo(id);
                        if(!info || !worldState.regions[id]?.siegeTargets?.includes(info.defenderId)) return null;
                        return <SectorDiagram key={id} id={id} select={unitId=>navigate({kind:'unit',id:unitId,date:worldState.date})}/>;
                      })}
                      {text && (!story || unfolding || guiding) && <div className="event-summary">{guiding && evt.id===tour.eventId ? tour.stops.find(s=>s.date===worldState.date)?.text ?? text : text}</div>}
                      {!story && unfolding && !inTour && <details className="life-notes" key={evt.id}>
                        <summary>完整历史回顾（含后续结果）</summary>
                        <p>{evt.summary}</p>
                        <SourcesBlock confidenceNote={evt.confidenceNote} sources={evt.sources} />
                      </details>}
                      {evt.patches.characterMove && worldState.characters
                        .filter(c => c.character.id === evt.patches.characterMove?.characterId)
                        .map(c => (
                          <button type="button" key={c.character.id} className="related-btn"
                            onClick={()=>navigate({kind:'person',id:c.character.id,date:worldState.date})}>
                            查看人物资料 · {c.character.name}
                          </button>
                        ))}

                      <div className="event-period">
                        {unfolding ? (evt.datePrecision==='month' ? '约 '+evt.date.slice(0,7) : evt.date) + ' 起 · 进行中' : evt.datePrecision === 'month' ? '约 ' + evt.date.slice(0,7) + ' 至 ' + (evt.endDate ?? evt.date).slice(0,7) + ' · 月级估计'
                          : evt.endDate && evt.endDate !== evt.date ? evt.date + ' 至 ' + evt.endDate : '单日节点'}
                        {' · '}{evt.sources.length} 条来源
                      </div>

                      {isTheaterCapable && (
                        <div style={{ marginTop: 6 }}>
                          {!isFocused && (
                            <button
                              type="button"
                              className="pixel-btn primary"
                              onClick={() => onEnterCampaign(evt.id)}
                              style={{ width: '100%', justifyContent: 'center' }}
                            >
                              🎯 进入战役 · {evt.theaterLabel || '战区模式'}
                            </button>
                          )}
                        </div>
                      )}

                      {!unfolding && evt.resolutions && evt.resolutions.length > 0 && (
                        <div className="nested-box">
                          <div className="nested-box-title">会议决议要点</div>
                          <ul className="res-list">
                            {evt.resolutions.map((res, idx) => (
                              <li key={idx}>{res}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {stages && stages.length > 0 && (
                        <div className="nested-box">
                          <div className="nested-box-title">{unfolding ? '已开始的阶段' : '战役阶段'}（{stages.length}）</div>
                          {stages.some(s=>!s.sources?.length) && <small className="stage-evidence">未单列出处的阶段仅提供战役层面参考，行军位置为示意。</small>}
                          {stages.map((st) => {
                            const ongoing = worldState.date < (st.resultDate ?? st.endDate ?? st.date);
                            const bound = [...new Set([...(st.unitIds ?? []), ...(st.targetUnitIds ?? []),
                              ...(st.arcSegments ?? []).map(a=>a.unitId),
                              ...ordersOfBattle.filter(o=>o.eventId===evt.id && o.stageId===st.id && o.formationUnitId).map(o=>o.formationUnitId!),
                            ])].filter(id=>worldState.units.some(({unit})=>unit.id===id && (!unit.activeFrom || unit.activeFrom<=worldState.date)));
                            const isStageLit = bound.length > 0 && highlightedUnitIds && bound.every((id) => highlightedUnitIds.includes(id)) && highlightedUnitIds.length === bound.length;
                            return (
                            <div
                              key={st.id}
                              className="stage-item"
                              style={{
                                cursor: 'pointer',
                                borderColor: isStageLit ? '#f4c95d' : undefined,
                                background: isStageLit ? 'rgba(244,201,93,0.12)' : undefined,
                              }}
                              onClick={() => {
                                if (onHighlightStageUnits) {
                                  if (bound.length === 0 || isStageLit) onHighlightStageUnits(null);
                                  else onHighlightStageUnits(bound);
                                }
                                onJumpToDate(st.date, st.regionId, undefined, 'event');
                              }}
                            >
                              <div className="stage-head">
                                <span>
                                  {ongoing && story ? '行动进行中' : ongoing ? st.actionLabel ?? '本阶段进行中' : st.title}
                                  {st.operationType === 'parallel_operation' && (
                                    <span style={{ display: 'inline-block', marginLeft: 5, padding: '0 4px', fontSize: 8.2, lineHeight: '14px', borderRadius: 3, border: '1px solid rgba(114, 189, 255, 0.45)', background: 'rgba(65, 132, 204, 0.16)', color: '#a8d4ff', verticalAlign: 'middle' }}>同步行动</span>
                                  )}
                                  {st.operationType === 'coordinated_operation' && (
                                    <span style={{ display: 'inline-block', marginLeft: 5, padding: '0 4px', fontSize: 8.2, lineHeight: '14px', borderRadius: 3, border: '1px solid rgba(230, 184, 76, 0.45)', background: 'rgba(230, 184, 76, 0.14)', color: '#f0cf82', verticalAlign: 'middle' }}>衔接配合</span>
                                  )}
                                  {bound.length > 0 ? <em style={{ fontStyle: 'normal', fontSize: 8.8, color: isStageLit ? '#f4c95d' : '#8ea1b5', marginLeft: 5 }}>({bound.length}部)</em> : null}
                                </span>
                                <span style={{ fontFamily: 'monospace', fontSize: 9.2, color: '#e6b84c' }}>
                                  {st.date}
                                </span>
                              </div>
                              {!ongoing && (worldState.date>(st.endDate??st.date)
                                ? <details className="stage-summary" onClick={e=>e.stopPropagation()}>
                                    <summary>已结束 · 回顾本阶段</summary>{st.summary}
                                  </details>
                                : <div className="stage-summary">{st.summary}</div>)}
                              {!ongoing && st.sources?.map(s=><div key={s.url} className="stage-evidence">
                                核对项 · {s.note}　<a href={s.url} target="_blank" rel="noreferrer"
                                  onClick={e=>e.stopPropagation()} title={s.title}>{s.author} ↗</a>
                                {unfolding && <small>（原文含后续）</small>}
                              </div>)}
                              {bound.length > 0 && (isStageLit || (worldState.date>=st.date && worldState.date<=(st.endDate ?? evt.endDate ?? st.date))) && (
                                <div className="stage-records">
                                  {bound.map(id=>{
                                    const state = worldState.units.find(u=>u.unit.id===id);
                                    const unit = state?.unit;
                                    if (!unit || (unit.activeFrom && unit.activeFrom>worldState.date)) return null;
                                    const day = displayDate(unit,worldState.date);
                                    return <button type="button" className="related-btn" key={id} title={state?.currentFullName + ' · ' + day}
                                      onClick={e=>{e.stopPropagation(); navigate({kind:'unit',id,date:day});}}>
                                      {state?.currentName}
                                    </button>;
                                  })}
                                </div>
                              )}
                            </div>
                            );
                          })}
                        </div>
                      )}

                      {evt.parentEventId && eventMap.get(evt.parentEventId) && (() => {
                        const parent = eventMap.get(evt.parentEventId!)!;
                        if (parent.date>worldState.date) return null;
                        return (
                          <div className="related-links">
                            <span className="related-label">所属总览：</span>
                            <button
                              type="button"
                              className="related-btn"
                              onClick={() => onJumpToDate(parent.date, parent.regionIds?.[0], undefined, 'event')}
                            >
                              {shortEvent(parent,worldState.date,true)}
                            </button>
                          </div>
                        );
                      })()}

                      {(() => {
                        const childEvts = Array.from(eventMap.values()).filter((ce) => ce.parentEventId === evt.id && ce.date<=worldState.date);
                        if (childEvts.length === 0) return null;
                        return (
                          <div className="related-links">
                            <span className="related-label">下属子事件：</span>
                            {childEvts.map((ce) => (
                              <button
                                key={ce.id}
                                type="button"
                                className="related-btn"
                                onClick={() => onJumpToDate(ce.date, ce.regionIds?.[0], undefined, 'event')}
                              >
                                {shortEvent(ce,worldState.date,true)}
                              </button>
                            ))}
                          </div>
                        );
                      })()}

                      {!story && evt.relatedEventIds && evt.relatedEventIds.length > 0 && (
                        <div className="related-links">
                          <span className="related-label">关联节点：</span>
                          {evt.relatedEventIds.map((rid) => {
                            const target = eventMap.get(rid);
                            if (!target || target.date>worldState.date) return null;
                            return (
                              <button
                                key={rid}
                                type="button"
                                className="related-btn"
                                onClick={() => navigate({kind:'event',id:target.id,date:target.date})}
                              >
                                {shortEvent(target,worldState.date,true)}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {!unfolding && <>
                      {(() => {
                        const oobCnt = ordersOfBattle.filter((o) => o.eventId === evt.id).length;
                        const snapCnt = campaignSnapshots.filter((s) => s.eventId === evt.id).length;
                        const fmActive = (evt.id === 'evt_1949_field_army_reorg' || evt.id === 'evt_1948_liaoshen' || evt.id === 'evt_1948_huaihai_stub' || evt.id === 'evt_1948_pingjin') && formations.length > 0;
                        if (oobCnt === 0 && snapCnt === 0 && !fmActive) return null;
                        const jumpTo = (domId: string) => {
                          const el = document.getElementById(domId) as HTMLDetailsElement | null;
                          if (el) { el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
                        };
                        const pillStyle: React.CSSProperties = { fontSize: 9.5, padding: '2px 7px', borderRadius: 10, border: '1px solid #3c4856', background: 'rgba(30,38,48,0.85)', color: '#e6b84c', cursor: 'pointer' };
                        return (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6, marginBottom: 2 }}>
                            {oobCnt > 0 && <button type="button" style={pillStyle} onClick={() => jumpTo(`oob-${evt.id}`)}>参战序列 ({oobCnt})</button>}
                            {snapCnt > 0 && <button type="button" style={{ ...pillStyle, color: '#8cc2ff' }} onClick={() => jumpTo(`snap-${evt.id}`)}>兵力快照 ({snapCnt})</button>}
                            {fmActive && <button type="button" style={{ ...pillStyle, color: '#cfd8e3' }} onClick={() => jumpTo(`fm-${evt.id}`)}>编制沿革</button>}
                          </div>
                        );
                      })()}

                      {(() => {
                        const evtOob = ordersOfBattle.filter((o) => o.eventId === evt.id);
                        if (evtOob.length === 0) return null;
                        const cpcList = evtOob.filter((o) => o.sideFactionId === 'cpc');
                        const kmtList = evtOob.filter((o) => o.sideFactionId === 'kmt');
                        const renderGroup = (label: string, color: string, list: OrderOfBattleEntry[]) =>
                          list.length === 0 ? null : (
                            <div style={{ marginTop: 4 }}>
                              <div style={{ fontSize: 10, fontWeight: 700, color, marginBottom: 2 }}>{label}（{list.length}）</div>
                              {list.map((o) => (
                                <div key={o.id} style={{ padding: '4px 6px', marginBottom: 3, background: 'rgba(17,22,28,0.65)', border: '1px solid #2b3440', borderRadius: 3, fontSize: 10.5 }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                                    <strong>{o.displayName}</strong>
                                    <span style={{ color: '#e6b84c', whiteSpace: 'nowrap' }}>
                                      {o.strengthWan != null ? `${o.strengthWan}万` : '待核实'}
                                    </span>
                                  </div>
                                  <div style={{ color: '#b7c2cf', fontSize: 9.8, marginTop: 1 }}>
                                    {o.commander ? `指挥：${o.commander} · ` : ''}{o.role}
                                    {' · '}
                                    <span className={`conf-badge ${CONFIDENCE_META[o.confidence].className}`} style={{ fontSize: 9, padding: '0 4px' }}>
                                      {CONFIDENCE_META[o.confidence].label}
                                    </span>
                                  </div>
                                  {o.subUnitsNote && (
                                    <div style={{ color: '#cfd8e3', fontSize: 9.4, marginTop: 1 }}>
                                      下辖：{o.subUnitsNote}
                                    </div>
                                  )}
                                  {o.stageId && (
                                    <div style={{ color: '#e6b84c', fontSize: 9.0, marginTop: 1 }}>
                                      阶段：{(evt.childStages?.find((st) => st.id === o.stageId)?.title) || o.stageId}
                                    </div>
                                  )}
                                  <div style={{ color: '#8ea1b5', fontSize: 9.3, marginTop: 1 }}>
                                    口径：{o.strengthBasis}
                                  </div>
                                </div>
                              ))}
                            </div>
                          );
                        return (
                          <details id={`oob-${evt.id}`} open className="sources-details" style={{ marginTop: 6, borderColor: 'rgba(230,184,76,0.45)' }}>
                            <summary className="sources-summary" style={{ color: '#f4c95d' }}>
                              <span>参战作战序列（OOB · {evtOob.length}）</span>
                            </summary>
                            <div className="sources-body">
                              {renderGroup('人民解放军', '#f07167', cpcList)}
                              {renderGroup('国民党军', '#74a9e6', kmtList)}
                            </div>
                          </details>
                        );
                      })()}

                      {(() => {
                        const snaps = campaignSnapshots.filter((s) => s.eventId === evt.id);
                        if (snaps.length === 0) return null;
                        const fmt = (v: number | null) => (v != null ? `${v}万` : '—');
                        return (
                          <details id={`snap-${evt.id}`} open className="sources-details" style={{ marginTop: 6, borderColor: 'rgba(116,169,230,0.45)' }}>
                            <summary className="sources-summary" style={{ color: '#8cc2ff' }}>
                              <span>兵力快照（战前 / 战中 / 战后 · {snaps.length}）</span>
                            </summary>
                            <div className="sources-body">
                              {snaps.map((sn) => (
                                <div key={sn.id} style={{ padding: '5px 6px', marginBottom: 4, background: 'rgba(17,22,28,0.7)', border: '1px solid #2b3440', borderRadius: 3, fontSize: 9.6 }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                                    <strong>{sn.label}</strong>
                                    <span className={`conf-badge ${CONFIDENCE_META[sn.confidence].className}`} style={{ fontSize: 8.8, padding: '0 4px' }}>
                                      {CONFIDENCE_META[sn.confidence].label}
                                    </span>
                                  </div>
                                  <div style={{ display: 'grid', gridTemplateColumns: '48px 1fr 1fr', gap: 2, color: '#cbd5e1', fontSize: 9.2 }}>
                                    <span style={{ color: '#8ea1b5' }}>指标</span>
                                    <span style={{ color: '#f07167' }}>解放军</span>
                                    <span style={{ color: '#74a9e6' }}>国民党军</span>
                                    <span>参战</span><span>{fmt(sn.cpc.engagedWan)}</span><span>{fmt(sn.kmt.engagedWan)}</span>
                                    <span>伤亡</span><span>{fmt(sn.cpc.casualtiesWan)}</span><span>{fmt(sn.kmt.casualtiesWan)}</span>
                                    <span>被俘</span><span>{fmt(sn.cpc.capturedWan)}</span><span>{fmt(sn.kmt.capturedWan)}</span>
                                    <span>起义</span><span>{fmt(sn.cpc.uprisingWan)}</span><span>{fmt(sn.kmt.uprisingWan)}</span>
                                    <span>改编</span><span>{fmt(sn.cpc.reorganizedWan)}</span><span>{fmt(sn.kmt.reorganizedWan)}</span>
                                  </div>
                                  <div style={{ color: '#8ea1b5', fontSize: 9.0, marginTop: 2 }}>口径：{sn.strengthBasis}</div>
                                </div>
                              ))}
                            </div>
                          </details>
                        );
                      })()}

                      {(evt.id === 'evt_1949_field_army_reorg' || evt.id === 'evt_1948_liaoshen' || evt.id === 'evt_1948_huaihai_stub' || evt.id === 'evt_1948_pingjin') && formations.length > 0 && (
                        <FormationTree history={history} formations={formations} date={worldState.date} eventId={evt.id} />
                      )}

                      </>}
                      {!story && <SourcesBlock confidence={evt.confidence}
                        confidenceNote={unfolding ? undefined : evt.confidenceNote}
                        sources={unfolding ? [] : evt.sources} />}
                    </article>
                  );
                })
              )}
              {nearby.length > 0 && matchingEvents.length <= 2 && (
                <nav className="nearby-events" aria-label="相邻事件">
                  <strong>此前事件</strong>
                  {nearby.map(e=>{
                    const earlier = e.date < worldState.date;
                    const date = earlier ? e.endDate ?? e.date : e.date;
                    return <button key={e.id} onClick={()=>navigate({kind:'event', id:e.id, date})}>
                      <span>{earlier ? '此前' : '接下来'} · {e.datePrecision==='month' ? date.slice(0,7) : date}</span>
                      {e.title}
                    </button>;
                  })}
                </nav>
              )}
              </div>
              )}

              {worldState.characters.length > 0 && (
                <div style={{ marginTop: 7, borderTop: '1px solid #11161c', paddingTop: 6 }}>
                  <div className="stat-label" style={{ marginBottom: 4 }}>
                    当日人物行程
                  </div>
                  {worldState.characters.map((cs) => (
                    <div key={cs.character.id} className="char-row">
                      <div>
                        <button className="related-btn" type="button" onClick={()=>navigate({kind:'person',id:cs.character.id,date:worldState.date})}>{cs.character.name}</button>
                        {cs.character.roles && cs.character.roles.length > 0 && (() => {
                          const curRole = cs.character.roles!.find((r) => worldState.date >= r.from && worldState.date <= r.to);
                          return (
                            <div style={{ fontSize: 9.5, color: '#ffd98a', marginTop: 1 }}>
                              当前职务：{curRole?.title ?? '当日职务待考'}
                            </div>
                          );
                        })()}
                        {cs.character.commandUnitIds && cs.character.commandUnitIds.length > 0 && (
                          <div style={{ fontSize: 9, color: '#9fb0c3', marginTop: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
                            <span>关联部队：</span>
                            {cs.character.commandUnitIds.map((uid) => {
                              const label = worldState.units.find((u) => u.unit.id === uid)?.unit.shortLabel ?? uid;
                              return (
                                <button
                                  key={uid}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const target = worldState.units.find(u=>u.unit.id===uid);
                                    if (target) navigate({kind:'unit',id:uid,date:target.active ? worldState.date : target.unit.activeFrom});
                                  }}
                                  style={{
                                    padding: '1px 5px',
                                    fontSize: 8.8,
                                    color: '#d9ecff',
                                    background: 'rgba(65, 132, 204, 0.18)',
                                    border: '1px solid rgba(114, 189, 255, 0.4)',
                                    borderRadius: 3,
                                    cursor: 'pointer',
                                    lineHeight: '14px',
                                  }}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <div style={{ fontSize: 10, color: '#e6b84c' }}>{cs.badgeText}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* TAB 3: 编制 */}
        {activeTab === 'unit' && (
          <>
            <section className="panel-card">
              <div className="panel-card-header">
                <button
                  type="button"
                  className="collapsible-header-btn"
                  aria-expanded={unitListOpen}
                  onClick={() => setUnitListOpen((prev) => !prev)}
                >
                  <span>选择部队</span>
                  <span className="collapsible-meta">
                    <span className="count-badge">部队 ({worldState.units.filter((u) => u.active).length}/{worldState.units.length})</span>
                    <span>{unitListOpen ? '▾' : '▸'}</span>
                  </span>
                </button>
              </div>
              {unitListOpen && (
              <div className="unit-selector-row collapsible-scroll">
                {selectableUnits.map((u) => {
                  const sym = u.unit.commandGroup
                    ? COMMAND_SYMBOL_GLYPH[u.unit.commandGroup.symbol]
                    : '';
                  return (
                    <button
                      key={u.unit.id}
                      type="button"
                      className={`cat-chip ${selectedUnit?.unit.id === u.unit.id ? 'active' : ''}`}
                      style={{ opacity: u.active ? 1 : 0.52 }}
                      onClick={() => navigate({kind:"unit",id:u.unit.id,date:u.active ? worldState.date : u.unit.activeFrom})}
                      title={u.currentFullName}
                    >
                      {sym ? `${sym} ` : ''}
                      {u.currentName ?? u.unit.shortLabel}
                      {(nameCounts.get(u.currentName ?? u.unit.shortLabel)??0)>1 && <small> · {u.unit.activeFrom} 起</small>}
                    </button>
                  );
                })}
              </div>
              )}
            </section>

            {selectedUnit && (
              <section className="panel-card" style={{ borderColor: '#e6b84c' }}>
                <div className="panel-card-header">
                  <span>军事单位编制详情</span>
                  <span style={{ fontFamily: 'monospace', color: selectedUnit.spotted ? '#7dd3a8' : '#ffcf70' }}>
                    {selectedUnit.spotted ? '已暴露' : '隐蔽行军'}
                  </span>
                </div>

                <div className="region-title-row">
                  <div>
                    <div className="region-name" style={{ fontSize: 14.5 }}>
                      {selectedUnit.unit.commandGroup && (
                        <span
                          style={{
                            color: selectedUnit.unit.commandGroup.accentColor,
                            marginRight: 5,
                          }}
                        >
                          {COMMAND_SYMBOL_GLYPH[selectedUnit.unit.commandGroup.symbol]}
                        </span>
                      )}
                      {selectedUnit.currentName ?? selectedUnit.unit.shortLabel}
                    </div>
                    <div style={{ fontSize: 10.5, color: '#a9b4c2', marginTop: 1 }}>
                      {selectedUnit.currentFullName ?? selectedUnit.unit.fullName}
                    </div>
                  </div>
                  <span
                    className="owner-chip"
                    style={{ backgroundColor: selectedUnitFaction?.color ?? '#8f856d' }}
                  >
                    {selectedUnitFaction?.shortName ?? selectedUnit.unit.factionId}
                  </span>
                </div>

                <div className="lifecycle-line">
                  <span>
                    地图展示期（非改编日期） <code>{selectedUnit.unit.activeFrom}</code> ~{' '}
                    <code>{selectedUnit.unit.activeUntil<=worldState.date?selectedUnit.unit.activeUntil:'当前'}</code>
                  </span>
                  <span style={{ color: selectedUnit.active ? '#7dd3a8' : '#f08a7e', fontWeight: 700 }}>
                    {selectedUnit.active ? '● 当前活跃' : '○ 非活跃期'}
                  </span>
                </div>

                {selectedUnit.active && <details key={selectedUnit.unit.id} className="story">
                  <summary>当日建制、指挥与配属</summary>
                  <strong>建制记录</strong>
                  {paths.map(path=><div className="parent-unit-link" key={path.map(f=>f.id).join('/')}>
                  当日关联编制 · {path.map(f=>formationName(f,worldState.date)).join(' → ')}
                </div>)}
                {!!children?.length && <div>当日分兵
                  {children.map(child=><button key={child.unit.id} className="related-btn"
                    onClick={()=>navigate({kind:'unit',id:child.unit.id,date:worldState.date})}>{child.currentName}</button>)}
                </div>}
                {parentUnit && (
                  <div className="parent-unit-link" onClick={() => navigate({kind:"unit",id:parentUnit.unit.id,date:worldState.date})}>
                    ↳ 分兵隶属：<strong>{parentUnit.currentFullName}</strong>（点击切换）
                  </div>
                )}
                {!parentUnit && !paths.length && <div>未录入当日上级编制</div>}
                {commandAt(selectedUnit.unit.id,selectedUnit.currentFactionId??selectedUnit.unit.factionId,worldState.date,ordersOfBattle,allEvents).map(link=>
                  <p key={link.order+link.kind}><strong>{link.kind} · {link.from} 起</strong><br/>{link.text}
                  {link.source?.url && <a href={link.source.url} target="_blank" rel="noreferrer"> 查阅出处 ↗</a>}</p>)}
                <small>仅列当日有记录的关系。共同参战不能证明隶属。</small>
                </details>}
                <div className="stat-grid unit-stats">
                  <div className="stat-box">
                    <div className="stat-label">兵力（估）</div>
                    <div className="stat-val" style={{ color: '#ffcf70', fontSize: 14 }}>
                      {selectedUnit.strengthTier === 'unknown' || selectedUnit.troopsWan == null
                        ? '兵力待核实'
                        : `约 ${formatTroopsWan(selectedUnit.troopsWan)}人`}
                    </div>
                    {selectedUnit.unit.troopsScope && (
                      <div style={{ fontSize: 9, color: '#9aa8b8', marginTop: 1 }}>
                        {selectedUnit.unit.troopsScope==='campaign'?'战役期间估计，非当日实数':selectedUnit.unit.troopsScope}
                      </div>
                    )}
                    <div style={{ fontSize: 8.5, color: '#7f8ea3', marginTop: 2 }}>
                      图标大小仅作兵力层级参考，非精确实时人数
                    </div>
                    {selectedUnit.isResolvedExit && (
                      <div style={{ fontSize: 9, color: '#b0bac7', marginTop: 2 }}>
                        {selectedUnit.unit.outcomeLabel ?? '已退出战斗序列（淡出收口）'}
                      </div>
                    )}
                    {selectedUnit.currentTransitionNote && (
                      <div style={{ fontSize: 9, color: '#ffd98a', marginTop: 2 }}>
                        身份变化：{selectedUnit.currentTransitionNote}
                      </div>
                    )}
                    {selectedUnit.unit.resolvedAt && selectedUnit.unit.resolvedAt<=worldState.date && (
                      <div style={{ fontSize: 8.5, color: '#8fa0b5', marginTop: 2 }}>
                        结局日期：{selectedUnit.unit.resolvedAt}（地图淡出至 {selectedUnit.unit.activeUntil ?? '—'}）
                      </div>
                    )}
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">当前所在地</div>
                    <div
                      className="stat-val"
                      style={{ fontSize: 12.5, color: '#7dd3a8', cursor: 'pointer' }}
                      onClick={() => selectedUnit.currentRegionId && onSelectRegion(selectedUnit.currentRegionId)}
                    >
                      <span className="unit-location">{unitRegionName}</span>

                    </div>
                    {selectedUnit.unit.initialRegionId !== selectedUnit.currentRegionId && (
                      <div style={{ fontSize: 10.5, color: '#9fb0c3', marginTop: 2 }}>
                        初始/出发地：{selectedUnit.unit.initialLocationLabel ?? worldState.regions[selectedUnit.unit.initialRegionId]?.region.historicalShortName ?? selectedUnit.unit.initialRegionId}
                      </div>
                    )}
                  </div>
                </div>

                <UnitHistory state={selectedUnit} date={worldState.date} navigate={navigate} />

                <div className="unit-meta-block">
                  {selectedUnit.railMovement && !selectedUnit.actionTrail && <p className="event-period">
                    沿{selectedUnit.railMovement.name}方向机动 · 轨迹按线路估算，不能据此判断是否全程乘车。
                  </p>}
                  {selectedUnit.actionTrail && <p className="event-period">
                    {selectedUnit.actionTrail.label ?? '行军'}{selectedUnit.actionTrail.targets.map(id=>worldState.units.find(u=>u.unit.id===id)?.currentName).join('、')}
                    · 主力方向示意，途中位置按日期估算。
                    {selectedUnit.actionTrail.milestones.length ? "节点日期与行动有出处，坐标为示意。" : "本段暂未标注逐点出处。"}
                  </p>}
                  {selectedUnit.actionTrail?.context && <div className="event-period">
                    {selectedUnit.actionTrail.context.note}{' '}
                    <a href={selectedUnit.actionTrail.context.url} target="_blank" rel="noreferrer">查阅行动背景 ↗</a>
                  </div>}
                  {selectedUnit.actionTrail?.milestones.map(m =>
                    <div className="event-period" key={m.date}>
                      <button className="related-btn" onClick={()=>onJumpToDate(m.date, undefined, m.unitId)}>
                        ◆ {m.date} · {m.label}
                      </button>
                      <div>出处 · <a style={{color:'#9bcaff'}} href={m.url} target="_blank" rel="noopener noreferrer">{m.source} ↗</a></div>
                    </div>)}
                  {worldState.activeStageBattles.filter(b=>b.actors?.includes(selectedUnit.unit.id) ||
                    b.targets?.includes(selectedUnit.unit.id)).map(b=>
                    <div key={b.id} className="event-period">当日关联 · {b.label}
                      {[...(b.actors ?? []),...(b.targets ?? [])].filter(id=>id!==selectedUnit.unit.id).map(id=>{
                        const unit = worldState.units.find(u=>u.unit.id===id);
                        return unit?.active && <button key={id} className="related-btn" type="button"
                          onClick={()=>navigate({kind:'unit',id,date:worldState.date})}>{unit.currentName ?? unit.unit.shortLabel}</button>;
                      })}
                    </div>)}
                  {selectedUnit.mission && (
                    <div>
                      <strong>任务：</strong>
                      {selectedUnit.mission}
                    </div>
                  )}
                  {selectedUnit.unit.equipment && (
                    <div>
                      <strong>装备：</strong>
                      {selectedUnit.unit.equipment}
                    </div>
                  )}
                  {selectedUnit.unit.activeUntil<=worldState.date && selectedUnit.unit.historicalNote && (
                    <div style={{ color: '#b7c2d0', marginTop: 2 }}>
                      {selectedUnit.unit.historicalNote}
                    </div>
                  )}
                </div>

                {selectedUnit.subUnits.length > 0 && (
                  <div style={{ marginTop: 7 }}>
                    <div className="stat-label" style={{ marginBottom: 3 }}>
                      下辖编制（{selectedUnit.subUnits.length} 支）
                    </div>
                    <div className="subunit-list">
                      {selectedUnit.subUnits.map((su) => (
                        <div className="subunit-item" key={su.name}>
                          <div className="subunit-head">
                            <span>{su.name}</span>
                            {typeof su.troopsWan === 'number' && (
                              <span className="subunit-troops">约 {formatTroopsWan(su.troopsWan)}</span>
                            )}
                          </div>
                          {su.commander && <div className="subunit-sub">主官：{su.commander}</div>}
                          {su.note && <div className="subunit-note">{su.note}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <SourcesBlock
                  confidence={selectedUnit.unit.confidence}
                  confidenceNote={selectedUnit.unit.activeUntil<=worldState.date ? selectedUnit.unit.confidenceNote : undefined}
                  sources={selectedUnit.unit.activeUntil<=worldState.date || !selectedUnit.unit.resolvedAt && !selectedUnit.unit.factionTransitions?.length ? selectedUnit.unit.sources : []}
                />
              </section>
            )}
            {!selectedUnit && (
              <section className="panel-card">
                <div style={{ color: '#a9b4c2', fontSize: 11, lineHeight: 1.45 }}>
                  当日没有仍在展示期内的部队。可展开上方列表，跳到某支部队的首次展示日。
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </aside>
  );
};

function FormationTree({ formations, date, eventId, history }: {
  history: WorldState['references']['history'];
  formations: FormationRecord[];
  date: string;
  eventId?: string;
}) {
  const [formationHistory, setFormationHistory] = useState(false);
  return (
    <details id={`fm-${eventId ?? 'all'}`} className="sources-details" style={{ marginTop: 6 }}>
      <summary className="sources-summary">
        <span>编制沿革与隶属（{!eventId ? '全部记录' : eventId === 'evt_1949_field_army_reorg' ? '四大野战军主线' : '三大战役剿总/野战军'}）</span>
      </summary>
      <div className="sources-body">
        <label style={{ display: 'block', marginBottom: 6 }}>
          <input type="checkbox" checked={formationHistory} onChange={e => setFormationHistory(e.target.checked)} />
          沿革总览 · {formationHistory ? '显示各期编制' : '当日编制 ' + date}
        </label>
        {(() => {
          const scope = formations.filter((f) =>
            formationHistory || (f.validFrom <= date && date <= f.validUntil)
          ).filter((f) =>
            !eventId ? true : eventId === 'evt_1949_field_army_reorg'
              ? f.factionId === 'cpc'
              : eventId === 'evt_1948_liaoshen'
              ? ['fm_cpc_dongye', 'fm_kmt_ne_hq', 'fm_kmt_ne_fan', 'fm_kmt_ne_liao'].includes(f.id) || f.parentFormationId === 'fm_cpc_dongye'
              : eventId === 'evt_1948_huaihai_stub'
              ? ['fm_cpc_huanye', 'fm_cpc_zhongye', 'fm_kmt_xz_hq', 'fm_kmt_xz_7', 'fm_kmt_xz_12', 'fm_kmt_xz_du'].includes(f.id) || ['fm_cpc_huanye', 'fm_cpc_zhongye'].includes(f.parentFormationId || '')
              : ['fm_cpc_dongye', 'fm_cpc_huabei', 'fm_kmt_nc_hq', 'fm_kmt_nc_tj'].includes(f.id) || f.parentFormationId === 'fm_cpc_dongye'
          );
          const idSet = new Set(scope.map((x) => x.id));
          const byParent = new Map<string, FormationRecord[]>();
          const roots: FormationRecord[] = [];
          for (const item of scope) {
            if (item.parentFormationId && idSet.has(item.parentFormationId)) {
              const arr = byParent.get(item.parentFormationId) || [];
              arr.push(item);
              byParent.set(item.parentFormationId, arr);
            } else {
              roots.push(item);
            }
          }
          const renderNode = (node: FormationRecord, depth: number, isLast: boolean): React.ReactNode => {
            const kids = byParent.get(node.id) || [];
            return (
              <React.Fragment key={node.id}>
                <div style={{ padding: '3px 5px', marginBottom: 3, marginLeft: depth * 12, background: 'rgba(17,22,28,0.65)', border: '1px solid #2b3440', borderRadius: 3, fontSize: 9.3 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                    <strong style={{ color: node.factionId === 'cpc' ? '#f07167' : '#74a9e6' }}>
                      {depth > 0 ? (isLast ? '└─ ' : '├─ ') : ''}{formationHistory ? node.name : formationName(node,date)}
                    </strong>
                    <span style={{ color: '#8ea1b5', whiteSpace: 'nowrap', fontSize: 8.6 }}>{node.validFrom}{formationHistory || date>=node.validUntil ? '–'+node.validUntil : ' 起'}</span>
                  </div>
                  {history.predecessors(node.id,date,formations).map(prior=>
                    <div key={prior.id}>前身 · {formationName(prior,prior.validUntil)}　<a target="_blank" rel="noreferrer" href={history.evidence('army')[1]}>改编依据 ↗</a></div>)}
                  {node.note && (formationHistory || date >= node.validUntil || node.note.includes('待考')) && <div style={{ color: '#cfd8e3', marginTop: 1, fontSize: 8.9 }}>{formationHistory || date >= node.validUntil ? node.note : '当期建制上级待考'}</div>}
                </div>
                {kids.map((k, idx) => renderNode(k, depth + 1, idx === kids.length - 1))}
              </React.Fragment>
            );
          };
          if (!roots.length) return <p>当日暂无相关编制记录，可切换至沿革总览。</p>;
          return roots.map((r, i) => renderNode(r, 0, i === roots.length - 1));
        })()}
      </div>
    </details>
  );
}
