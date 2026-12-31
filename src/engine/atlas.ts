import type {GeoJsonFeatureCollection, LonLat} from '../types/schema';
import {DEFAULT_CHINA_PROJECTION as view, projectLonLat} from './geoProjection';
import {inPeriod,provinceVisible} from './historicalContext';

export interface Sheet {
  from:string;
  until:string;
  title:string;
  land:GeoJsonFeatureCollection;
  divisions:GeoJsonFeatureCollection;
  retire:string[];
  // Administrative geometry is independent of label lifetime.
  lines?:ReadonlyArray<{id:string;from?:string;until?:string}>;
  focus?:{label:string;center:LonLat;zoom:number};
  reference:string;
  note:string;
  sources:string[];
}

// Camera only. All layers, saved positions and guides retain the same world coordinates.
export function fitLand(land:GeoJsonFeatureCollection) {
  let left=Infinity, right=-Infinity, top=Infinity, bottom=-Infinity;
  function visit(coords:unknown){
    if(!Array.isArray(coords))return;
    if(typeof coords[0]!=='number'){coords.forEach(visit);return}
    const {x,y}=projectLonLat(coords as LonLat);
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  for(const f of land.features){
    if(['Polygon','MultiPolygon'].includes(f.geometry.type))visit(f.geometry.coordinates);
  }
  if(!(left<right && top<bottom))throw Error('底图缺少有效的面要素');
  const zoom=Math.min(1,(view.width-40)/(right-left),(view.height-40)/(bottom-top));
  return {zoom,pan:{x:(view.width-left-right)*zoom/2,y:(view.height-top-bottom)*zoom/2}};
}

export function sheetAt(sheets:Sheet[],date:string){
  return sheets.find(sheet=>inPeriod(date,sheet));
}

export function geometryDate(sheet:Sheet|undefined,date:string,labelDate:string){
  let key=labelDate;
  for(const line of sheet?.lines??[]){
    if(line.from && line.from<=date && line.from>key)key=line.from;
    if(line.until && line.until<date && line.until>=key)
      key=new Date(Date.parse(line.until)+86400000).toISOString().slice(0,10);
  }
  return key;
}

export function divisionsAt(sheet:Sheet,date:string,visible=provinceVisible){
  return sheet.divisions.features.filter(f=>{
    if(sheet.lines){
      const id=f.properties?.divisionId;
      return f.properties?.layer==='province_hist' && sheet.lines.some(row=>row.id===id && inPeriod(date,row)) &&
        !sheet.retire.includes(String(id));
    }
    if(f.properties?.layer!=='province_hist')return true;
    const id=String(f.properties.divisionId??'');
    return !!id && visible(id,date) && !sheet.retire.includes(id);
  });
}
