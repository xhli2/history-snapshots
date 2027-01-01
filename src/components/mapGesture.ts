import {useEffect,useRef,useState,type RefObject} from 'react';

type Point={x:number;y:number};
type Apply=(ratio:number,anchor:Point)=>void;
export function useMapGesture(ref:RefObject<SVGSVGElement>,apply:Apply){
  const callback=useRef(apply);
  callback.current=apply;
  useEffect(()=>{
    const svg=ref.current;
    if(!svg)return;
    let frame=0,ratio=1,distance=0,anchor:Point;
    function schedule(factor:number,x:number,y:number){
      ratio*=factor;
      anchor={x,y};
      if(frame)return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        const matrix=svg!.getScreenCTM();
        if(matrix)callback.current(ratio,new DOMPoint(anchor.x,anchor.y).matrixTransform(matrix.inverse()));
        ratio=1;
      });
    }
    function wheel(e:WheelEvent){
      if(!e.deltaY)return;
      e.preventDefault();
      const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?300:1);
      schedule(Math.exp(-Math.min(200,Math.max(-200,dy))*(e.ctrlKey ? .006 : .00165)),e.clientX,e.clientY);
    }
    function pinch(e:TouchEvent){
      if(e.touches.length!==2){distance=0;return}
      e.preventDefault();
      const [a,b]=Array.from(e.touches);
      const next=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
      if(next && distance)schedule(next/distance,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);
      distance=next;
    }
    svg.addEventListener('wheel',wheel,{passive:false});
    const types=['touchstart','touchmove','touchend','touchcancel'] as const;
    for(const t of types)svg.addEventListener(t,pinch,{passive:false});
    return ()=>{
      cancelAnimationFrame(frame);
      svg.removeEventListener('wheel',wheel);
      for(const t of types)svg.removeEventListener(t,pinch);
    };
  },[ref]);
}

export function useSheetZoom(scale:number,set:(n:number)=>void,size:number,height:number,x:number,y:number,key:string){
  const ref=useRef<SVGSVGElement>(null);
  const [pin,place]=useState<{key:string;x:number;y:number}>();
  const left=pin?.key===key?pin.x:x,top=pin?.key===key?pin.y:y;
  useEffect(()=>place(undefined),[key]);
  useMapGesture(ref,(factor,p)=>{
    const next=Math.min(6,Math.max(1,Math.round(scale*factor*100)/100));
    if(next===scale)return;
    const position=(a:number,start:number,max:number)=>Math.max(0,Math.min(max-max/next,a-(a-start)*scale/next));
    place({key,x:position(p.x,left,size),y:position(p.y,top,height)});
    set(next);
  });
  return {ref,left,top,choose:(n:number)=>{place(undefined);set(n)}};
}
