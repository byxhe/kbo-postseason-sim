import React, {useRef, useEffect} from 'react';

export default function NationalScene({children,onStep,onSelect,parks,zoom}) {
  const host=useRef(null), current=useRef({onStep,onSelect,parks,zoom});
  current.current={onStep,onSelect,parks,zoom};
  useEffect(()=>{
    const el=host.current;let last=0,pinchDistance=0;const pointers=new Map();
    function wheel(e){e.preventDefault();if(Date.now()-last<190)return;last=Date.now();const c=current.current;
      if(c.zoom<1.2&&e.deltaY<0){const nodes=[...el.querySelectorAll('.map-pin')];let best=null,dist=Infinity;nodes.forEach(n=>{const r=n.getBoundingClientRect(),d=Math.hypot(r.x+r.width/2-e.clientX,r.y+r.height/2-e.clientY);if(d<dist){best=n;dist=d}});const p=c.parks.find(g=>g.park===best?.getAttribute('aria-label'));if(p)c.onSelect(p,true);}
      c.onStep(e.deltaY<0?1:-1);
    }
    function down(e){pointers.set(e.pointerId,[e.clientX,e.clientY]);if(pointers.size===2){const [a,b]=[...pointers.values()];pinchDistance=Math.hypot(a[0]-b[0],a[1]-b[1])}}
    function move(e){if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,[e.clientX,e.clientY]);if(pointers.size===2){const [a,b]=[...pointers.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(Math.abs(d-pinchDistance)>25){current.current.onStep(d>pinchDistance?1:-1);pinchDistance=d}}}
    function up(e){pointers.delete(e.pointerId)}
    el.addEventListener('wheel',wheel,{passive:false});el.addEventListener('pointerdown',down);el.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);
    return()=>{el.removeEventListener('wheel',wheel);el.removeEventListener('pointerdown',down);el.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up)};
  },[]);
  return <div className="national-scene" ref={host} data-zoom={zoom}>{children}<div className="country-caption"><span>KOREA, ONE BALLPARK AT A TIME</span><h2>우리의 야구는,<br/>여기서 시작됩니다.</h2><p>구장을 고르고 휠 또는 +로 가까이.<br/>전국에서 그라운드까지, 한 번의 여행.</p></div></div>
}
