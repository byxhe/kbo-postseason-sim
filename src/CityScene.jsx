import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { stadiumProfiles } from './stadiumProfiles';
import { addLandmarks } from './stadiumLandmarks';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// A procedural miniature, not a survey of the actual stadium neighborhood.
export default function CityScene({ selected, zoom, running, live, resetKey, onZoomChange, onExit }) {
  const host = useRef(null);
  const api = useRef(null);
  const latest = useRef({selected, running, live, onZoomChange, onExit});
  const [failed, setFailed] = useState(false);
  latest.current = {selected, running, live, onZoomChange, onExit};
  useEffect(() => {
    const container = host.current;
    const profile=stadiumProfiles[selected.id]||stadiumProfiles.jamsil;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({antialias:true, alpha:false}); }
    catch { setFailed(true); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor('#e1eaeb');
    container.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-label', '드래그로 회전하고 스크롤로 확대하는 3D 야구장 도시');
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-90,90,70,-70,.1,600);
    camera.position.set(102,116,130);
    const controls = new OrbitControls(camera,renderer.domElement);
    controls.target.set(0,0,0);
    controls.enableDamping=true;
    controls.dampingFactor=.08;
    controls.minZoom=.65; controls.maxZoom=2.6;
    camera.zoom=zoom;
    let reportedZoom=zoom;
    controls.addEventListener('change',()=>{if(Math.abs(camera.zoom-reportedZoom)>.015){reportedZoom=camera.zoom;latest.current.onZoomChange?.(camera.zoom)}});
    const leaveOnWheel=e=>{if(e.deltaY>0&&camera.zoom<.7)latest.current.onExit?.()};renderer.domElement.addEventListener('wheel',leaveOnWheel,{passive:true});
    controls.minPolarAngle=.22; controls.maxPolarAngle=1.22;
    controls.maxTargetRadius=90;
    const hemi=new THREE.HemisphereLight('#fffdf5','#a9b7ab',2.1);scene.add(hemi);
    const sun=new THREE.DirectionalLight('#fff8ed',2.3);sun.position.set(-65,110,45);sun.castShadow=true;
    sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-130,right:130,top:130,bottom:-130,near:1,far:300});sun.shadow.normalBias=.08;sun.shadow.bias=-.0003;scene.add(sun);
    const materials=new Map();
    const mat=c=>{if(!materials.has(c))materials.set(c,new THREE.MeshLambertMaterial({color:c}));return materials.get(c)};
    const boxGeo=new THREE.BoxGeometry(1,1,1);
    const world=new THREE.Group();scene.add(world);
    function box(x,y,z,w,h,d,color,parent=world){const m=new THREE.Mesh(boxGeo,mat(color));m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m}
    function mesh(geo,color,x,y,z,parent=world){const m=new THREE.Mesh(geo,mat(color));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m}
    function flat(points,color,y=.15,parent=world){const shape=new THREE.Shape();points.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();const m=mesh(new THREE.ShapeGeometry(shape),color,0,y,0,parent);m.rotation.x=-Math.PI/2;return m}
    box(0,-2.5,0,250,5,210,'#d7d5bd');box(0,.02,0,250,.15,210,'#e5e5cd');
    const roads=[-103,87];
    roads.forEach(x=>{box(x,.24,0,8,.15,205,'#c7cabf');for(let z=-98;z<103;z+=7)box(x,.34,z,.22,.03,2.7,'#fbf9e7')});
    [-57,76].forEach(z=>{box(0,.24,z,248,.16,7,'#c7cabf');for(let x=-120;x<125;x+=7)box(x,.35,z,2.7,.02,.22,'#fbf9e7')});
    let seed=812;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
    const foliage=new THREE.IcosahedronGeometry(1,0);
    function tree(x,z,size=1){box(x,1.1,z,.45,2.2,.45,'#ae9b7a');mesh(foliage,['#86a98b','#729b80','#a1b491'][Math.floor(rand()*3)],x,3.1*size,z).scale.set(1.6*size,2.1*size,1.6*size)}
    for(let z=-90;z<98;z+=8){tree(-96,z,.85);tree(80,z,.85)}
    for(let x=-88;x<77;x+=8){tree(x,68,.8);if(!profile.hills)tree(x,-50,.85)}
    // Quiet Korean neighborhood blocks: apartments, shops, roof terraces.
    function building(x,z,w,d,h,i){
      const walls=['#f3eddc','#eee6d7','#e7e4d3','#f5efdf','#e0e4d8'][i%5];
      box(x,.4,z,w+1,.5,d+1,'#d6d7c4');box(x,h/2+.6,z,w,h,d,walls);
      box(x,h+.9,z,w+.6,.65,d+.6,i%3===0?'#cf997b':'#bec9bb');
      box(x,h+1.4,z,w-1,.45,d-1,'#dbe0cd');
      if(i%3===0){const roof=mesh(new THREE.CylinderGeometry(0,1,1,4),'#dba37d',x,h+2,z);roof.scale.set(w*.76,2.8,d*.76);roof.rotation.y=Math.PI/4;}
      else {box(x+1,h+1.9,z,2,1,2,'#e5e4d4');box(x-2,h+1.7,z+1,1.5,.5,2.5,'#829e9d')}
      for(let y=2.4;y<h;y+=2.7)for(let q=-w/2+1.2;q<w/2-.5;q+=2.1){box(x+q,y,z+d/2+.06,.8,1.1,.1,'#8fa9aa');box(x+q,y,z-d/2-.06,.8,1.1,.1,'#8fa9aa')}
      for(let y=2.4;y<h;y+=2.7)for(let q=-d/2+1.2;q<d/2-.5;q+=2.2){box(x+w/2+.06,y,z+q,.1,1.1,.8,'#8fa9aa');box(x-w/2-.06,y,z+q,.1,1.1,.8,'#8fa9aa')}
      if(i%4===0)box(x,2,z+d/2+.7,w*.8,.4,1.4,'#c39c76');
    }
    let b=0;
    for(let x=-86;x<=117;x+=14)for(let z=-92;z<=101;z+=14){if(selected.id==='cheongna'&&x<94)continue;if(z<0&&(selected.id==='jamsil'||profile.hills)&&x<94)continue;if(Math.abs(z)<82&&x<94)continue;const h=6+Math.floor(rand()*4)*(selected.id==='busan'||selected.id==='suwon'?5:2.8);building(x,z,7+rand()*2,7+rand()*2,h,b++);if(b%2===0)tree(x+5,z+4,.85)}
    // Stadium bowl with individually stepped seating and radial aisles.
    const park=new THREE.Group();park.position.x=20;world.add(park);
    const corners=profile.shape==='octagon'?8:profile.shape==='angular'?12:0;
    function outline(a,rx,rz){const step=corners?Math.PI*2/corners:1;const f=corners?Math.cos(step/2)/Math.cos(((a%step)+step)%step-step/2):1;return [Math.cos(a)*rx*f,Math.sin(a)*rz*f]}
    function boundary(rx,rz,hole=false){const path=hole?new THREE.Path():new THREE.Shape();for(let i=0;i<=160;i++){const a=(hole?-1:1)*i/160*Math.PI*2;const [x,z]=outline(a,rx,rz);if(i)path.lineTo(x,z);else path.moveTo(x,z)}path.closePath();return path}

    function ellipse(rx,rz,color,y){const s=new THREE.Shape();s.absellipse(0,0,rx,rz,0,Math.PI*2,false,0);const m=mesh(new THREE.ShapeGeometry(s),color,0,y,-2,park);m.rotation.x=-Math.PI/2;return m}
    ellipse(48,38,'#d4d5be',.4);ellipse(38,28,'#86ae72',.6);
    for(let k=0;k<5;k++){
      const outerX=40+k*1.5,outerZ=30+k*1.5;
      const s=boundary(outerX,outerZ);
      const hole=boundary(outerX-1.65,outerZ-1.65,true);s.holes.push(hole);
      const ring=mesh(new THREE.ExtrudeGeometry(s,{depth:1.5,bevelEnabled:false,curveSegments:80}),k%2?'#eae8d4':'#f6f2df',0,1.8+k*1.15,-2,park);ring.rotation.x=-Math.PI/2;
      for(let a=0;a<Math.PI*2;a+=.034){const idx=Math.round(a/.034);const color=idx%12<2?'#f6f0dc':(k>2?profile.upper:profile.seat);const [cx,cz]=outline(a,outerX-.8,outerZ-.8);const chair=box(cx,3.38+k*1.15,-2+cz,.85,.3,.85,color,park);chair.rotation.y=-a;}
    }
    // Exterior columns and an airy roof over the home plate stands.
    for(let a=0;a<Math.PI*2;a+=.15){const [cx,cz]=outline(a,46.3,36.3);box(cx,3.5,-2+cz,.65,6.5,.65,'#ece9d6',park)}
    for(let a=.15;a<Math.PI-.1;a+=.12){const [cx,cz]=outline(a,44,34);const m=box(cx,8.3,-2+cz,4.9,.45,5,profile.roof,park);m.rotation.y=-a;}
    // Alternating mow stripes, infield dirt, foul lines and bases.
    for(let z=-25;z<22;z+=5){const w=2*Math.sqrt(Math.max(0,1-((z+2)/28)**2))*36;box(0,.64,z,w,.04,2.5,'#92b97d',park)}
    flat([[0,21],[-18,3],[0,-15],[18,3]],'#d5af7e',.75,park);
    flat([[0,16],[-13,3],[0,-10],[13,3]],'#8ab471',.78,park);
    function line(points,color,width=.12){for(let i=1;i<points.length;i++){const [x1,z1]=points[i-1],[x2,z2]=points[i];const m=box((x1+x2)/2,.85,(z1+z2)/2,width,.05,Math.hypot(x2-x1,z2-z1),color,park);m.rotation.y=Math.atan2(x2-x1,z2-z1)}}
    line([[-30,-10],[0,21],[30,-10]],'#fff7df');
    [[0,20],[-17,3],[0,-14],[17,3]].forEach(([x,z])=>{const m=box(x,.9,z,1,.12,1,'#fffbed',park);m.rotation.y=Math.PI/4});
    mesh(new THREE.CylinderGeometry(2,2,.2,32),'#d5af7e',0,.92,3,park);box(0,1.04,3,1,.05,.3,'#fff4dc',park);
    // Dugouts, light towers, and the actual scene scoreboard.
    [-1,1].forEach(sign=>{box(sign*25,1.5,15,9,2,3,'#e4e4d0',park);box(sign*25,2.7,15,10,.4,4,'#628b86',park)});
    for(const [x,z] of (selected.id==='gocheok'?[]:[[-40,-22],[40,-22],[-37,24],[37,24]])){box(x,11,z,.6,21,.6,'#ececdc',park);box(x,21,z,7,2.5,.7,'#dedfce',park);for(let i=0;i<5;i++)box(x-2.6+i*1.3,21,z+.45,.8,1.6,.2,'#fffbea',park)}
    box(0,8,-37,22,10,1.6,'#3e5f54',park);[-8,8].forEach(x=>box(x,3.7,-37,.8,7,.8,'#668477',park));
    const scoreCanvas=document.createElement('canvas');scoreCanvas.width=768;scoreCanvas.height=320;const scoreTexture=new THREE.CanvasTexture(scoreCanvas);scoreTexture.colorSpace=THREE.SRGBColorSpace;
    const screen=new THREE.Mesh(new THREE.PlaneGeometry(20.8,8.7),new THREE.MeshBasicMaterial({map:scoreTexture}));screen.position.set(0,8.1,-36.12);park.add(screen);
    function scoreboard(data){const ctx=scoreCanvas.getContext('2d');ctx.fillStyle='#203e34';ctx.fillRect(0,0,768,320);ctx.fillStyle='#8fb798';ctx.font='22px sans-serif';ctx.textAlign='center';ctx.fillText('BALLPARK  •  DEMO',384,48);ctx.fillStyle='#fff8dc';ctx.font='bold 89px sans-serif';ctx.fillText(data.live?`${data.selected.a}  ${data.selected.as} : ${data.selected.bs}  ${data.selected.b}`:`${data.selected.a}  VS  ${data.selected.b}`,384,160);ctx.font='28px sans-serif';ctx.fillStyle='#cbd5a9';ctx.fillText(data.live?data.selected.inning+'  |  PLAY BALL':'NEXT GAME  •  18:30',384,235);ctx.font='20px sans-serif';ctx.fillText(data.selected.park,384,287);scoreTexture.needsUpdate=true}
    scoreboard(latest.current);
    const players=[];
    function person(x,z,color){const p=new THREE.Group();p.position.set(x,1,z);park.add(p);box(-.22,.35,0,.3,.7,.33,'#f8f0d9',p);box(.22,.35,0,.3,.7,.33,'#f8f0d9',p);box(0,1,0,.9,.85,.5,color,p);mesh(new THREE.SphereGeometry(.4,8,6),'#e4b895',0,1.7,0,p);mesh(new THREE.SphereGeometry(.43,8,4,0,Math.PI*2,0,Math.PI/2),'#345260',0,1.8,0,p);box(0,1.8,.3,.7,.12,.45,'#345260',p);const arm=box(-.6,1,0,.25,.8,.25,color,p);players.push({p,x,z,arm});return p}
    [[0,3],[0,23],[-17,1],[17,1],[-9,-8],[12,-8],[-23,-13],[0,-23],[23,-13]].forEach(([x,z],i)=>person(x,z,i===1?'#b84b59':'#fcf6df'));
    const ball=mesh(new THREE.SphereGeometry(.23,8,6),'#fffdf2',0,2.3,4,park);
    // People on the promenade, little buses and neighborhood cars.
    for(let i=0;i<22;i++){const angle=rand()*Math.PI*2;const x=Math.cos(angle)*49,z=Math.sin(angle)*39-2;box(x,1,z,.5,1.2,.5,['#d5a07c','#5e8e89','#e5c680'][i%3]);mesh(new THREE.SphereGeometry(.3,6,4),'#e8bd96',x,1.85,z)}
    const cars=[];for(let i=0;i<12;i++){const x=i%2?54:58,z=-78+i*13;const g=new THREE.Group();g.position.set(x,0,z);world.add(g);box(0,1,0,1.5,1.2,3,['#f7f0dc','#9eb6b5','#d7a688'][i%3],g);box(0,1.7,-.2,1.3,.65,1.5,'#d9e4df',g);cars.push(g)}
    const {dome}=addLandmarks({id:selected.id,profile,world,park,box,mesh,flat,tree,mat});
    let width=0,height=0;
    const resize=()=>{width=container.clientWidth;height=container.clientHeight;if(!width||!height)return;const aspect=width/height;const view=aspect<.8?108:88;camera.left=-view*aspect;camera.right=view*aspect;camera.top=view;camera.bottom=-view;camera.setViewOffset(width,height,width>760?Math.max(0,(width-760)*.2):0,0,width,height);camera.updateProjectionMatrix();renderer.setSize(width,height)};
    const observer=new ResizeObserver(resize);observer.observe(container);resize();
    const viewState={destination:null};
    controls.addEventListener('start',()=>{viewState.destination=null});
    api.current={camera,controls,scoreboard,viewState,reset:()=>{viewState.destination=new THREE.Vector3(102,116,130);controls.target.set(0,0,0);camera.zoom=1;camera.updateProjectionMatrix();controls.update()}};
    let frame,last=0,elapsed=0;const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function animate(time){frame=requestAnimationFrame(animate);if(time-last<32)return;const dt=Math.min((time-last)/1000,.1);last=time;if(dome){const opacity=1-THREE.MathUtils.smoothstep(camera.zoom,1.12,1.75)*.93;dome.userData.materials.forEach(m=>m.opacity=opacity);container.dataset.roofOpacity=opacity.toFixed(2)}container.dataset.cameraZoom=camera.zoom.toFixed(2);if(viewState.destination){camera.position.lerp(viewState.destination,reduced?1:.09);if(camera.position.distanceTo(viewState.destination)<.1)viewState.destination=null}ball.visible=latest.current.live;if(latest.current.running&&!reduced){elapsed+=dt;cars.forEach((c,i)=>c.position.z=((elapsed*(i%2?2:-2)+i*13+160)%160)-80);if(latest.current.live){players.forEach(({p,arm},i)=>{p.position.y=1+Math.sin(elapsed*2+i)*.07;arm.rotation.x=i===0?Math.sin(elapsed*2)*.8:.1});ball.position.z=3+(elapsed%3)/3*18;ball.position.y=2.5+Math.sin((elapsed%3)/3*Math.PI)*2;}}controls.update();renderer.render(scene,camera)}
    frame=requestAnimationFrame(animate);
    return()=>{cancelAnimationFrame(frame);observer.disconnect();controls.dispose();scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){const all=Array.isArray(o.material)?o.material:[o.material];all.forEach(m=>{m.map?.dispose();m.dispose()})}});scoreTexture.dispose();renderer.dispose();renderer.domElement.remove();api.current=null};
  },[selected.id]);
  useEffect(()=>{if(api.current){api.current.camera.zoom=zoom;api.current.camera.updateProjectionMatrix()}},[zoom,selected.id]);
  useEffect(()=>{if(api.current){api.current.scoreboard({selected,live});const i=['jamsil','incheon','daejeon','daegu','busan','gwangju','changwon','suwon','gocheok'].indexOf(selected.id);const angle=.55+(Math.max(0,i)%5)*.22;api.current.viewState.destination=new THREE.Vector3(Math.sin(angle)*165,116,Math.cos(angle)*165);api.current.controls.target.set(0,0,0);api.current.controls.update()}},[selected,live]);
  useEffect(()=>{api.current?.reset()},[resetKey]);
  return <div className="city-scene" ref={host}>{failed&&<div className="webgl-fallback">3D 화면을 표시하려면 WebGL을 지원하는 브라우저가 필요합니다.<br/>구장 선택과 경기 센터는 계속 이용할 수 있습니다.</div>}</div>;
}
