import type {
  GarrisonRecord,
  HistoricalEvent,
  HqTimeline,
} from '../types/schema';

export type ChronicleKind =
  | 'campaign'
  | 'conference'
  | 'policy'
  | 'garrison'
  | 'hq'
  | 'flip';

export interface CityChronicleEntry {
  id: string;
  date: string;
  kind: ChronicleKind;
  kindLabel: string;
  dotColor: string;
  title: string;
  subtitle?: string;
  eventId?: string;
}

const KIND_META: Record<ChronicleKind, { label: string; color: string }> = {
  campaign: { label: '战役', color: '#d96255' },
  conference: { label: '会议', color: '#f4c95d' },
  policy: { label: '政策', color: '#a78bfa' },
  garrison: { label: '驻防', color: '#68a0d4' },
  hq: { label: '中枢', color: '#7dd3a8' },
  flip: { label: '易手', color: '#f09b4a' },
};

function eventTouchesRegion(evt: HistoricalEvent, regionId: string): boolean {
  if (evt.regionIds?.includes(regionId)) return true;
  if (evt.patches.regionUpdates?.some((d) => d.regionId === regionId)) return true;
  if (evt.patches.policy?.affectedRegionIds?.includes(regionId)) return true;
  if (evt.patches.encirclement?.regionId === regionId) return true;
  if (
    evt.patches.characterMove &&
    (evt.patches.characterMove.fromRegionId === regionId ||
      evt.patches.characterMove.toRegionId === regionId)
  ) {
    return true;
  }
  if (
    evt.patches.militaryMove &&
    (evt.patches.militaryMove.fromRegionId === regionId ||
      evt.patches.militaryMove.toRegionId === regionId)
  ) {
    return true;
  }
  if (evt.childStages?.some((st) => st.regionId === regionId)) return true;
  return false;
}

export function buildCityChronicle(
  regionId: string,
  allEvents: HistoricalEvent[],
  garrisons: GarrisonRecord[] = [],
  hqTimelines: HqTimeline[] = []
): CityChronicleEntry[] {
  if (!regionId) return [];
  const raw: CityChronicleEntry[] = [];

  for (const evt of allEvents) {
    if (!eventTouchesRegion(evt, regionId)) continue;

    // Include stage-specific entries when a multi-stage campaign targets this region
    const matchingStages = (evt.childStages || []).filter((st) => st.regionId === regionId);
    if (matchingStages.length > 0) {
      for (const st of matchingStages) {
        raw.push({
          id: `st_${evt.id}_${st.id}`,
          date: st.date,
          kind: 'campaign',
          kindLabel: KIND_META.campaign.label,
          dotColor: KIND_META.campaign.color,
          title: st.title,
          subtitle: evt.title,
          eventId: evt.id,
        });
      }
    } else {
      const kind: ChronicleKind =
        evt.category === 'conference'
          ? 'conference'
          : evt.category === 'policy'
            ? 'policy'
            : evt.patches.regionUpdates?.some(
                  (d) => d.regionId === regionId && (d.pointOwner || d.surfaceOwner)
                )
              ? 'flip'
              : 'campaign';
      raw.push({
        id: `evt_${evt.id}`,
        date: evt.date,
        kind,
        kindLabel: KIND_META[kind].label,
        dotColor: KIND_META[kind].color,
        title: evt.title,
        eventId: evt.id,
      });
    }

    // Add explicit region-flip label if distinct and not covered above
    const flipDelta = evt.patches.regionUpdates?.find(
      (d) => d.regionId === regionId && d.label && (d.pointOwner || d.surfaceOwner)
    );
    if (flipDelta && matchingStages.length === 0 && flipDelta.label && flipDelta.label !== evt.title) {
      raw.push({
        id: `flip_${evt.id}_${regionId}`,
        date: evt.endDate || evt.date,
        kind: 'flip',
        kindLabel: KIND_META.flip.label,
        dotColor: KIND_META.flip.color,
        title: flipDelta.label,
        eventId: evt.id,
      });
    }
  }

  for (const g of garrisons) {
    if (g.regionId !== regionId) continue;
    raw.push({
      id: `gar_${g.id}`,
      date: g.from,
      kind: 'garrison',
      kindLabel: KIND_META.garrison.label,
      dotColor: KIND_META.garrison.color,
      title: `驻防：${g.unitName}`,
      subtitle: g.leaders.length > 0 ? `主要领导：${g.leaders.join('、')}` : undefined,
    });
  }

  for (const hq of hqTimelines) {
    for (let i = 0; i < hq.stages.length; i++) {
      const st = hq.stages[i];
      if (st.regionId !== regionId) continue;
      raw.push({
        id: `hq_${hq.id}_${i}`,
        date: st.from,
        kind: 'hq',
        kindLabel: KIND_META.hq.label,
        dotColor: KIND_META.hq.color,
        title: `${hq.shortLabel}驻留：${st.locationLabel}`,
        subtitle: st.leaderLabel,
      });
    }
  }

  // Deduplicate by date + normalized title
  const seen = new Set<string>();
  const deduped: CityChronicleEntry[] = [];
  for (const item of raw) {
    const key = `${item.date}|${item.title.trim()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }

  // Sort chronologically ascending
  deduped.sort((a, b) => {
    const d = a.date.localeCompare(b.date);
    if (d !== 0) return d;
    return a.title.localeCompare(b.title);
  });

  return deduped;
}
