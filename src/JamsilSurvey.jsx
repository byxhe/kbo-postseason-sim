import React,{useEffect,useRef,useState} from 'react';
import {surveySources,surveyItems,surveyCollection,constructionSite,itemCoordinates,reviewBounds} from './data/jamsilSurvey';
import './survey.css';

const layerIds=['jamsil-review-lines','jamsil-review-points','jamsil-review-construction'];
export function installJamsilSurvey(map,onPick){
  map.addSource('jamsil-survey',{type:'geojson',data:surveyCollection});
  map.addLayer({id:layerIds[0],type:'line',source:'jamsil-survey',minzoom:16,filter:['==',['geometry-type'],'LineString'],layout:{visibility:'none'},paint:{'line-color':['get','color'],'line-width':['case',['==',['get','id'],'scoreboard'],6,2.5],'line-dasharray':[3,2]}});
  map.addLayer({id:layerIds[1],type:'circle',source:'jamsil-survey',minzoom:16,filter:['==',['geometry-type'],'Point'],layout:{visibility:'none'},paint:{'circle-color':'#fff7ce','circle-radius':6,'circle-stroke-color':'#345c4d','circle-stroke-width':2}});
  map.addLayer({id:layerIds[2],type:'symbol',source:'jamsil-survey',minzoom:16,filter:['==',['get','id'],'construction'],layout:{visibility:'none','text-field':'주경기장 리모델링 · 사업 위치','text-font':['Noto Sans Regular'],'text-size':12,'text-offset':[0,1.4]},paint:{'text-color':'#926730','text-halo-color':'#fffef0','text-halo-width':2}});
  for(const id of layerIds){map.on('click',id,e=>onPick(e.features[0].properties.id));map.on('mouseenter',id,()=>map.getCanvas().style.cursor='pointer');map.on('mouseleave',id,()=>map.getCanvas().style.cursor='')}
}

export default function JamsilSurvey({map,visible,picked,onPick}){
  const [enabled,setEnabled]=useState(true),[flat,setFlat]=useState(false),[expanded,setExpanded]=useState(false);
  const originalFilters=useRef(null);
  const items=[...surveyItems,constructionSite];
  const item=items.find(i=>i.id===picked)||surveyItems[0];
  useEffect(()=>{if(picked!=='home')setExpanded(true)},[picked]);
  useEffect(()=>{
    if(!map?.getLayer(layerIds[0]))return;
    for(const id of layerIds)map.setLayoutProperty(id,'visibility',visible&&enabled?'visible':'none');
    // `within` only supports points/lines. Use distance to a point INSIDE the
    // stand polygon (not the field hole) to exclude this stadium, not all buildings.
    if(!originalFilters.current)originalFilters.current=map.getStyle().layers.filter(l=>l['source-layer']==='building'||l['source-layer']==='poi').map(l=>({id:l.id,kind:l['source-layer'],filter:map.getFilter(l.id)}));
    const [[w,s],[e,n]]=reviewBounds;
    for(const layer of originalFilters.current){
      const condition=layer.kind==='building'?['>', ['distance',{type:'Point',coordinates:[127.0719,37.51296]}],2]:['!', ['within',{type:'Polygon',coordinates:[[[w,s],[e,s],[e,n],[w,n],[w,s]]]}]];
      map.setFilter(layer.id,visible?['all',...(layer.filter?[layer.filter]:[]),condition]:layer.filter||null);
    }
  },[map,visible,enabled]);
  useEffect(()=>{if(!map)return;const report=()=>setFlat(map.getPitch()<1);map.on('moveend',report);report();return()=>map.off('moveend',report)},[map]);
  if(!visible)return null;
  const focus=(target)=>{onPick(target.id);setExpanded(true);map.easeTo({center:itemCoordinates(target),zoom:target.id==='construction'?16.8:18,pitch:map.getPitch(),duration:850})};
  return <section className="survey-panel" aria-label="잠실 배치 검증" data-selected-feature={item.id} onWheelCapture={e=>e.stopPropagation()} onMouseDownCapture={e=>e.stopPropagation()} onTouchStartCapture={e=>e.stopPropagation()}>
    <div className="survey-heading"><div><span>JAMSIL · FIELD NOTES 02A</span><h3>잠실 배치 검증</h3></div><button aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'접기':'상세'}</button></div>
    <p className="survey-caption">2026.01.21 항공영상 기준 · 정밀 3D 모델 전 단계</p>
    <div className="survey-actions"><button aria-pressed={enabled} onClick={()=>setEnabled(v=>!v)}>{enabled?'판독선 켜짐':'판독선 꺼짐'}</button><button aria-pressed={flat} onClick={()=>map.easeTo({center:[127.0719,37.5122],zoom:flat?18:17.35,pitch:flat?58:0,bearing:0,duration:750})}>{flat?'입체 시점':'위에서 대조'}</button></div>
    <div className="survey-items">{items.map(target=><button key={target.id} aria-pressed={item.id===target.id} onClick={()=>focus(target)}>{target.id==='construction'?'주경기장 공사':target.title}<span>{target.status}</span></button>)}</div>
    {expanded&&<div className="survey-detail"><strong>{item.title} <em>{item.status}</em></strong><p>{item.note}</p>{item.id==='scoreboard'&&<div className="survey-warning">3D 설치 보류 · 설치 높이 / 최신 규격 미검증</div>}<div className="survey-source-links">{surveySources.filter(s=>item.sources.includes(s.id)).map(source=><a key={source.id} href={source.url} target="_blank" rel="noreferrer">{source.title} ↗</a>)}</div></div>}
    <div className="survey-facts"><span>좌·우 <b>100m</b></span><span>중앙 <b>125m</b></span><a href={surveySources.find(s=>s.id==='archive').url} target="_blank" rel="noreferrer">규격 출처 ↗</a></div>
    <small>영상 위치 정확도 8.47m(제공자 표기) + 판독 오차.<br/>점선은 배치 검토용이며 실측·준공 모델이 아닙니다.</small>
  </section>
}
