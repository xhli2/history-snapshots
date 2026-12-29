import { GUIDES } from './guide';
import { currentEra } from '../data';

export type Kind = 'event' | 'region' | 'unit' | 'person' | 'date';
export type Destination = { kind: Kind; id: string; date: string; stop?:number };
type Entry = { kind: Kind; id: string; title: string; terms: string; from?: string; until?: string };
export const kinds = { event:'事件', region:'地点', unit:'部队', person:'人物', date:'日期' };

export function createNavigation(era:typeof currentEra, guides:typeof GUIDES=[], eventAliases=new Map<string,string>(), defaultDate=era.from){
  const {dataset,from:TIMELINE_START,until:TIMELINE_END}=era;
  const {placeAt}=dataset.references.history;
  const progressKey='history-snapshots:last-date:'+era.from;
  const places = new Map(dataset.regions.map(r=>[r.id,r]));
  const people = new Map(dataset.characters.map(c=>[c.id,c]));
  function describe(e:Entry,date:string){
    const r=e.kind==='region' && places.get(e.id);
    if(r){
      const title=placeAt(r,date).historicalShortName;
      return {title,hint:title===r.modernShortName ? r.modernName : '今 '+r.modernShortName};
    }
    const person=e.kind==='person' && people.get(e.id);
    if(person){
      const role=person.roles?.find(r=>r.from<=date && date<=r.to);
      return {title:e.title,hint:role?.title ?? (person.roles?.length?'当日职务待考':person.title)};
    }
    return {title:e.title,hint:e.from??''};
  }
  const entries: Entry[] = [
    ...dataset.events.map(e => ({kind:'event' as const,id:e.id,title:e.title,terms:e.milestoneLabel ?? '',from:e.date,until:e.endDate ?? e.date})),
    ...dataset.regions.map(r => ({kind:'region' as const,id:r.id,title:r.name,terms:[r.historicalName,r.modernName,r.modernShortName,r.historicalShortName,...(r.names??[]).flatMap(n=>[n.short,n.full])].join(' ')})),
    ...dataset.characters.map(c => ({kind:'person' as const,id:c.id,title:c.name,terms:c.title})),
    ...dataset.units.map(u => ({kind:'unit' as const,id:u.id,title:u.fullName,terms:[u.shortLabel,u.commander,...(u.nameTransitions ?? []).map(t=>t.name)].join(' '),from:u.activeFrom,until:u.activeUntil})),
  ];

  function validDate(value: string | null): value is string {
    return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= TIMELINE_START && value <= TIMELINE_END &&
      Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
  }
  function target(entry: Entry, date: string): Destination {
    if (entry.from && (date < entry.from || (entry.until && date > entry.until))) date = entry.from<TIMELINE_START ? TIMELINE_START : entry.from;
    return { kind: entry.kind, id:entry.id, date };
  }
  function lookup(input: string, date: string) {
    const query = input.trim().replace(/\s/g,'').toLowerCase();
    const day = query.replace(/[年/.]/g,'-').replace('月','-').replace('日','')
      .replace(/^(\d{4})-?(\d{1,2})-?(\d{1,2})$/,(_,y,m,d)=>y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0'));
    if (validDate(day)) return [{ kind:'date' as const, id:'', date:day, title:day, hint:'跳转日期' }];
    if (!query) return [];
    return entries.map(e => {
      const title = e.title.toLowerCase().replace(/\s/g,'');
      const score = title === query ? 0 : title.startsWith(query) ? 1 : title.includes(query) ? 2 :
        e.terms.toLowerCase().replace(/\s/g,'').includes(query) ? 3 : -1;
      return {e,score};
    }).filter(x=>x.score>=0).sort((a,b)=>a.score-b.score).map(({e})=>({
      ...target(e,e.kind==='event' ? e.from! : date), ...describe(e,date),
    }));
  }

  const publicIds = new Map([...eventAliases].map(([slug,id])=>[id,slug]));

  function initialDestination(query: string, saved: string | null): Destination {
    const params = new URLSearchParams(query);
    const requested = params.get('date');
    const date = validDate(requested) ? requested : validDate(saved) ? saved : defaultDate;
    const entry = entries.find(e => {
      const id = params.get(e.kind);
      return id === e.id || (e.kind==='event' && id && eventAliases.get(id)===e.id);
    });
    const raw=params.get('stop');
    if(entry?.kind==='event' && raw && /^[1-9]\d*$/.test(raw)) {
      const station=guides.find(g=>g.eventId===entry.id)?.stops[Number(raw)-1];
      if(station && validDate(station.date)) return {kind:'event',id:entry.id,date:station.date,stop:Number(raw)};
    }
    return entry ? target(entry, !validDate(requested) && entry.from ? entry.from : date) : {kind:'date',id:'',date};
  }
  function shareURL(location: string, dest: Destination) {
    const url = new URL(location);
    url.search = '';
    url.hash = '';
    url.searchParams.set('date', dest.date);
    if (dest.kind !== 'date' && dest.id) url.searchParams.set(dest.kind,dest.kind==='event' ? publicIds.get(dest.id) ?? dest.id : dest.id);
    if (dest.kind==='event' && dest.stop && guides.find(g=>g.eventId===dest.id)?.stops[dest.stop-1]?.date===dest.date)
      url.searchParams.set('stop',String(dest.stop));
    return url.href;
  }
  return {validDate,lookup,initialDestination,shareURL,progressKey};
}

const eventAliases = new Map([
  ['huaihai','evt_1948_huaihai_stub'], ['liaoshen','evt_1948_liaoshen'],
  ['pingjin','evt_1948_pingjin'], ['dujiang','evt_1949_crossing'],
]);
export const {validDate,lookup,initialDestination,shareURL}=
  createNavigation(currentEra,GUIDES,eventAliases,'1945-09-05');
// Preserve the existing bookmark for the first published era.
export const progressKey='history-snapshots:last-date';
