import type { GeoJsonGeometry, LonLat, Point } from '../types/schema';

export interface ProjectionConfig {
  width: number;
  height: number;
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
  padding: number;
}

/**
 * Tight viewport bounds framing China (73.2°E–135.2°E, 18.0°N–53.8°N)
 * with minimal padding so the mainland fills the SVG viewBox generously.
 */
export const DEFAULT_CHINA_PROJECTION: ProjectionConfig = {
  width: 1120,
  height: 740,
  lonMin: 73.2,
  lonMax: 135.2,
  latMin: 18.0,
  latMax: 53.8,
  padding: 10,
};

/**
 * Cosine-corrected equirectangular projection (Plate Carrée scaled by cos(35°N)).
 * Preserves recognizable real-world proportions across China with zero runtime dependencies.
 */
export function projectLonLat(
  lonLat: LonLat,
  cfg: ProjectionConfig = DEFAULT_CHINA_PROJECTION
): Point {
  const [lon, lat] = lonLat;
  const latMidRad = ((cfg.latMin + cfg.latMax) / 2) * (Math.PI / 180);
  const cosLat = Math.cos(latMidRad);

  const worldW = (cfg.lonMax - cfg.lonMin) * cosLat;
  const worldH = cfg.latMax - cfg.latMin;

  const usableW = cfg.width - cfg.padding * 2;
  const usableH = cfg.height - cfg.padding * 2;
  const scale = Math.min(usableW / worldW, usableH / worldH);

  const offsetX = (cfg.width - worldW * scale) / 2;
  const offsetY = (cfg.height - worldH * scale) / 2;

  return {
    x: offsetX + (lon - cfg.lonMin) * cosLat * scale,
    y: offsetY + (cfg.latMax - lat) * scale,
  };
}

export function ringToSvgPath(
  ring: LonLat[],
  cfg: ProjectionConfig = DEFAULT_CHINA_PROJECTION
): string {
  if (!ring || ring.length === 0) return '';
  return (
    ring
      .map((coord, i) => {
        const pt = projectLonLat(coord, cfg);
        return `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ') + ' Z'
  );
}

export function lineToSvgPath(
  coords: LonLat[],
  cfg: ProjectionConfig = DEFAULT_CHINA_PROJECTION
): string {
  if (!coords || coords.length === 0) return '';
  return coords
    .map((coord, i) => {
      const pt = projectLonLat(coord, cfg);
      return `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');
}

export function geoJsonGeometryToPath(
  geometry: GeoJsonGeometry,
  cfg: ProjectionConfig = DEFAULT_CHINA_PROJECTION
): string {
  switch (geometry.type) {
    case 'Polygon': {
      const rings = geometry.coordinates as LonLat[][];
      return rings.map((r) => ringToSvgPath(r, cfg)).join(' ');
    }
    case 'MultiPolygon': {
      const polygons = geometry.coordinates as LonLat[][][];
      return polygons
        .flatMap((rings) => rings.map((r) => ringToSvgPath(r, cfg)))
        .join(' ');
    }
    case 'LineString': {
      const coords = geometry.coordinates as LonLat[];
      return lineToSvgPath(coords, cfg);
    }
    case 'MultiLineString': {
      const lines = geometry.coordinates as LonLat[][];
      return lines.map((l) => lineToSvgPath(l, cfg)).join(' ');
    }
    default:
      return '';
  }
}

export function buildProjectedHexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    pts.push(
      `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * 0.9 * Math.sin(angle)).toFixed(1)}`
    );
  }
  return pts.join(' ');
}

export function interpolateLonLat(a: LonLat, b: LonLat, t: number): LonLat {
  const clamped = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * clamped, a[1] + (b[1] - a[1]) * clamped];
}

export function getTransferCurveOffset(mode?: 'rail' | 'march' | 'sea' | 'air'): number {
  if (mode === 'sea') return 0.24;
  if (mode === 'air') return -0.22;
  return 0;
}

export function computeCurvedArcControlPoint(
  from: Point,
  to: Point,
  mode?: 'rail' | 'march' | 'sea' | 'air'
): Point {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const curveOffset = getTransferCurveOffset(mode);
  return {
    x: mx - dy * curveOffset,
    y: my + dx * curveOffset,
  };
}

export function evaluateCurvedArcPoint(
  from: Point,
  to: Point,
  mode: 'rail' | 'march' | 'sea' | 'air' | undefined,
  t: number
): Point {
  const clamped = Math.max(0, Math.min(1, t));
  const c = computeCurvedArcControlPoint(from, to, mode);
  const inv = 1 - clamped;
  return {
    x: inv * inv * from.x + 2 * inv * clamped * c.x + clamped * clamped * to.x,
    y: inv * inv * from.y + 2 * inv * clamped * c.y + clamped * clamped * to.y,
  };
}

export function buildCurvedArcPath(
  from: Point,
  to: Point,
  mode?: 'rail' | 'march' | 'sea' | 'air'
): string {
  const c = computeCurvedArcControlPoint(from, to, mode);
  return `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${c.x.toFixed(1)} ${c.y.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
}
