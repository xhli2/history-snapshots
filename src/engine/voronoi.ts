import type { Point } from '../types/schema';

export interface VoronoiSite {
  id: string;
  x: number;
  y: number;
  /** Optional maximum influence radius in SVG pixels to stop edge bleed */
  maxRadius?: number;
}

export interface VoronoiCell {
  id: string;
  polygon: Point[];
  pathD: string;
}

/**
 * Clips a convex polygon against the half-plane { p : (p - mid) · normal <= 0 }
 * using Sutherland-Hodgman clipping. Pure TypeScript, zero dependencies.
 */
function clipPolygonByHalfPlane(
  polygon: Point[],
  midX: number,
  midY: number,
  nx: number,
  ny: number
): Point[] {
  const out: Point[] = [];
  const n = polygon.length;
  if (n === 0) return out;

  const dist = (p: Point) => (p.x - midX) * nx + (p.y - midY) * ny;

  for (let i = 0; i < n; i++) {
    const cur = polygon[i];
    const prev = polygon[(i + n - 1) % n];
    const dc = dist(cur);
    const dp = dist(prev);

    if (dc <= 0) {
      if (dp > 0) {
        const t = dp / (dp - dc);
        out.push({ x: prev.x + t * (cur.x - prev.x), y: prev.y + t * (cur.y - prev.y) });
      }
      out.push(cur);
    } else if (dp <= 0) {
      const t = dp / (dp - dc);
      out.push({ x: prev.x + t * (cur.x - prev.x), y: prev.y + t * (cur.y - prev.y) });
    }
  }
  return out;
}

/**
 * Builds a convex regular polygon approximating a circle of radius `r` centered at (cx, cy).
 * Used to cap a Voronoi cell's maximum reach so isolated nodes never bleed across frontier regions.
 */
function buildRadiusDisk(cx: number, cy: number, r: number, sides = 24): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * Math.PI * 2;
    pts.push({
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    });
  }
  return pts;
}

/**
 * Computes exact Voronoi cells for a set of 2D SVG-space sites inside a bounding box,
 * optionally clamped to each site's `maxRadius`.
 */
export function computeVoronoiCells(
  sites: VoronoiSite[],
  width: number,
  height: number
): VoronoiCell[] {
  // The initial camera is not the edge of the world. Extend only for documented sites.
  // Coastline geometry on its own gives no evidence of additional control.
  let left=0,top=0,right=width,bottom=height;
  for(const site of sites){
    const margin=site.maxRadius && site.maxRadius>0 ? site.maxRadius : 1;
    if(site.x<0)left=Math.min(left,site.x-margin);
    if(site.x>width)right=Math.max(right,site.x+margin);
    if(site.y<0)top=Math.min(top,site.y-margin);
    if(site.y>height)bottom=Math.max(bottom,site.y+margin);
  }
  const box: Point[] = [
    { x:left, y:top }, { x:right, y:top },
    { x:right, y:bottom }, { x:left, y:bottom },
  ];

  return sites.map((site) => {
    let poly = box;
    if (typeof site.maxRadius === 'number' && site.maxRadius > 0) {
      poly = buildRadiusDisk(site.x, site.y, site.maxRadius, 24);
      // Also clamp within bounding box half-planes
      poly = clipPolygonByHalfPlane(poly, left, 0, -1, 0);
      poly = clipPolygonByHalfPlane(poly, right, 0, 1, 0);
      poly = clipPolygonByHalfPlane(poly, 0, top, 0, -1);
      poly = clipPolygonByHalfPlane(poly, 0, bottom, 0, 1);
    }

    for (const other of sites) {
      if (other.id === site.id) continue;
      const nx = other.x - site.x;
      const ny = other.y - site.y;
      if (nx === 0 && ny === 0) continue;
      const midX = (site.x + other.x) * 0.5;
      const midY = (site.y + other.y) * 0.5;
      poly = clipPolygonByHalfPlane(poly, midX, midY, nx, ny);
      if (poly.length === 0) break;
    }

    const pathD =
      poly.length > 2
        ? poly
            .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
            .join(' ') + ' Z'
        : '';

    return {
      id: site.id,
      polygon: poly,
      pathD,
    };
  });
}

// Only draw shared edges. Radius caps may leave a gap or shorten one side.
type Ownership = Record<string, {surfaceOwner:string;surfaceAtDawn?:string}>;
type Opposition={a:string;b:string};
const defaults:Opposition[]=[{a:'cpc',b:'kmt'}];
export function contactLayers(cells:VoronoiCell[],owners:Ownership,pairs=defaults,previous=pairs) {
  const prior:Ownership={};
  let changed=previous.length!==pairs.length || pairs.some((p,i)=>p.a!==previous[i]?.a || p.b!==previous[i]?.b);
  for(const [id,r] of Object.entries(owners)) {
    const before=r.surfaceAtDawn ?? r.surfaceOwner;
    if(before!==r.surfaceOwner) changed=true;
    prior[id]={surfaceOwner:before};
  }
  const separated=(table:Ownership,list:Opposition[])=>(a:string,b:string)=>{
    const x=table[a]?.surfaceOwner, y=table[b]?.surfaceOwner;
    return !list.some(p=>(p.a===x && p.b===y)||(p.b===x && p.a===y));
  };
  return {
    current:contactPath(cells,owners,undefined,pairs),
    added:changed ? contactPath(cells,owners,separated(prior,previous),pairs) : '',
    removed:changed ? contactPath(cells,prior,separated(owners,pairs),previous) : ''
  };
}

export function contactPath(cells: VoronoiCell[], owners: Ownership, include?: (a:string,b:string)=>boolean, pairs=defaults) {
  const paths: string[] = [];
  for(const pair of pairs){
    const opposite = cells.filter(c => owners[c.id]?.surfaceOwner === pair.b);
    for (const cell of cells) {
      if (owners[cell.id]?.surfaceOwner !== pair.a) continue;
      cell.polygon.forEach((a, i, poly) => {
        const b = poly[(i + 1) % poly.length];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 0.01) return;
        const onLine = (p: Point) => Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) < 1e-6 * len;
        const t = (p: Point) => ((p.x - a.x) * dx + (p.y - a.y) * dy) / (len * len);
        for (const other of opposite) {
          if (include && !include(cell.id,other.id)) continue;
          const hits = other.polygon.filter(onLine).map(t);
          if (hits.length < 2) continue;
          const lo = Math.max(0, Math.min(...hits)), hi = Math.min(1, Math.max(...hits));
          if (hi > lo) paths.push('M' + (a.x + dx*lo) + ',' + (a.y + dy*lo) + 'L' + (a.x + dx*hi) + ',' + (a.y + dy*hi));
        }
      });
    }
  }
  return paths.join(' ');
}
