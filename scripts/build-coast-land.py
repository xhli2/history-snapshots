"""Extract physical land only, without national or province borders. Requires Shapely 2."""
import json
from pathlib import Path
from shapely.geometry import box, shape, mapping
from shapely import union_all, get_parts, set_precision

root = Path(__file__).resolve().parents[1]
# https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_land.geojson
source = root / 'history-local/research/ne_50m_land.geojson'
extent = box(95, 12, 145, 48)  # outside every supported viewport, including city-centred zooms
features = json.loads(source.read_text(encoding='utf8'))['features']
parts = []
for feature in features:
    geo = shape(feature['geometry'])
    if geo.intersects(extent):
        parts.extend(get_parts(geo.intersection(extent)))
land = set_precision(union_all(parts).simplify(.012, preserve_topology=True), .001)
if not land.is_valid or land.geom_type != 'MultiPolygon':
    raise ValueError('Invalid coastal land geometry')
feature = dict(type='Feature', properties=dict(layer='physical'), geometry=mapping(land))
out = root / 'src/data/coastLand.geojson'
out.write_text(json.dumps(dict(type='FeatureCollection', features=[feature]), separators=(',', ':')) + '\n', encoding='utf8')
