import type { HistoricalEvent, ActiveStageBattle } from '../types/schema';
import { politicalStep } from './life';
import { GUIDES } from './guide';

export function dayActions(event:HistoricalEvent, date:string, battles:ActiveStageBattle[]) {
  const labels = new Set<string>();
  for (const stage of event.childStages ?? []) {
    if (stage.date>date || date>(stage.endDate ?? stage.date)) continue;
    const actions = battles.filter(b=>b.eventId===event.id && b.stageId===stage.id && b.date<=date && b.endDate>=date);
    if (actions.length) actions.forEach(a=>labels.add(a.label));
    else if (stage.actionLabel) labels.add(stage.actionLabel);
  }
  return [...labels];
}

export function eventReading(event: HistoricalEvent, date: string, battles:ActiveStageBattle[] = []) {
  const unfolding = date < (event.id === 'evt_1949_beiping_talks' ? '1949-04-20' : event.endDate ?? event.date);
  const stages = event.childStages?.filter(s=>s.date<=date);
  const active = stages?.filter(s=>date<=(s.endDate ?? s.date)) ?? [];
  const summary = active.map(s => date >= (s.resultDate ?? s.endDate ?? s.date)
    ? s.summary : s.actionLabel).filter(Boolean).join(' · ');
  const step = politicalStep(date);
  const related = ['evt_1945_chongqing_talks','evt_1949_beiping_talks','evt_1949_7th_plenum'].includes(event.id);
  const current = related && step ? step.text : event.patches.policy?.badgeText;
  // Reuse only today's stop. A later stop can describe a result still in the future.
  const stop = GUIDES.find(g=>g.eventId===event.id)?.stops.find(s=>s.date===date);
  const activity = battles.length ? dayActions(event,date,battles).join(' · ') : '';
  const fallback = event.id === 'evt_1949_prc_foundation' && date>=event.date ? event.summary
    : event.id === 'evt_1949_xinjiang_peace' ? '陶峙岳率新疆驻军通电起义。'
    : event.category === 'policy' ? '政策已公布，查看下方的相关地点与出处。'
    : active.length ? ''
    : '事件进行中。完整回顾包含后续进展。';
  return { unfolding, stages, text: !unfolding ? event.summary :
    stop?.text || activity || summary || current || fallback };
}
