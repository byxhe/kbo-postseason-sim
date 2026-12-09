// Georeferenced review data, NOT surveyed architectural geometry.
// Pixels are in the 1000×1000 export, excluding the review screenshot's 40px header.
export const imageryExtent = [14145289.24609692,4510453.42171151,14145869.15817064,4511033.333785232];
export const imageryUrl = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?'+new URLSearchParams({bbox:imageryExtent.join(','),bboxSR:'3857',imageSR:'3857',size:'1000,1000',format:'jpg',f:'image'});
export function pixelToLngLat([x,y]){
  const mx=imageryExtent[0]+x/1000*(imageryExtent[2]-imageryExtent[0]);
  const my=imageryExtent[3]-y/1000*(imageryExtent[3]-imageryExtent[1]);
  return [mx/6378137*180/Math.PI,(2*Math.atan(Math.exp(my/6378137))-Math.PI/2)*180/Math.PI];
}
export const surveySources = [
  {id:'imagery',title:'Esri 항공영상 · 2026-01-21',url:imageryUrl,date:'2026-01-21',kind:'imagery',note:'Vantor / WV02 · 원본 해상도 0.5m · 제공자 정확도 8.47m. 수작업 판독 오차와 구조물 기울어짐은 별도.'},
  {id:'archive',title:'서울기록원 · 잠실 필드 규격',url:'https://archives.seoul.go.kr/contents/baseball',date:null,kind:'official',note:'좌우 100m, 중앙 125m. 펜스 2.6m는 설계 설명이며 다른 서울시 자료의 2.7m와 상충.'},
  {id:'vr',title:'서울시 항공 VR · 외야 전광판 대조',url:'https://stadium.seoul.go.kr/digital-archive/sports-complex-aerial-vr',date:null,kind:'official-visual',note:'외야 중앙 전광판과 관중석 형태 대조. 촬영일 미공개, 현재 공정 확인에는 사용하지 않음.'},
  {id:'screen',title:'전광판 교체 보도 · 2009-07-17',url:'https://www.sportsworldi.com/newsView/20090716004802',date:'2009-07-17',kind:'historical-report',note:'30×10m 교체 계획. 현재 준공 치수로 확정하지 않음.'},
  {id:'construction',title:'서울시 주경기장 리모델링 · 2026-07-24',url:'https://news.seoul.go.kr/citybuild/archives/44562',date:'2026-07-24',kind:'official',note:'사업 안내 기준일. 크레인 위치·현재 공정률을 의미하지 않음.'}
];
export const surveyItems = [
  {id:'home',title:'홈플레이트',type:'Point',pixels:[532,415],status:'영상 판독',sources:['imagery','vr'],note:'내야 다이아몬드 꼭짓점을 판독한 위치. 측량 좌표가 아니며 절대 위치 오차가 있습니다.'},
  {id:'outfield',title:'외야 펜스',type:'LineString',pixels:[[343,518],[344,553],[353,590],[374,623],[404,650],[437,667],[473,676],[513,674],[550,661],[581,641],[605,614],[621,579]],status:'영상 판독',sources:['imagery'],note:'보이는 경계를 수작업 판독했습니다. 중앙부는 전광판 그림자로 불명확하며 정밀 모델 경계로 승인하지 않았습니다.'},
  {id:'stands',title:'관중석 외곽',type:'LineString',pixels:[[264,489],[269,447],[285,401],[311,359],[348,321],[390,292],[438,273],[485,267],[535,274],[582,294],[625,326],[660,366],[683,413],[696,464],[697,514],[688,561],[667,607],[633,648],[591,679],[540,699],[487,709],[436,703],[388,686],[345,658],[309,620],[283,574],[269,530],[264,489]],status:'영상 판독',sources:['imagery','vr'],note:'상공에서 보이는 외곽 윤곽입니다. 지붕/관중석의 높이·기울기·열 간격은 미확인이라 입체 구조를 생성하지 않습니다.'},
  {id:'scoreboard',title:'중앙 전광판',type:'LineString',pixels:[[402,684],[465,704]],anchor:[434,694],status:'위치 후보',sources:['imagery','vr','screen'],note:'외야 중앙 구조물을 항공 VR과 대조한 후보 위치입니다. 영상에서 지붕·그림자와 겹쳐 양 끝점을 확정하지 못했습니다. 30×10m는 2009년 보도 규격, 설치 높이는 미확인입니다.',widthM:30,heightM:10,baseElevationM:null,geometryApproved:false},
];
export const constructionSite={id:'construction',title:'올림픽주경기장 리모델링',coordinates:[127.0727,37.5157],status:'사업 안내',sources:['construction'],note:'서울시 사업 안내(2026-07-24). 공사 대상 위치만 표시하며 공사 경계·장비 배치·현재 공정은 미확인입니다.'};
export const surveyCollection={type:'FeatureCollection',features:surveyItems.map(item=>({type:'Feature',id:item.id,geometry:{type:item.type,coordinates:item.type==='Point'?pixelToLngLat(item.pixels):item.pixels.map(pixelToLngLat)},properties:{id:item.id,title:item.title,status:item.status,color:item.id==='scoreboard'?'#d69b45':item.id==='stands'?'#789dc3':'#fff7ce'}}))};
surveyCollection.features.push({type:'Feature',id:constructionSite.id,geometry:{type:'Point',coordinates:constructionSite.coordinates},properties:{id:constructionSite.id,title:constructionSite.title,status:constructionSite.status,color:'#d69b45'}});
export function itemCoordinates(item){return item.coordinates||pixelToLngLat(item.anchor|| (item.type==='Point'?item.pixels:item.pixels[Math.floor(item.pixels.length/2)]));}
export const reviewBounds=[[127.0703,37.5109],[127.0735,37.5135]];
