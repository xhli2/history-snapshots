import type { HistoricalEvent } from '../types/schema';
import { politicalStep } from './life';

export function eventReading(event: HistoricalEvent, date: string) {
  const unfolding = date < (event.id === 'evt_1949_beiping_talks' ? '1949-04-20' : event.endDate ?? event.date);
  const stages = event.childStages?.filter(s=>s.date<=date);
  const active = stages?.filter(s=>date<=(s.endDate ?? s.date)) ?? [];
  const summary = active.map(s => date >= (s.resultDate ?? s.endDate ?? s.date)
    ? s.summary : s.actionLabel).filter(Boolean).join(' · ');
  const step = politicalStep(date);
  const related = ['evt_1945_chongqing_talks','evt_1949_beiping_talks','evt_1949_7th_plenum'].includes(event.id);
  const current = related && step ? step.text : event.patches.policy?.badgeText;
  return { unfolding, stages, text: !unfolding ? event.summary :
    summary || current || '事件进行中。完整回顾包含后续进展。' };
}
