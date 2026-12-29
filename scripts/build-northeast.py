"""Natural Earth v5.1.2, public domain, ne_50m_land and ne_10m_rivers_lake_centerlines.
Only physical geography. The river paths are not surveyed treaty boundaries.
"""
from pathlib import Path
import json
from shapely.geometry import box, shape
from shapely import get_parts, union_all
root = Path(__file__).resolve().parents[1]
extent = box(118, 40, 145, 56)
def features(file):
    return json.loads((root/'history-local/research'/file).read_text(encoding='utf8'))['features']
def path(line):
    return 'M'+' '.join(f'{30*(x-119):.1f},{43*(55-y):.1f}' for x,y in line.coords)
land = union_all([shape(f['geometry']).intersection(extent) for f in features('ne_50m_land.geojson')])
out = {'land': ''.join(path(p.exterior)+'Z' for p in get_parts(land.simplify(.016)) if p.area>.006)}
rivers = features('rivers193.geojson')
for key,names in [('amur',['Heilong Jiang','Amur']), ('ussuri',['Ussuri']),('tumen',['Tumen']),('songhua',['Songhua'])]:
    out[key] = ''.join(path(line) for f in rivers if f['properties']['name'] in names
                       for line in get_parts(shape(f['geometry']).intersection(extent).simplify(.025)))
    assert out[key]
(root/'src/data/northeastPhysical.json').write_text(json.dumps(out,indent=2)+'\n',encoding='utf8')
