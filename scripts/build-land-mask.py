"""Rebuild the display mask after updating chinaProvinces.geojson (Shapely 2)."""
import json
from pathlib import Path

import shapely
from shapely.geometry import shape, Polygon, MultiPolygon

data = Path(__file__).resolve().parents[1] / 'src' / 'data'
features = json.loads((data / 'chinaProvinces.geojson').read_text(encoding='utf8'))['features']
parts = [p for f in features for p in shapely.get_parts(shape(f['geometry']))]
if any(p.geom_type != 'Polygon' or p.interiors for p in parts):
    raise ValueError('Source contains non-polygons or intentional holes. Review before merging.')
merged = shapely.union_all([p if p.is_valid else p.buffer(0) for p in parts])
# Independently simplified shared edges leave small gaps. Refuse unfamiliar large holes.
if any(Polygon(r).area > 0.003 for p in merged.geoms for r in p.interiors):
    raise ValueError('Unexpected interior gap. Inspect the source before rebuilding.')
land = shapely.union_all([Polygon(p.exterior) for p in merged.geoms])
if not isinstance(land, MultiPolygon) or not land.is_valid:
    raise ValueError('Invalid land mask')
feature = dict(type='Feature', properties=dict(layer='outline'), geometry=json.loads(shapely.to_geojson(land)))
result = dict(type='FeatureCollection', features=[feature])
(data / 'landMask.geojson').write_text(json.dumps(result, separators=(',', ':')) + chr(10), encoding='utf8')
