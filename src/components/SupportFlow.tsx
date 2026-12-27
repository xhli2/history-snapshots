import React from 'react';
import { rearAreas, railwayEntry, totals } from '../engine/support';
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

export function SupportRecord({date,visit}:{date:string;visit:()=>void}):React.ReactElement {
  return <div className="support-record">
    <strong>淮海支前 · 战役总计</strong>
    {date>=totals.date ? <>
      <p>据不完全统计，战役累计出动支前民工约 543 万人、大小车 88 万余辆、担架约 20.6 万副。按全战役统计，不拆每日。</p>
      <a href="https://dajs.gov.cn/art/2020/4/13/art_120_10020.html" target="_blank" rel="noreferrer">江苏省档案馆 · 支前统计 ↗</a>
    </> : <p>支前队伍前送物资、后送伤员。全战役合计在战役结束后显示。</p>}
    {date>=railwayEntry.date && <button className="related-btn" onClick={visit}>11 月 16 日 · 宿县与津浦线 ↗</button>}
  </div>;
}
