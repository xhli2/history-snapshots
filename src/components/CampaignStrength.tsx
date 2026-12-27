import React from 'react';
import { Reading } from './Story';
import type { CampaignSnapshot, HistoricalEvent } from '../types/schema';
import './CampaignStrength.css';

type Props = { event: HistoricalEvent; date: string; snapshots: CampaignSnapshot[] };

export function CampaignStrength({event, date, snapshots}: Props) {
  const review = React.useContext(Reading).reviewId === event.id;
  const record = snapshots.find(s => s.eventId === event.id && s.phase === 'post');
  if (!record || date < event.date) return null;
  if (!review && (date < record.date || date < (event.endDate ?? event.date))) {
    return <small className="strength-note">双方兵力 · 战役结束后查看统计口径</small>;
  }
  const {comparison, confidence} = record;
  const red = record.cpc.engagedWan;
  const blue = record.kmt.engagedWan;
  if (!comparison || !red || !blue || confidence === 'disputed') {
    const pre=snapshots.find(s=>s.eventId===event.id && s.phase==='pre');
    if(pre?.cpc.engagedWan && pre.kmt.engagedWan){
      return <small className="strength-note">战前估算 · {pre.strengthBasis} 详见兵力快照。</small>;
    }
    return <small className="strength-note">双方兵力 · 暂缺可靠统计（同一口径）</small>;
  }
  const estimate = confidence === 'estimated';
  const prefix = estimate ? '约' : '';
  const winner = comparison.smallerWinner;
  const smaller = winner === 'cpc' ? red : blue;
  const larger = winner === 'cpc' ? blue : red;
  return <section className="campaign-strength" aria-label="双方兵力">
    <div><span>解放军 {prefix}{red} 万</span><span>国民党军 {prefix}{blue} 万</span></div>
    <div className={estimate ? 'strength-estimate' : ''} aria-hidden="true">
      <i style={{flex:red}}/><i style={{flex:blue}}/>
    </div>
    {winner && larger >= 1.2 * smaller && <b>以少胜多 · 胜方与对方约 1 ∶ {(larger / smaller).toFixed(1)}</b>}
    <p>{comparison.scope} {record.sources.filter(s => s.url === comparison.source || (comparison.scopeSource && s.url === comparison.scopeSource)).map(s =>
      <a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.url === comparison.source ? '兵力出处' : '范围说明'} ↗</a>)}</p>
  </section>;
}
