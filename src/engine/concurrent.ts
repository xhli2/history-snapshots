import type {ActiveStageBattle,HistoricalEvent} from '../types/schema';

// Group only explicit relationships. Missing or filtered parents never create a visible record.
export function groupEvents(events:HistoricalEvent[],day:string,focus?:string|null){
  const byId=new Map(events.map(e=>[e.id,e]));
  const groups=new Map<string,HistoricalEvent[]>();
  const groupId=new Map<string,string>();
  function score(e:HistoricalEvent){
    return e.id===focus?100:e.date===day?30:e.childStages?.some(s=>s.date===day)?20:e.milestone?10:0;
  }
  for(const event of events){
    let root=event;
    const seen=new Set<string>();
    while(root.parentEventId && !seen.has(root.id)){
      seen.add(root.id);
      const parent=byId.get(root.parentEventId);
      if(!parent)break;
      root=parent;
    }
    groupId.set(event.id,root.id);
    const list=groups.get(root.id)??[];
    list.push(event);
    groups.set(root.id,list);
  }
  const order=(a:HistoricalEvent,b:HistoricalEvent)=>score(b)-score(a)||b.date.localeCompare(a.date)||a.id.localeCompare(b.id);
  const ranked=[...groups.values()].map(list=>list.sort(order)).sort((a,b)=>order(a[0],b[0]));
  return {ranked,groupId};
}

// Budget only the animated accents. The map still renders every underlying action.
export function actionQueue(events:HistoricalEvent[],actions:ActiveStageBattle[],day:string,
  focus:string|undefined,visible:(b:ActiveStageBattle)=>boolean){
  const {ranked,groupId}=groupEvents(events,day,focus);
  const priority=new Map(ranked.flat().map((e,i)=>[e.id,i]));
  const sorted=actions.filter(visible).sort((a,b)=>
    Number(b.eventId===focus)-Number(a.eventId===focus)||
    Number(b.date===day)-Number(a.date===day)||
    (priority.get(a.eventId)??Infinity)-(priority.get(b.eventId)??Infinity)||
    a.id.localeCompare(b.id));
  const chosen=new Set<string>();
  const emphasis=new Map<string,number>();
  for(const action of sorted){
    const group=groupId.get(action.eventId)??action.eventId;
    if(chosen.has(group))continue;
    chosen.add(group);
    emphasis.set(action.id,chosen.size);
    if(chosen.size===3)break;
  }
  return emphasis;
}

const processNames:Record<string,string>={
  evt_1946_suzhong:'苏中战役',evt_1946_changchun_lib1:'长春战事',
  evt_1947_shijiazhuang:'清风店与石家庄战事',evt_1947_central_shaanbei:'中共中央转战陕北',
  evt_1948_yichuan:'宜川战役',evt_1948_zhengzhou_kaifeng:'郑州与开封战事',
  evt_1948_siping_4:'四战四平',evt_1949_taiyuan:'太原总攻',
  evt_1949_xinjiang_peace:'新疆军政通电',evt_1949_changsha_peace:'长沙局势',
  evt_1949_fuzhou:'福州战役',evt_1949_southwest:'西南战事',
  evt_1949_northwest:'西北战事',evt_1950_zhoushan:'舟山群岛局势',
  evt_1951_tibet_peace:'西藏和平进程'
};
export function shortEvent(e:HistoricalEvent,day:string,brief=false){
  if(e.endDate && day<e.endDate)return processNames[e.id]??(brief && e.milestoneLabel||e.title.split(/[（(]/)[0]);
  return brief && e.milestoneLabel||e.title;
}
