// Canonical ISO dates sort lexicographically. Only mark immutable loaded series;
// callers with ad hoc arrays still receive a sorted copy.
type Dated = {date:string};
const ready = new WeakSet<object>();
export function chronological<T extends Dated>(rows:T[],tie?:(a:T,b:T)=>number):T[]{
  if(ready.has(rows)) return rows;
  return [...rows].sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:tie?.(a,b)??0);
}
export function prepare<T extends Dated>(rows:T[],tie?:(a:T,b:T)=>number){
  const sorted=chronological(rows,tie);
  ready.add(sorted);
  Object.freeze(sorted);
  return sorted;
}
