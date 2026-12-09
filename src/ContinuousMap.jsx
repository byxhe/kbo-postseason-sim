import React, {forwardRef, useEffect, useImperativeHandle, useRef, useState} from 'react';
import * as maplibregl from 'maplibre-gl';
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import JamsilSurvey,{installJamsilSurvey} from './JamsilSurvey';
maplibregl.setWorkerUrl(mapWorkerUrl);

export const venueCoordinates={
  jamsil:[127.0719,37.5122],gocheok:[126.8670487,37.4981973],
  incheon:[126.6934025,37.4368732],daejeon:[127.4291646,36.3169449],
  daegu:[128.6813056,35.8409948],busan:[129.061482,35.1941913],
  gwangju:[126.8893862,35.168213],changwon:[128.5824341,35.2224883],
  suwon:[127.0089859,37.299823],cheongna:[126.61573,37.54913]
};

const ContinuousMap=forwardRef(function ContinuousMap({parks,selected,onSelect,onCameraChange,filter,day},ref){
  const host=useRef(null),mapRef=useRef(null),latest=useRef({parks,selected,onSelect,onCameraChange});
  const [loaded,setLoaded]=useState(false),[error,setError]=useState(''),[imagery,setImagery]=useState(true);
  const [cameraZoom,setCameraZoom]=useState(6.35),[surveyItem,setSurveyItem]=useState('home');
  latest.current={parks,selected,onSelect,onCameraChange};
  useImperativeHandle(ref,()=>({
    focus(id,close=false){const map=mapRef.current;if(!map)return;map.flyTo({center:venueCoordinates[id],zoom:close?18:Math.max(11.5,map.getZoom()),pitch:close?58:48,bearing:0,speed:1.3,curve:1.25,essential:true})},
    step(direction){const map=mapRef.current;if(!map)return;const zoom=Math.max(5.3,Math.min(20,map.getZoom()+direction));const center=direction>0&&map.getZoom()<11?venueCoordinates[latest.current.selected.id]:map.getCenter();map.easeTo({center,zoom,pitch:Math.max(40,map.getPitch()),duration:600})},
    home(){mapRef.current?.flyTo({center:[127.65,36.15],zoom:6.35,pitch:45,bearing:0,speed:1.4,essential:true})},
    reset(){const map=mapRef.current;if(!map)return;map.easeTo({pitch:45,bearing:0,duration:600})}
  }),[]);
  useEffect(()=>{
    const map=new maplibregl.Map({container:host.current,style:'https://tiles.openfreemap.org/styles/bright',center:[127.65,36.15],zoom:6.35,pitch:45,bearing:0,minZoom:5.3,maxZoom:20,maxPitch:78,renderWorldCopies:false,attributionControl:false,maxBounds:[[120,29],[137,43]],canvasContextAttributes:{antialias:true}});
    mapRef.current=map;host.current.dataset.mapInstance=String(Date.now());
    map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right');
    map.addControl(new maplibregl.ScaleControl({maxWidth:110,unit:'metric'}),'bottom-left');
    let cancelled=false,loadTimeout=setTimeout(()=>setError('지도 응답이 지연되고 있습니다. 네트워크 연결을 확인해 주세요.'),25000);
    const report=()=>{if(cancelled)return;const z=map.getZoom();setCameraZoom(z);host.current.dataset.zoom=z.toFixed(3);host.current.dataset.pitch=map.getPitch().toFixed(2);host.current.dataset.center=map.getCenter().toArray().join(',');latest.current.onCameraChange?.(z);};
    map.on('move',report);
    map.once('style.load',()=>{
      clearTimeout(loadTimeout);setLoaded(true);setError('');
      // Keep one projection, terrain and WebGL canvas at every zoom level.
      map.addSource('measured-terrain',{type:'raster-dem',tiles:['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],tileSize:256,maxzoom:15,encoding:'terrarium',attribution:'Terrain © Mapzen / AWS Open Data'});
      map.setTerrain({source:'measured-terrain',exaggeration:1});
      map.addSource('aerial',{type:'raster',tiles:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],tileSize:256,maxzoom:19,attribution:'Imagery © Esri, Maxar, Earthstar Geographics and the GIS User Community'});
      const firstSymbol=map.getStyle().layers.find(l=>l.type==='symbol')?.id;
      map.addLayer({id:'aerial-imagery',type:'raster',source:'aerial',minzoom:12,paint:{'raster-opacity':['interpolate',['linear'],['zoom'],12,0,15,1],'raster-fade-duration':500}},firstSymbol);
      map.addLayer({id:'actual-building-footprints',type:'fill-extrusion',source:'openmaptiles','source-layer':'building',minzoom:13,filter:['all',['has','render_height'],['>', ['get','render_height'],0]],paint:{'fill-extrusion-color':'#d9d7cb','fill-extrusion-height':['get','render_height'],'fill-extrusion-base':['coalesce',['get','render_min_height'],0],'fill-extrusion-opacity':.76}},firstSymbol);
      const features=latest.current.parks.map(g=>({type:'Feature',geometry:{type:'Point',coordinates:venueCoordinates[g.id]},properties:{id:g.id,name:g.park,label:g.city,live:!!g.live,construction:!!g.construction,color:g.construction?'#b49559':g.bc||g.ac}}));
      map.addSource('ballparks',{type:'geojson',data:{type:'FeatureCollection',features},cluster:true,clusterRadius:36,clusterMaxZoom:10});
      map.addLayer({id:'park-clusters',type:'circle',source:'ballparks',filter:['has','point_count'],paint:{'circle-color':'#3f6e55','circle-radius':19,'circle-stroke-color':'#fffbed','circle-stroke-width':3}});
      map.addLayer({id:'park-cluster-count',type:'symbol',source:'ballparks',filter:['has','point_count'],layout:{'text-field':['to-string',['get','point_count']],'text-font':['Noto Sans Regular'],'text-size':12},paint:{'text-color':'#fffbed'}});
      map.addLayer({id:'park-points',type:'circle',source:'ballparks',filter:['!', ['has','point_count']],paint:{'circle-color':['get','color'],'circle-radius':['interpolate',['linear'],['zoom'],6,8,13,11,19,7],'circle-stroke-width':3,'circle-stroke-color':'#fffbed'}});
      map.addLayer({id:'park-names',type:'symbol',source:'ballparks',filter:['!', ['has','point_count']],layout:{'text-field':['step',['zoom'],['get','label'],11,['get','name']],'text-font':['Noto Sans Regular'],'text-size':11,'text-offset':[0,2],'text-anchor':'top','text-allow-overlap':false},paint:{'text-color':'#294b3c','text-halo-color':'#fffdf1','text-halo-width':2}});
      map.on('click','park-clusters',async e=>{const feature=e.features[0];const zoom=await map.getSource('ballparks').getClusterExpansionZoom(feature.properties.cluster_id);map.easeTo({center:feature.geometry.coordinates,zoom:zoom+.4,duration:900})});
      const choose=e=>{const g=latest.current.parks.find(p=>p.id===e.features[0]?.properties.id);if(g)latest.current.onSelect(g)};
      map.on('click','park-points',choose);map.on('click','park-names',choose);
      for(const layer of ['park-clusters','park-points','park-names']){map.on('mouseenter',layer,()=>map.getCanvas().style.cursor='pointer');map.on('mouseleave',layer,()=>map.getCanvas().style.cursor='')}
      installJamsilSurvey(map,setSurveyItem);
      report();
    });
    map.on('error',e=>{if(!map.isStyleLoaded())setError('지도 데이터를 불러오지 못했습니다. 연결을 확인한 뒤 새로고침해 주세요.');else console.warn('Map data request:',e.error?.message)});
    const observer=new ResizeObserver(()=>map.resize());observer.observe(host.current);
    return()=>{cancelled=true;clearTimeout(loadTimeout);observer.disconnect();map.remove();mapRef.current=null};
  },[]);
  useEffect(()=>{const map=mapRef.current;if(!loaded||!map)return;const g=parks.filter(p=>filter!=='live'||p.live&&day===0);map.getSource('ballparks')?.setData({type:'FeatureCollection',features:g.map(p=>({type:'Feature',geometry:{type:'Point',coordinates:venueCoordinates[p.id]},properties:{id:p.id,name:p.park,label:p.city,live:!!p.live,construction:!!p.construction,color:p.construction?'#b49559':p.bc||p.ac}}))})},[filter,day,loaded]);
  useEffect(()=>{const map=mapRef.current;if(loaded&&map?.getLayer('aerial-imagery'))map.setLayoutProperty('aerial-imagery','visibility',imagery?'visible':'none')},[imagery,loaded]);
  return <div className="continuous-map" ref={host} aria-label="전국에서 구장까지 이어지는 3D 지도">{!loaded&&<div className="map-loading">{error||'실제 지형과 지도를 불러오는 중…'}</div>}<div className="map-data-controls"><button onClick={()=>setImagery(v=>!v)}>{imagery?'항공영상 켜짐':'항공영상 꺼짐'}</button><span>3D 지형 · 실제 건물 윤곽</span></div>{loaded&&<JamsilSurvey map={mapRef.current} visible={selected.id==='jamsil'&&cameraZoom>=15.5} picked={surveyItem} onPick={setSurveyItem}/>}</div>
});
export default ContinuousMap;
