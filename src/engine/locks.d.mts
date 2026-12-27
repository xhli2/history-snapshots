import type { HistoricalEvent } from '../types/schema';
export type Turn={date:string;region?:string;crossing?:string;priority:number;label:string};
type Link={target:string;unlock:string;kind:string;note:string};
export type Story={title:string;background:string;objectives:string;impact:string;limit:string;turns:Turn[];relations:Link[]};
export function projectStory(event:HistoricalEvent,story:Story|undefined,events:HistoricalEvent[],date:string,review?:boolean):null|{
  title:string;background:string;objectives:string;turns:Turn[];links:(Link & {title:string;date:string})[];
  result:null|{summary:string;impact:string;limit:string};ended:boolean
};
