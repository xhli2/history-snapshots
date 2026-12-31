import {shortEvent} from '../engine/concurrent';
import { chronological } from '../engine/chronology';
import { timelineWindow,ticks,type RangeMode } from '../engine/timelineWindow';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { EventCategory, ForceBalancePoint, HistoricalEvent } from '../types/schema';
import { addDays, daysBetween, parseDateUTC } from '../engine/timelineEngine';

interface TimelineBarProps {
  startDate: string;
  endDate: string;
  currentDate: string;
  onMilestone:(event:HistoricalEvent)=>void;
  onPreview:(date:string|null)=>void;
  onPause:()=>void;
  onChangeDate: (date: string) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  speed: number;
  onChangeSpeed: (speed: number) => void;
  milestones: HistoricalEvent[];
  categoryFilter: EventCategory | 'all';
  focusedCampaign: HistoricalEvent | null;
  onExitCampaign: () => void;
  forceBalance: ForceBalancePoint[];
  smartPacing?: boolean;
  onToggleSmartPacing?: () => void;
  smartPacingLabel?: string;
  stageToast?: string | null;
}

const SPEED_OPTIONS = [0.5, 1, 2, 5, 10];

// Core priority milestones preserved first when horizontal spacing is tight
const CORE_MILESTONE_IDS = new Set([
  'evt_1945_chongqing_talks',
  'evt_1946_armistice',
  'evt_1946_siping_2',
  'evt_1947_dabieshan_leap',
  'evt_1948_liaoshen',
  'evt_1948_huaihai_stub',
  'evt_1948_pingjin',
  'evt_1949_crossing',
  'evt_1949_cppcc_founding',
  'evt_1950_hainan',
  'evt_1950_chamdo',
  'evt_1951_tibet_peace',
]);

function interpolateForceBalance(
  dateStr: string,
  points: ForceBalancePoint[]
): { kmtWan: number; cpcWan: number; kmtPct: number; cpcPct: number; note?: string } {
  if (!points || points.length === 0) {
    return { kmtWan: 0, cpcWan: 0, kmtPct: 50, cpcPct: 50 };
  }
  const sorted = chronological(points);
  const tMs = parseDateUTC(dateStr);
  const firstMs = parseDateUTC(sorted[0].date);
  const lastMs = parseDateUTC(sorted[sorted.length - 1].date);

  let kmtWan = sorted[0].kmtWan;
  let cpcWan = sorted[0].cpcWan;
  let note = sorted[0].note;

  if (tMs <= firstMs) {
    kmtWan = sorted[0].kmtWan;
    cpcWan = sorted[0].cpcWan;
    note = sorted[0].note;
  } else if (tMs >= lastMs) {
    const last = sorted[sorted.length - 1];
    kmtWan = last.kmtWan;
    cpcWan = last.cpcWan;
    note = last.note;
  } else {
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      const aMs = parseDateUTC(a.date);
      const bMs = parseDateUTC(b.date);
      if (tMs >= aMs && tMs <= bMs) {
        const ratio = (tMs - aMs) / Math.max(1, bMs - aMs);
        kmtWan = Math.round(a.kmtWan + (b.kmtWan - a.kmtWan) * ratio);
        cpcWan = Math.round(a.cpcWan + (b.cpcWan - a.cpcWan) * ratio);
        note = ratio < 0.5 ? a.note : b.note;
        break;
      }
    }
  }

  const total = Math.max(1, kmtWan + cpcWan);
  const cpcPct = Number(((cpcWan / total) * 100).toFixed(1));
  const kmtPct = Number((100 - cpcPct).toFixed(1));
  return { kmtWan, cpcWan, kmtPct, cpcPct, note };
}

type ScrubProps = Pick<TimelineBarProps,'startDate'|'onChangeDate'|'onPreview'|'onPause'> & {day:number; max:number};

function Scrubber({startDate,onChangeDate,onPreview,onPause,day,max}:ScrubProps) {
  const [draft,setDraft]=useState<number|null>(null);
  const pointer=useRef<number|null>(null);
  const pending=useRef<number|null>(null);
  const next=useRef<number|null>(null);
  const cancel=()=>{
    if(next.current!==null) window.clearTimeout(next.current);
    next.current=null;
  };
  useEffect(()=>cancel,[]);
  function finish(commit:boolean){
    if(pointer.current===null) return;
    pointer.current=null;
    cancel();
    const value=pending.current;
    pending.current=null;
    setDraft(null);
    onPreview(null);
    if(commit && value!==null) onChangeDate(addDays(startDate,value));
  }
  const date=addDays(startDate,draft??day);
  return <div className="scrub-track">
    {draft!==null && <output>地图预览 · {date}</output>}
    <input type="range" className="scrubber-input" min={0} max={max}
      value={draft??day} aria-label="历史时间轴滑块" aria-valuetext={date}
      onPointerDown={e=>{
        if(e.button!==0 || pointer.current!==null) return;
        pointer.current=e.pointerId;
        if(e.currentTarget.hasPointerCapture(e.pointerId)===false && e.isTrusted)
          e.currentTarget.setPointerCapture(e.pointerId);
        onPause();
      }}
      onChange={e=>{
        const value=Number(e.target.value);
        if(pointer.current===null) {onChangeDate(addDays(startDate,value));return;}
        pending.current=value;
        setDraft(value);
        if(next.current===null) next.current=window.setTimeout(()=>{
          next.current=null;
          if(pending.current!==null) onPreview(addDays(startDate,pending.current));
        },80);
      }}
      onPointerUp={e=>{if(pointer.current===e.pointerId) finish(true)}}
      onPointerCancel={()=>finish(false)} onLostPointerCapture={()=>finish(true)}
      onBlur={()=>finish(true)} onKeyDown={e=>{if(e.key==='Escape') finish(false)}}
    />
  </div>;
}

export const TimelineBar: React.FC<TimelineBarProps> = ({
  startDate,
  endDate,
  currentDate,
  onChangeDate,onMilestone,onPreview,onPause,
  isPlaying,
  onTogglePlay,
  speed,
  onChangeSpeed,
  milestones,
  categoryFilter,
  focusedCampaign,
  onExitCampaign,
  forceBalance,
  smartPacing = false,
  onToggleSmartPacing,
  smartPacingLabel,
  stageToast,
}) => {
  const [hoverBalance, setHoverBalance] = useState(false);
  const [range,setRange]=useState<RangeMode>('all');
  const {from,to}=timelineWindow(startDate,endDate,currentDate,range);
  const totalDays = Math.max(0, daysBetween(from,to));
  const currentDay = Math.max(0, Math.min(totalDays, daysBetween(from, currentDate)));

  const fb = useMemo(
    () => interpolateForceBalance(currentDate, forceBalance),
    [currentDate, forceBalance]
  );

  const pinsRef = useRef<HTMLDivElement | null>(null);
  const [trackWidth, setTrackWidth] = useState(1000);

  useEffect(() => {
    const el = pinsRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (w && w > 120) setTrackWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layoutMilestones = useMemo(() => {
    const minGapPx = trackWidth < 520 ? 105 : trackWidth < 900 ? 86 : 72;
    const visible=milestones.filter(m=>m.date>=from && m.date<=to);
    const items = visible
      .map((m) => {
        const d = Math.max(0, Math.min(totalDays, daysBetween(from, m.date)));
        const pct = (d / Math.max(1,totalDays)) * 100;
        const px = (pct / 100) * trackWidth;
        const prio = CORE_MILESTONE_IDS.has(m.id) ? 1 : 0;
        return { m, pct, px, prio };
      })
      .sort((a, b) => b.prio - a.prio || a.px - b.px);

    const occupied: number[] = [];
    const showSet = new Set<string>();
    for (const it of items) {
      if (occupied.every((x) => Math.abs(x - it.px) >= minGapPx)) {
        showSet.add(it.m.id);
        occupied.push(it.px);
      }
    }
    return visible.map((m) => {
      const d = Math.max(0, Math.min(totalDays, daysBetween(from, m.date)));
      const pct = (d / Math.max(1,totalDays)) * 100;
      return { m, pct, showLabel: showSet.has(m.id) };
    });
  }, [milestones, from, to, totalDays, trackWidth]);

  return (
    <footer className={`timeline-bar ${focusedCampaign ? 'timeline-zoomed-hint' : ''}`}>
      <div className="timeline-controls">
        <button
          type="button"
          className={`pixel-btn ${isPlaying ? 'active' : 'primary'}`}
          onClick={onTogglePlay}
        >
          {isPlaying ? '⏸ 暂停' : '▶ 播放'}
        </button>
        <button
          type="button"
          className="pixel-btn"
          onClick={() => onChangeDate(startDate)}
          title="回到起点 1945-08-01"
        >
          ↺ 重置
        </button>
        <select
          className="speed-select"
          value={speed}
          onChange={(e) => onChangeSpeed(Number(e.target.value))}
          aria-label="播放速度"
        >
          {SPEED_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}x
            </option>
          ))}
        </select>
        {onToggleSmartPacing && (
          <button
            type="button"
            className={`pixel-btn ${smartPacing ? 'active' : ''}`}
            onClick={onToggleSmartPacing}
            title="重点战役与指定进程慢放，事件期间和起止前后四天常速，空档快进"
            style={{ fontSize: 10, padding: '2px 6px' }}
          >
            智能节奏
          </button>
        )}
        {isPlaying && smartPacing && smartPacingLabel && (
          <span className="pacing-status" style={{ fontSize: 10, color: smartPacingLabel.includes('慢放') ? '#ff9e7d' : smartPacingLabel.includes('快进') ? '#8fd3ff' : '#d8c38c', whiteSpace: 'nowrap' }}>
            {smartPacingLabel}
          </span>
        )}
        {stageToast && (
          <span className="stage-toast" title={stageToast} style={{ maxWidth: "38vw", overflow: "hidden", textOverflow: "ellipsis", fontSize: 10, color: '#f4c95d', background: 'rgba(17,22,28,0.9)', border: '1px solid #e6b84c', borderRadius: 3, padding: '1px 6px', whiteSpace: 'nowrap' }}>
            <span>节点 · {stageToast.slice(13)}</span>
          </span>
        )}
        {focusedCampaign && (
          <button
            type="button"
            className="pixel-btn active timeline-national"
            onClick={onExitCampaign}
            title="回到全国视角（时间轴始终连续可拖）"
          >
            ↩ 全国
          </button>
        )}
      </div>

      <div className="scrubber-wrap">
        <div
          className="force-balance-row"
          onMouseEnter={() => setHoverBalance(true)}
          onMouseLeave={() => setHoverBalance(false)}
          aria-label="全国兵力态势（估算口径）"
        >
          <div className="time-range" onMouseEnter={()=>setHoverBalance(false)}>
            <button disabled={from===startDate} aria-label="上一时段" onClick={()=>onChangeDate(addDays(from,-1))}>‹</button>
            <select value={range} aria-label="时间轴范围" onChange={e=>setRange(e.target.value as RangeMode)}>
              <option value="all">全程</option>
              <option value="year">当年</option>
              <option value="month">当月</option>
            </select>
            <button disabled={to===endDate} aria-label="下一时段" onClick={()=>onChangeDate(addDays(to,1))}>›</button>
          </div>
          <span className="fb-label">全国兵力态势</span>
          <div className="fb-track">
            <div className="fb-fill-cpc" style={{ width: `${fb.cpcPct}%` }} />
            <div className="fb-fill-kmt" style={{ width: `${fb.kmtPct}%` }} />
            <div className="fb-mid-mark" />
          </div>
          <span className="fb-numbers">
            <em className="fb-cpc-txt">共约{fb.cpcWan}万</em> / <em className="fb-kmt-txt">国约{fb.kmtWan}万</em>
          </span>
          {hoverBalance && (
            <div className="fb-tooltip">
              <strong>{currentDate.slice(0, 7)} 全国兵力估算口径</strong>
              <div>
                中共武装约 {fb.cpcWan} 万（{fb.cpcPct}%） · 国民党军约 {fb.kmtWan} 万（{fb.kmtPct}%）
              </div>
              {fb.note && <div className="fb-note">{fb.note}</div>}
              <div className="fb-note">注：基于历史阶段总量节点线性插值，仅供教学参考。</div>
            </div>
          )}
        </div>

        <div className="scrubber-pins" ref={pinsRef}>
          {layoutMilestones.map((item) => {
            const { m, pct, showLabel } = item;
            const matchesFilter = categoryFilter === 'all' || m.category === categoryFilter;
            return showLabel ? (
              <button
                key={m.id}
                type="button"
                className={`milestone-pin ${matchesFilter ? 'pin-match' : 'pin-dim'}`}
                style={{ left: `clamp(32px, ${pct}%, calc(100% - 32px))`, zIndex: CORE_MILESTONE_IDS.has(m.id) ? 3 : 2 }}
                onClick={() => onMilestone(m)}
                title={`${m.date} · ${m.title}`}
              >
                {shortEvent(m,currentDate,true)}
              </button>
            ) : (
              <button
                key={m.id}
                type="button"
                aria-label={`${m.date} · ${m.title}`}
                className={`milestone-pin-dot ${matchesFilter ? 'pin-match' : 'pin-dim'}`}
                style={{
                  position: 'absolute',
                  left: `${pct}%`,
                  bottom: 0,
                  transform: 'translateX(-50%)',
                  width: 6,
                  height: 6,
                  padding: 0,
                  borderRadius: '50%',
                  border: '1px solid #12171d',
                  background: matchesFilter ? '#e6b84c' : '#586675',
                  cursor: 'pointer',
                  opacity: matchesFilter ? 0.85 : 0.35,
                  zIndex: 1,
                }}
                onClick={() => onMilestone(m)}
                title={`${m.date} · ${m.title}`}
              />
            );
          })}
        </div>

        <Scrubber startDate={from} day={currentDay} max={totalDays} onPreview={onPreview} onPause={onPause} onChangeDate={onChangeDate}/>

        <div className="scrubber-ticks">
          {ticks(from,to).map(day=><span key={day}>{range==='month'?day.slice(5):day.slice(0,7)}</span>)}
        </div>
      </div>
    </footer>
  );
};
