const sectors = {
  nianzhuang: ['碾庄', '华东野战军', 'huanye', '黄百韬 · 第7兵团', '7', ['25军','44军','63军','64军','100军']],
  shuangduiji: ['双堆集', '中原野战军', 'zhongye', '黄维 · 第12兵团', '12', ['10军','14军','18军','85军','快速纵队']],
  chenguanzhuang: ['陈官庄', '华东野战军', 'huanye', '杜聿明集团', 'du', ['第2兵团','第13兵团','第16兵团']],
} as const;

export function sectorInfo(id: string) {
  return Object.prototype.hasOwnProperty.call(sectors, id) ? sectors[id as keyof typeof sectors] : undefined;
}

export function SectorDiagram({id, x, y, width, height, select, close}: {
  id: string; width: number; height: number; x: number; y: number; select: (unit:string)=>void; close:()=>void;
}) {
  const info = sectorInfo(id);
  if (!info) return null;
  const [place, attacker, red, defender, blue, groups] = info;
  const step = 280 / groups.length;
  const left = x > width * 0.58 ? 36 : width - 350;
  const top = Math.max(135, Math.min(height - 300, y - 155));
  return <g data-sector={id} fontSize={13} fill="#fff5d8" textAnchor="middle">
    <path d={`M${x+ (left<x?-15:15)} ${y-15} l${left<x?-45:45} -45 L${left < x ? left+314 : left} ${top+95}`} fill="none" stroke="#342d25" strokeWidth={2} strokeDasharray="5 4" pointerEvents="none"/>
    <g transform={`translate(${left} ${top})`} onMouseDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>
      <rect width="314" height="220" rx="9" fill="#142333" fillOpacity=".96" stroke="#f3c76c" strokeWidth="2"/>
      <text x="17" y="25" textAnchor="start" fill="#ffd277" fontWeight="bold" fontSize="15">{place} · 参战关系</text>
      <g cursor="pointer" onClick={close}><rect x="250" width="64" height="36" fill="transparent"/><text x="282" y="24">收起 ×</text></g>
      <path d="M157 73v20m-5 -6 5 6 5 -6" stroke="#ff9475" strokeWidth="2" fill="none"/>
      <text x="189" y="87" fill="#ffa58d" fontSize="11">对阵</text>
      {([attacker, defender]).map((name,i)=>
        <g key={name} cursor="pointer" transform={`translate(49 ${39+i*58})`} onClick={()=>select('hu_huaihai_'+(i?'kmt_'+blue:red))}>
          <rect width="216" height="33" rx="5" fill={i?'#234971':'#792e2c'} stroke={i?'#79bcff':'#ff907c'}/>
          <text x="108" y="22" fontSize={15} fontWeight="bold">{name}　›</text>
        </g>)}
      {groups.map((group,i)=>{
        const cx = 17+step*(i+.5);
        return <g key={group}>
          <path d={`M157 130V143H${cx}V154`} stroke="#8cb9df" fill="none"/>
          <rect x={cx-step/2+2} y="154" width={step-4} height="28" rx="4" fill="#294663"/>
          <text x={cx} y="173" fontSize="12">{group}</text>
        </g>;
      })}
      <text x="157" y="205" fill="#c1d1df" fontSize="12">战役初期编成示意 · 不代表当日兵力或位置</text>
    </g>
  </g>;
}
