import { rearAreas, railwayEntry } from '../engine/support';
import type { SupportPlan } from '../engine/life';

export function SupportFlow({plan,playing,date,open,setOpen,visit}: {
  plan:SupportPlan;playing:boolean;date:string;open:boolean;setOpen:(value:boolean)=>void;visit:()=>void;
}) {
  return <aside className="support-flow" aria-label="支前运输">
    <button type="button" className="related-btn" onClick={()=>setOpen(!open)} aria-expanded={open}>
      {open?'收起':'查看'} · {plan.title}
    </button>
    {open && <>
      <svg viewBox="0 0 242 82" role="img" aria-label={plan.outbound+'送往前线，'+plan.inbound+'送往后方'}>
        <g fill="#f1e6c9" fontSize="12" textAnchor="middle">
          <text x="21" y="44">后方</text><text x="221" y="44">前线</text>
          <text x="121" y="15">{plan.outbound} →</text>
          <text x="121" y="76">← {plan.inbound}</text>
        </g>
        {['#ffc969','#84e4cf'].map((color,i)=><g key={i} transform={i?'translate(242 82) rotate(180)':undefined}>
          <path d="M43 26H198" stroke={color} strokeOpacity=".35" fill="none"/>
          <path d="M43 26H198" stroke={color} strokeWidth="3" strokeDasharray="6 10"
            className="support-run" style={{animationDuration:playing?'1.8s':'8s'}}/>
          <path d="M192 21L200 26L192 31Z" fill={color}/>
        </g>)}
      </svg>
      <div className="rail-history"><div>运输任务示意，线路和速度不代表实际行程。</div>
        <a href={plan.source} target="_blank" rel="noreferrer">运输分工 ↗</a>
        {rearAreas.map(area=><a key={area.name} href={area.source} target="_blank" rel="noreferrer"> {area.name}资料 ↗</a>)}
        {date>=railwayEntry.date && <button type="button" className="related-btn" onClick={visit}>11 月 16 日 · 宿县与津浦线 ↗</button>}
      </div>
    </>}
  </aside>
}
