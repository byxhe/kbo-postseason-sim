import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';

// Read-only source collection. Emits JSON to stdout for review before saving.
// Vector geometries are OSM data distributed by OpenFreeMap (ODbL).
const seeds={jamsil:[127.0719,37.5122],gocheok:[126.8671,37.4982],incheon:[126.6933,37.4369],daejeon:[127.4292,36.3165],daegu:[128.6816,35.8411],busan:[129.0615,35.1941],gwangju:[126.8892,35.1682],changwon:[128.5823,35.2225],suwon:[127.0097,37.2998],cheongna:[126.607,37.547]};
seeds.cheongna=[126.61573,37.54913];
const id=process.argv[2];if(!seeds[id])throw Error('Unknown venue');
const center=seeds[id],z=14,radius=Number(process.argv[3]||850);
const tileJSON=await(await fetch('https://tiles.openfreemap.org/planet')).json();
const tileFor=([lon,lat])=>[Math.floor((lon+180)/360*2**z),Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z)];
const keys=new Set([[-.008,-.006],[-.008,.006],[.008,-.006],[.008,.006],[0,0]].map(([a,b])=>tileFor([center[0]+a,center[1]+b]).join(',')));
const buildings=[],landuse=[],pois=[],seen=new Set();
const distance=([lon,lat])=>Math.hypot((lon-center[0])*Math.cos(center[1]*Math.PI/180)*111320,(lat-center[1])*111320);
const round=x=>Array.isArray(x)?x.map(round):Math.round(x*1e7)/1e7;
for(const key of keys){const [x,y]=key.split(',').map(Number);const url=tileJSON.tiles[0].replace('{z}',z).replace('{x}',x).replace('{y}',y);const response=await fetch(url);if(!response.ok)throw Error(`Tile ${response.status}`);const tile=new VectorTile(new PbfReader(await response.arrayBuffer()));
  for(const name of ['building','landuse','poi']){const layer=tile.layers[name];if(!layer)continue;for(let i=0;i<layer.length;i++){const f=layer.feature(i).toGeoJSON(x,y,z);
    if(name==='poi'){if(distance(f.geometry.coordinates)<950&&/stadium|pitch|construction/.test(f.properties.class||''))pois.push({name:f.properties['name:ko']||f.properties.name,class:f.properties.class,coordinates:round(f.geometry.coordinates),tileFeatureId:f.id});continue;}
    const polygons=f.geometry.type==='MultiPolygon'?f.geometry.coordinates:f.geometry.type==='Polygon'?[f.geometry.coordinates]:[];
    for(const polygon of polygons){const ring=polygon[0];const avg=[ring.reduce((a,p)=>a+p[0],0)/ring.length,ring.reduce((a,p)=>a+p[1],0)/ring.length];if(distance(avg)>radius)continue;const coords=round(polygon),key=name+JSON.stringify(coords);if(seen.has(key))continue;seen.add(key);const result={coordinates:coords,properties:f.properties,tileFeatureId:f.id};if(name==='building')buildings.push(result);else if(!/residential|commercial|industrial/.test(f.properties.class||''))landuse.push(result);}
  }}
}
console.log(JSON.stringify({id,center,retrievedAt:new Date().toISOString(),source:tileJSON.tiles[0],attribution:'© OpenStreetMap contributors · OpenFreeMap · OpenMapTiles',heightCaveat:'render_height can be inferred by the tile provider; not a surveyed height',buildings,landuse,pois}));
