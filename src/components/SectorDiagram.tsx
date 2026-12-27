import sectors from '../data/sectorDiagrams.json';

export function sectorInfo(id: string) {
  return Object.prototype.hasOwnProperty.call(sectors, id) ? sectors[id as keyof typeof sectors] : undefined;
}

export function SectorDiagram({id,select}:{id:string;select:(unit:string)=>void}) {
  const info=sectorInfo(id);
  if(!info) return null;
  return <details className="life-notes sector-record" data-sector={id}>
    <summary>{info.place} · 参战关系</summary>
    <button type="button" onClick={()=>select(info.attackerId)}>{info.attacker} ›</button>
    <div>对阵</div>
    <button type="button" onClick={()=>select(info.defenderId)}>{info.defender} ›</button>
    <p>{info.groups.join('、')}</p>
    <small>战役初期编成示意，不代表当日兵力或位置。</small>
  </details>;
}
