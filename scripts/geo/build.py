"""Build a static Pokhara snapshot from Geofabrik Nepal. Run at repository root."""
from collections import Counter, defaultdict
import gzip
import hashlib
import json
import math
from pathlib import Path
import osmium
import shapely as geo
from pyproj import Transformer

source = Path('data/raw/nepal.osm.pbf')
output = Path('public/city')
output.mkdir(parents=True, exist_ok=True)
bounds = [83.918, 28.153, 84.124, 28.302]
extent = geo.box(*bounds)
origin = [83.9856, 28.2096]
project = Transformer.from_crs(4326, 32644, always_xy=True).transform
east, north = project(*origin)
stats = Counter()
places, roads, buildings, restrictions = [], [], [], []
structures, road_ids, rejected = [], set(), []
pieces = defaultdict(list)
chunks = {}
factory = osmium.geom.WKBFactory()
hash_id = hashlib.file_digest(source.open('rb'), 'sha256').hexdigest()
version = hash_id[:12] + '-1'
folder = output/version
folder.mkdir(exist_ok=True)

def write(name, data):
    payload = json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()
    (folder/(name+'.gz')).write_bytes(gzip.compress(payload, compresslevel=6, mtime=0))

def local(lon, lat):
    x, y = project(lon, lat)
    return [round(x-east, 3), round(north-y, 3)]

def tile(lon, lat):
    return (int((lon+180)/360 * 16384), int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)*8192))

def inside(x, y, margin=0):
    w,s,e,n = bounds
    return w-margin <= x <= e+margin and s-margin <= y <= n+margin

def coord(x, y):
    return x/16384*360-180, math.degrees(math.atan(math.sinh(math.pi*(1-y/8192))))

def tiles(bbox):
    w,s,e,n = bbox
    a,b = tile(w,n)
    c,d = tile(e,s)
    for x in range(a,c+1):
        for y in range(b,d+1):
            yield x,y

rects = {}
for x,y in tiles(bounds):
    rects[x,y] = extent.intersection(geo.box(*coord(x,y+1), *coord(x+1,y)))
    chunks[x,y] = {key: [] for key in 'buildings roads water rivers airfield airfieldLines woods fixtures'.split()}

def polygons(geometry):
    if geometry.is_empty:
        return
    if geometry.geom_type == 'Polygon':
        yield geometry
    elif hasattr(geometry,'geoms'):
        for child in geometry.geoms:
            yield from polygons(child)

def rings(poly):
    return [[local(x,y) for x,y in list(r.coords)[:-1]] for r in [poly.exterior,*poly.interiors]]

def tags(t, keys):
    return {k: t[k] for k in keys.split() if k in t}

def name(t):
    return t.get('name:en') or t.get('name') or t.get('name:ne')

def place(key,t,point,kind=None):
    if not name(t) or not inside(*point):
        return
    for field in ('amenity','shop','tourism','leisure','place','office','healthcare','public_transport','historic','natural','building'):
        if kind is None and field in t:
            kind = ('shop ' if field=='shop' else '') + t[field]
    if not kind:
        return
    item = dict(id=key, name=name(t), coordinates=point, category=kind)
    aliases = sorted({v.strip() for value in tags(t,'name name:en name:ne int_name alt_name short_name loc_name').values()
                      for v in value.split(';') if v.strip() and v.strip()!=name(t)})
    if aliases:
        item['aliases'] = aliases
    address = ', '.join(tags(t,'addr:housenumber addr:street addr:place addr:city addr:postcode').values())
    if address:
        item['address'] = address
    places.append(item)

def node(obj):
    p = obj.location
    if not inside(p.lon,p.lat):
        return
    t = dict(obj.tags)
    key = f'node/{obj.id}'
    kind = t.get('highway')
    place(key,t,[p.lon,p.lat],kind)
    fixture = kind or t.get('power') or t.get('amenity') or t.get('natural')
    if 'entrance' in t:
        fixture = 'entrance'
    if fixture in ('traffic_signals','crossing','bus_stop','street_lamp','pole','tree','bench','waste_basket','entrance','stop'):
        chunks[tile(p.lon,p.lat)]['fixtures'].append([obj.id,fixture,*local(p.lon,p.lat)])
        stats[fixture] += 1

def way(obj):
    t = obj.tags
    if not ('highway' in t or 'waterway' in t or 'aeroway' in t or t.get('power')=='line'):
        return
    if len(obj.nodes)<2 or t.get('area') == 'yes':
        return
    first = obj.nodes[0]
    if not first.location.valid():
        return
    if not inside(first.lon, first.lat, .1) and not any(n.location.valid() and inside(n.lon,n.lat) for n in obj.nodes):
        return
    if not all(n.location.valid() for n in obj.nodes):
        return
    line = geo.LineString([(n.lon,n.lat) for n in obj.nodes])
    if not extent.intersects(line):
        return
    t = dict(t)
    key = f'way/{obj.id}'
    highway = t.get('highway')
    if highway:
        if highway in ('construction','proposed','abandoned','razed','platform'):
            return
        road_ids.add(obj.id)
        meta = tags(t,'highway width lanes oneway oneway:foot oneway:motorcycle access vehicle motor_vehicle motorcar motorcycle foot bicycle bridge tunnel layer sidewalk surface junction maxspeed service lit')
        meta['id'] = obj.id
        if name(t):
            meta['name'] = name(t)
            center = line.interpolate(.5,normalized=True)
            place(key,t,[center.x, center.y],'Road')
        for field in ('lanes','width','sidewalk','oneway','name','surface','foot','maxspeed'):
            stats['road_'+field] += field in meta
        stats['pedestrian_ways'] += highway in ('footway','pedestrian','steps','path')
    elif t.get('aeroway') not in ('runway','taxiway') and t.get('waterway') not in ('river','stream','canal','drain','ditch') and t.get('power')!='line':
        return
    nodes = [(n.ref,n.lon,n.lat) for n in obj.nodes]
    local_nodes = [[i,*local(x,y)] for i,x,y in nodes]
    used = defaultdict(list)
    for j,((_,x,y),(_,u,v)) in enumerate(zip(nodes,nodes[1:])):
        if (x,y)==(u,v):
            continue
        owner = tile((x+u)/2,(y+v)/2)
        if owner not in chunks:
            continue
        if highway:
            used[owner].append(j)
        else:
            layer = 'rivers' if 'waterway' in t else 'wires' if 'power' in t else 'airfieldLines'
            chunks[owner].setdefault(layer,[]).append(dict(points=[local_nodes[j][1:],local_nodes[j+1][1:]],
                kind=t.get('waterway') or t.get('aeroway'), name=name(t)))
    if highway:
        for owner,indices in used.items():
            chunks[owner]['roads'].append([meta,[[local_nodes[i],local_nodes[i+1]] for i in indices]])
        roads.append([meta,local_nodes])

def area(obj):
    ring = next(iter(obj.outer_rings()), None)
    if not ring:
        stats['empty_areas_nationwide'] += 1
        return
    first = ring[0]
    if not inside(first.lon, first.lat, .05):
        return
    t = dict(obj.tags)
    key = ('way/' if obj.from_way() else 'relation/')+str(obj.orig_id())
    try:
        geom = geo.from_wkb(factory.create_multipolygon(obj))
    except (RuntimeError,geo.errors.GEOSException):
        rejected.append(key)
        return
    if not extent.intersects(geom):
        return
    if not geom.is_valid or geom.is_empty:
        rejected.append(key)
        return
    p = geom.representative_point()
    if 'highway' not in t and not geom.is_empty:
        place(key,t,[p.x,p.y])
    if t.get('building','no')!='no' or t.get('building:part','no')!='no':
        metadata = tags(t,'building building:part building:levels building:material building:colour height min_height roof:shape roof:colour roof:material amenity tourism shop office')
        for i,poly in enumerate(polygons(geom)):
            anchor = poly.representative_point()
            owner = tile(anchor.x,anchor.y)
            if owner not in chunks:
                continue
            contour = rings(poly)
            size = geo.Polygon(contour[0],contour[1:]).area
            record = dict(id=key, part=i, tags=metadata, name=name(t), area=round(size,2), rings=contour)
            structures.append(poly)
            buildings.append(record)
            chunks[owner]['buildings'].append(record)
            for field in ('height','building:levels','building:part'):
                stats[field] += field in t
            stats['typed'] += t.get('building','yes')!='yes'
        return
    if t.get('natural')=='water' or t.get('waterway')=='riverbank' or t.get('landuse')=='reservoir':
        layer = 'water'
    elif t.get('natural')=='wood' or t.get('landuse')=='forest':
        layer = 'woods'
    elif t.get('aeroway') in ('apron','runway','taxiway'):
        layer = 'airfield'
    else:
        return
    for owner in tiles(geom.intersection(extent).bounds):
        if owner not in chunks:
            continue
        for poly in polygons(geom.intersection(rects[owner])):
            data = dict(id=key, rings=rings(poly), name=name(t), kind=t.get('water','water'))
            chunks[owner][layer].append(data)

def relation(obj):
    if obj.tags.get('type')=='restriction' and any(m.type=='w' and m.ref in road_ids for m in obj.members):
        restrictions.append([obj.id,dict(obj.tags),[[m.role,m.type,m.ref] for m in obj.members]])

processor = osmium.FileProcessor(source).with_locations('sparse_mem_array').with_areas()
processor.with_filter(osmium.filter.KeyFilter('name','name:en','name:ne','building','building:part','natural','landuse',
    'waterway','highway','aeroway','amenity','power','entrance','restriction'))
for obj in processor:
    if obj.is_node():
        node(obj)
    elif obj.is_way():
        way(obj)
    elif obj.is_area():
        area(obj)
    else:
        relation(obj)

print('Parsed',len(buildings),len(roads),len(places),flush=True)
tree = geo.STRtree(structures)
for i,poly in enumerate(structures):
    if 'building:part' in buildings[i]['tags']:
        for parent in tree.query(poly,predicate='covered_by'):
            if i!=parent and 'building:part' not in buildings[parent]['tags']:
                pieces[int(parent)].append(poly)
for i,parts in pieces.items():
    if geo.union_all(parts).area >= structures[i].area*.98:
        buildings[i]['outline'] = True

for item in places:
    if item['category']=='Road':
        continue
    matches = [i for i in tree.query(geo.Point(item['coordinates']),predicate='within') if not buildings[i].get('outline')]
    if len(matches)==1:
        building = buildings[matches[0]]
        item['buildingId'] = building['id']
        building.setdefault('tenants',[]).append([item['id'],item['category'],item['name']])
        stats['contained_places'] += 1

for (x,y),chunk in chunks.items():
    write(f'14-{x}-{y}',chunk)
write('places',places)
write('graph',dict(ways=roads,restrictions=restrictions))
stats.update(buildingPolygons=len(buildings),roadWays=len(roads),places=len(places),turnRestrictions=len(restrictions))
manifest = dict(version=version,sha256=hash_id,timestamp=processor.header.get('osmosis_replication_timestamp'),
    source='https://download.geofabrik.de/asia/nepal.html',license='https://www.openstreetmap.org/copyright',
    credit='© OpenStreetMap contributors · ODbL 1.0',bounds=bounds,origin=origin,stats=stats,rejected=rejected)
(output/'manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False))
print(manifest)
