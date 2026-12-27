import type { FormationRecord, UnitState } from '../types/schema';

export function activeParent(child: UnitState, candidate?: UnitState) {
  if (!child.active || !candidate?.active || candidate.unit.id === child.unit.id ||
      child.unit.parentUnitId !== candidate.unit.id) return undefined;
  return (child.currentFactionId ?? child.unit.factionId) ===
    (candidate.currentFactionId ?? candidate.unit.factionId) ? candidate : undefined;
}

export function formationParent(child: FormationRecord, records: FormationRecord[], date: string) {
  if (date < child.validFrom || date > child.validUntil) return undefined;
  return records.find(p => p.id === child.parentFormationId && p.id !== child.id &&
    p.factionId === child.factionId && p.validFrom <= date && date <= p.validUntil);
}
