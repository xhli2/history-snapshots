import type { Destination } from '../engine/navigation';
import { displayDate, lineage, linkedRecords, records } from '../engine/unitHistory';
import type { MilitaryUnit, UnitState } from '../types/schema';

type Props = { date:string; navigate:(dest:Destination)=>void };

export function PersonUnits({id,date,navigate}: Props & {id:string}) {
  const links = linkedRecords(id).filter(r=>r.unit.activeFrom<=date);
  if (!links.length) return null;
  return <div className="record-links">
    <h4>关联部队 · 按地图记录排序</h4>
    {links.map(({unit,people,campaigns})=>{
      const day = displayDate(unit,date);
      return <button key={unit.id} onClick={()=>navigate({kind:'unit',id:unit.id,date:day})}>
        <small>{day===date ? '当日显示 · ' : ''}{unit.activeFrom} · {people.find(p=>p.person.id===id)?.listed ? '指挥名单' : '人物关联'}</small>
        {unit.shortLabel}
        {!!campaigns.length && <small>{campaigns.filter(c=>c.event.date<=date).map(c=>c.event.title).join('、')}</small>}
      </button>;
    })}
  </div>;
}

export function UnitHistory({state,date,navigate}: Props & {state:UnitState}) {
  const {unit} = state;
  const record = records.get(unit.id);
  if (!record) return null;
  const links = lineage(unit).filter(l=>l.unit.activeFrom<=date);
  const campaigns=record.campaigns.filter(c=>c.event.date<=date && (!c.stages.length || c.stages.some(st=>st.date<=date)));
  function jump(other:MilitaryUnit) {
    navigate({kind:'unit',id:other.id,date:displayDate(other,date)});
  }
  return <div className="record-links">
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
    <h4>关联战役 · {campaigns.length}</h4>
    {!campaigns.length && <p>尚无明确绑定的战役记录。</p>}
    {campaigns.map(({event,stages,orders})=>{
      const start = stages[0]?.date ?? event.date;
      const active = date>=event.date && date<=(event.endDate ?? event.date);
      return <div key={event.id}>
        <button className={active?'record-active':''} onClick={()=>navigate({kind:'event',id:event.id,date:active?date:start})}>
          <small>{event.date} · {active?'战役进行中':'查看战役'}</small>
          {event.title}
          {date>=(event.endDate??event.date) && orders.length>0 && <small>战斗序列 · {[...new Set(orders.map(o=>o.role))].join('、')}</small>}
        </button>
        {stages.filter(stage=>stage.date<=date).map(stage=><button className="stage-link" key={stage.id}
          onClick={()=>navigate({kind:'event',id:event.id,date:stage.date})}>
          {stage.date}　{date>=(stage.resultDate??stage.endDate??stage.date) ? stage.title : stage.actionLabel ?? '行动进行中'}
        </button>)}
      </div>;
    })}
    {!!links.length && <>
      <h4>编制沿革与关联记录</h4>
      <p>日期为地图展示期，改编时间以说明为准。</p>
      {links.map(({unit:other,label,note})=><button key={other.id} onClick={()=>jump(other)}>
        <small>{label} · {other.activeFrom} 至 {other.activeUntil}</small>
        {other.shortLabel}
        {note && <small>{note}</small>}
      </button>)}
    </>}
  </div>;
}
