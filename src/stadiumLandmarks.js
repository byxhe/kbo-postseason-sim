import * as THREE from 'three';

export function addLandmarks({id,profile,world,park,box,mesh,flat,tree,mat}) {
  function oval(x,z,rx,rz,color,y=.7,parent=world){const s=new THREE.Shape();s.absellipse(0,0,rx,rz,0,Math.PI*2);const m=mesh(new THREE.ShapeGeometry(s),color,x,y,z,parent);m.rotation.x=-Math.PI/2;return m}
  function ring(x,z,rx,rz,depth,color,height=3){const s=new THREE.Shape();s.absellipse(0,0,rx,rz,0,Math.PI*2);const h=new THREE.Path();h.absellipse(0,0,rx-depth,rz-depth,0,Math.PI*2,true);s.holes.push(h);const m=mesh(new THREE.ExtrudeGeometry(s,{depth:height,bevelEnabled:false,curveSegments:48}),color,x,.6,z);m.rotation.x=-Math.PI/2;return m}
  function label(text,x,y,z,w=30,color='#355448'){const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=160;const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,1024,160);ctx.textAlign='center';ctx.fillStyle='#fff8e6';ctx.font='bold 46px sans-serif';ctx.fillText(text,512,100);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(w,w*160/1024),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));m.position.set(x,y,z);world.add(m);return m}
  function beam(a,b,width,color,parent=world){const va=new THREE.Vector3(...a),vb=new THREE.Vector3(...b),m=mesh(new THREE.CylinderGeometry(width,width,va.distanceTo(vb),6),color,0,0,0,parent);m.position.copy(va.add(vb).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize());return m}
  function crane(x,z,h=29,angle=.3){const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=angle;world.add(g);box(0,h/2,0,1.4,h,1.4,'#d6a94e',g);for(let y=2;y<h;y+=3){beam([-.7,y,-.71],[.7,y+2.5,-.71],.09,'#b0883e',g);box(0,y,0,1.7,.15,1.7,'#f2c969',g)}box(7,h,0,26,.7,1,'#edbb58',g);box(-7,h-1,0,4,2,2.5,'#929889',g);box(1,h-1,1,2,2,2,'#ecbf69',g);beam([0,h+4,0],[20,h,0],.08,'#847e64',g);beam([0,h+4,0],[-6,h,0],.08,'#847e64',g);box(17,h-7,0,.1,14,.1,'#7c7d6b',g);box(17,h-14,0,1,.5,.5,'#d3a24b',g);return g}
  function fence(x,z,w,d){for(let a=-w/2;a<w/2;a+=3){box(x+a,1.6,z-d/2,2.8,2.6,.3,'#b1c0b5');box(x+a,1.6,z+d/2,2.8,2.6,.3,'#b1c0b5')}for(let a=-d/2;a<d/2;a+=3){box(x-w/2,1.6,z+a,.3,2.6,2.8,'#b1c0b5');box(x+w/2,1.6,z+a,.3,2.6,2.8,'#b1c0b5')}}
  function excavator(x,z){box(x,1,z,4,1.1,2.5,'#626c60');box(x,2,z,2.5,1.4,2,'#e3b354');box(x-.4,3,z,1.4,1.5,1.8,'#8caca5');beam([x+1,2.5,z],[x+4,5,z],.3,'#e0ac49');beam([x+4,5,z],[x+6,1.3,z],.25,'#e0ac49');box(x+6,.8,z,1.5,.8,2,'#bc964c')}
  function football(x,z,rx=26,rz=32){ring(x,z,rx,rz,5,'#d4dbd1',5);oval(x,z,rx-5,rz-5,'#b88775');box(x,.8,z,(rx-8)*2,.1,(rz-9)*2,'#8aaf79');for(const dx of [-1,1])box(x+dx*(rx-8),.92,z,.13,.06,(rz-9)*2,'#f6f4d9');for(const dz of [-1,1])box(x,.92,z+dz*(rz-9),(rx-8)*2,.06,.13,'#f6f4d9');box(x,.92,z,(rx-8)*2,.06,.13,'#f6f4d9')}
  function practice(x,z){ring(x,z,25,23,3,'#d0d7cb',2);oval(x,z,22,20,'#82aa70');flat([[x,z+13],[x-10,z+3],[x,z-7],[x+10,z+3]],'#c9a679',.82);flat([[x,z+10],[x-7,z+3],[x,z-4],[x+7,z+3]],'#89ae76',.86)}
  function arena(x,z,size=16,color='#c2d3d0'){mesh(new THREE.CylinderGeometry(size,size,5,48),'#e5e5d6',x,3,z);const m=mesh(new THREE.SphereGeometry(1,36,16,0,Math.PI*2,0,Math.PI/2),color,x,5,z);m.scale.set(size,6,size)}

  let dome=null;
  if(id==='gocheok'){
    const roofMat=new THREE.MeshLambertMaterial({color:'#d6dfe2',transparent:true,opacity:1,side:THREE.DoubleSide,depthWrite:false});
    dome=new THREE.Group();park.add(dome);
    const shell=new THREE.Mesh(new THREE.SphereGeometry(1,72,32,0,Math.PI*2,0,Math.PI/2),roofMat);shell.scale.set(48,25,38);shell.position.set(0,8,-2);dome.add(shell);shell.renderOrder=4;
    const ribsMat=new THREE.MeshLambertMaterial({color:'#aebdc1',transparent:true,opacity:1,depthWrite:false});
    for(let a=0;a<Math.PI*2;a+=Math.PI/12){const points=[];for(let t=0;t<=32;t++){const p=t/32*Math.PI/2;points.push(new THREE.Vector3(Math.cos(a)*48.15*Math.sin(p),8+25.15*Math.cos(p),-2+Math.sin(a)*38.15*Math.sin(p)))}const rib=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),32,.15,4,false),ribsMat);rib.renderOrder=5;dome.add(rib)}
    for(const latitude of [1.03,1.27,1.47]){const points=[];for(let i=0;i<=72;i++){const a=i/72*Math.PI*2;points.push(new THREE.Vector3(Math.cos(a)*48.2*Math.sin(latitude),8+25.2*Math.cos(latitude)+Math.sin(a*2)*.7,-2+Math.sin(a)*38.2*Math.sin(latitude)))}const rib=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),72,.22,4,false),ribsMat);rib.renderOrder=5;dome.add(rib)}
    for(let a=0;a<Math.PI*2;a+=.13){box(Math.cos(a)*46.5,5,-2+Math.sin(a)*36.5,.8,8,.8,'#cad5d4',park)}
    box(-70,.2,0,15,.2,170,'#9acbd1');box(-58,.4,0,7,.3,170,'#b9c99e');box(-70,2,36,30,1.3,10,'#d8ddce');label('고척교',-68,6,39,14);label('ANYANGCHEON · 안양천',-73,1.5,-51,23);
    box(-40,5,-58,22,9,13,'#e8e2ce');box(-40,10,-58,23,.7,14,'#869e9d');label('동양미래대학교',-40,12,-51,22);
    label('GOCHEOK SKY DOME',20,9,38,29);
    dome.userData.materials=[roofMat,ribsMat];
  }
  if(id==='jamsil'){
    const x=-53,z=-15;
    box(x,.3,z,69,.3,91,'#d2c2a2');ring(x,z,30,39,6,'#d4d8ca',8);oval(x,z,24,33,'#c4ab89',.85);
    for(let a=0;a<Math.PI*2;a+=.17){box(x+Math.cos(a)*29,6,z+Math.sin(a)*38,.5,11,.5,'#dde0d2')}
    for(let i=0;i<8;i++){box(x-17+i*4.8,1.2,z+5,1.5,.6,28,'#a59d86');box(x+8,2,z-22+i*2.5,14,.6,1.4,'#b6b6a6')}
    fence(x,z,68,90);crane(x-24,z-26,35,.6);crane(x+25,z+29,27,-1.1);excavator(x-9,z+14);excavator(x+10,z-11);
    label('올림픽주경기장 · 리모델링 중',x,13,z+37,38,'#8e754b');arena(-47,65,14,'#acbec6');
    box(0,.2,-94,250,.3,24,'#9ccbd0');box(0,.45,-78,250,.5,7,'#bbcc9d');label('한강 · HAN RIVER',-35,2,-87,30);
  }
  if(id==='incheon'){
    football(-53,-10,28,35);
    for(let a=0;a<Math.PI*2;a+=.16){const points=[[Math.cos(a)*29-53,7,Math.sin(a)*36-10],[Math.cos(a+.16)*29-53,7,Math.sin(a+.16)*36-10],[Math.cos(a+.08)*23-53,11,Math.sin(a+.08)*30-10]];const geo=new THREE.BufferGeometry().setFromPoints(points.map(v=>new THREE.Vector3(...v)));geo.setIndex([0,1,2]);geo.computeVertexNormals();const m=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({color:'#f3f1e2',side:THREE.DoubleSide}));world.add(m)}
    label('문학경기장',-53,12,25,23);
  }
  if(profile.secondary==='baseball'){practice(-54,-8);label(profile.neighbor.split(' · ')[0],-54,8,17,24);arena(-50,57,12,'#c6d2d1')}
  if(id==='daejeon'){box(29,5,-18,13,8,.8,'#3e5e57',park);label('MONSTER WALL',49,10,-17,14);box(0,10,33,35,1,7,'#5a6e70',park)}
  if(id==='busan'){arena(-53,-10,25,'#b2c8d3');label('사직실내체육관',-53,13,11,27)}
  if(id==='suwon'){football(-53,-23,26,31);arena(-52,42,17);label('수원종합운동장',-53,10,6,27)}
  if(profile.hills){for(let i=0;i<7;i++){const hill=mesh(new THREE.IcosahedronGeometry(1,1),'#a9bf98',-105+i*33,1,-72);hill.scale.set(23,10+i%3*3,18);for(let j=0;j<4;j++)tree(-109+i*33+j*5,-64,.9)}}
  if(id==='cheongna'){
    park.visible=false;box(0,.32,-2,184,.5,130,'#cdbb9b');fence(0,0,188,137);
    ring(32,0,43,34,3,'#aaa995',2.6);oval(32,0,38,29,'#bda889',.75);
    for(let a=0;a<Math.PI*2;a+=.19){const x=32+Math.cos(a)*42,z=Math.sin(a)*33;box(x,7,z,1.2,14,1.2,'#a6aaa1');box(x,14,z,1.5,.5,1.5,'#c5c4b2')}
    for(let k=0;k<4;k++){const y=3+k*3.4;ring(32,0,43,34,3,'#b2b3a3',.7).position.y=y;}
    // Steel roof skeleton, deliberately incomplete rather than a finished dome.
    for(let x=-27;x<=27;x+=9){const points=[];for(let j=0;j<=24;j++){const t=j/24*Math.PI;points.push(new THREE.Vector3(32+x,13+19*Math.sin(t),Math.cos(t)*30))}const m=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),24,.32,5,false),mat('#929e9c'));world.add(m)}
    for(let y=2;y<20;y+=4){box(-49,y,-4,57,.7,68,'#b6b7a8');for(let x=-73;x<-21;x+=9)for(let z=-32;z<31;z+=10)box(x,y+2,z,.8,4,.8,'#969e98')}
    crane(-77,29,35,.4);crane(-12,-40,40,1.2);crane(74,21,35,-1.3);crane(28,-43,32,.1);
    for(let i=0;i<8;i++){box(-25+i*9,.9,53,6,1,3,'#a0a99e');box(-82,1.7,-50+i*5,8,2.5,3,'#d4dad0')}
    excavator(20,12);excavator(47,-10);label('SSG 청라돔 · 공사 중',33,20,34,45,'#8d754c');label('STARFIELD CHEONGNA',-49,24,31,43,'#68786e');
  }
  return {dome};
}
