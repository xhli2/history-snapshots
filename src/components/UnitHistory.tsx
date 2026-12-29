import {dataset} from '../data';
import type { Destination } from '../engine/navigation';
import { campaignsAt, displayDate, lineage, nameAt, unitTimeline, linkedRecords, records } from '../engine/unitHistory';
import type { MilitaryUnit, UnitState } from '../types/schema';

function eventLabel(event:{id:string;title:string},day:string){
  return event.id==='evt_1951_tibet_peace' && day<'1951-05-23'?'在京谈判':event.title;
}

type Props = { date:string; navigate:(dest:Destination)=>void };

export function PersonUnits({id,date,navigate}: Props & {id:string}) {
  const links = linkedRecords(id).filter(r=>r.unit.activeFrom<=date);
  if (!links.length) return null;
  return <div className="record-links">
    <h4>关联部队 · 按地图记录排序</h4>
    {links.map(({unit,people})=>{
      const campaigns=campaignsAt(unit.id,date);
      const day = displayDate(unit,date);
      return <button key={unit.id} onClick={()=>navigate({kind:'unit',id:unit.id,date:day})}>
        <small>{day===date ? '当日显示 · ' : ''}{unit.activeFrom} · {people.find(p=>p.person.id===id)?.listed ? '指挥名单' : '人物关联'}</small>
        {nameAt(unit,day)}
        {!!campaigns.length && <small>{campaigns.map(c=>eventLabel(c.event,date)).join('、')}</small>}
      </button>;
    })}
  </div>;
}

export function UnitHistory({state,date,navigate}: Props & {state:UnitState}) {
  const {unit} = state;
  const record = records.get(unit.id);
  if (!record) return null;
  const timeline=unitTimeline(unit,date);
  const links = lineage(unit).filter(l=>l.unit.activeFrom<=date);
  const campaigns=campaignsAt(unit.id,date);
  const context=unit.id==='tb_cpc_18jun'?dataset.events.filter(e=>
    e.date<=date && !campaigns.some(c=>c.event.id===e.id) && ['evt_1950_tibet_prep','evt_1950_chamdo','evt_1951_tibet_peace'].includes(e.id)
  ):[];
  function jump(other:MilitaryUnit) {
    navigate({kind:'unit',id:other.id,date:displayDate(other,date)});
  }
  return <div className="record-links">
    {timeline.length>1 && <details key={unit.id} className="story">
      <summary>番号与阵营记录 · {timeline.length} 个时间点</summary>
      <p>按地图记录起点和变更日排列。相关部队分期展示，日期不一定是改编日。</p>
      {timeline.map((t,i)=><button key={t.id+t.day} onClick={()=>navigate({kind:'unit',id:t.id,date:t.day})}>
        {t.day} · {t.name}{t.side ? ' · 阵营变更' : timeline[i-1]?.name===t.name ? ' · 另一阶段记录' : ''}
      </button>)}
    </details>}
    <h4>指挥与关联人物</h4>
    <p>{unit.commander ?? '该部队的直接指挥人员待核实'}</p>
    {record.people.map(({person,listed})=>{
      const role = person.roles?.find(r=>r.from<=date && date<=r.to);
      return <button key={person.id} onClick={()=>navigate({kind:'person',id:person.id,date})}>
        {person.name}{!listed && ' · 其他关联人物'}
        {role && <small>当日职务 · {role.title}</small>}
      </button>;
    })}
    {!state.active && <button onClick={()=>jump(unit)}>返回这支部队的展示期</button>}
    {context.length>0 && <>
      <h4>进藏相关事件</h4>
      <p>按历史进程关联，谈判与签约不表示部队参会。</p>
      {context.map(e=><button key={e.id} onClick={()=>navigate({kind:'event',id:e.id,date:e.date})}>
        {e.date} · {eventLabel(e,date)}
      </button>)}
    </>}
    {(campaigns.length>0 || !context.length) && <h4>{unit.id==='tb_cpc_18jun'?'关联进程':'关联战役'} · {campaigns.length}</h4>}
    {!campaigns.length && !context.length && <p>尚无明确绑定的战役记录。</p>}
    {campaigns.map(({event,stages,orders})=>{
      const start = stages[0]?.date ?? event.date;
      const active = date>=event.date && date<=(event.endDate ?? event.date);
      return <div key={event.id}>
        <button className={active?'record-active':''} onClick={()=>navigate({kind:'event',id:event.id,date:active?date:start})}>
          <small>{event.date} · {event.id==='evt_1951_tibet_peace'?'查看和平进程':active?'战役进行中':'查看战役'}</small>
          {eventLabel(event,date)}
          {orders.length>0 && <small>战斗序列 · {[...new Set(orders.map(o=>o.role))].join('、')}</small>}
        </button>
        {stages.map(stage=><button className="stage-link" key={stage.id}
          onClick={()=>navigate({kind:'event',id:event.id,date:stage.date})}>
          {stage.date}　{date>=(stage.resultDate??stage.endDate??stage.date) ? stage.title : stage.actionLabel ?? '行动进行中'}
        </button>)}
      </div>;
    })}
    {!!links.length && <>
      <h4>编制沿革与关联记录</h4>
      <p>日期为地图展示期，改编时间以说明为准。</p>
      {links.map(({unit:other,label,note})=><button key={other.id} onClick={()=>jump(other)}>
        <small>{label} · {other.activeFrom}{other.activeUntil<=date?' 至 '+other.activeUntil:' 起'}</small>
        {nameAt(other,displayDate(other,date))}
        {note && other.activeUntil<=date && <small>{note}</small>}
      </button>)}
    </>}
  </div>;
}
