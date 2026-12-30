"""Natural Earth v5.1.2 ne_10m_rivers_lake_centerlines, public domain.
Save source as history-local/research/rivers193.geojson. Requires Shapely 2.
"""
from pathlib import Path
import json
from shapely.geometry import shape, box
from shapely import get_parts, set_precision
root = Path(__file__).resolve().parents[1]
data = json.loads((root/'history-local/research/rivers193.geojson').read_text(encoding='utf8'))
rivers = []
for f in data['features']:
    if f['properties']['name'] not in ('Chang Jiang','Yangtze','Jinsha','Nu','Lancang','Salween','Mekong','Xiang','Hong'):
        continue
    segment = shape(f['geometry']).intersection(box(95,16,128,38))
    for line in get_parts(set_precision(segment.simplify(.012), .001)):
        if line.length > .04:
            rivers.append(list(line.coords))
# Continue east of the Natural Earth river centreline with the schematic
# lower Yangtze anchors used by the coastal chapter.
rivers.append([[119.606,32.197],[119.83,32.33],[120.26,31.96],[120.62,32.02],[120.91,31.98],[121.25,31.7],[121.5,31.5]])
(root/'src/data/migrationRivers.json').write_text(json.dumps(rivers)+'\n',encoding='utf8')
