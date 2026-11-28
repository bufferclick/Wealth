// A camera for any bounded 2D surface. Artwork and hit targets can share its
// transform or use screenAt() to stay the same size while the camera zooms.
export function camera(surface, world, redraw, layout){
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  let width=0,height=0,x=0,y=0,zoom=1,min=.3,max=3,frame=0;
  const pointers=new Map();
  function draw(){
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      world.style.transform=`translate3d(${Math.round(x)}px,${Math.round(y)}px,0) scale(${zoom})`;
      redraw(api);
    });
  }
  function bounds(){
    const area=layout(width,height).bounds;
    x=clamp(x,width/2-area.right*zoom,width/2-area.left*zoom);
    y=clamp(y,height/2-area.bottom*zoom,height/2-area.top*zoom);
  }
  function center(px,py,atX=width/2,atY=height/2){x=atX-px*zoom;y=atY-py*zoom;bounds();draw();}
  function measure(reset){
    const px=(width/2-x)/zoom,py=(height/2-y)/zoom;
    width=surface.clientWidth;height=surface.clientHeight;
    if(!width||!height)return;
    const home=layout(width,height);
    ({min,max}=home);
    if(reset){zoom=clamp(home.zoom,min,max);center(home.x,home.y,width/2,height*(home.centerY??.5));}
    else{zoom=clamp(zoom,min,max);center(px,py);}
  }
  function pan(dx,dy){x+=dx;y+=dy;bounds();draw();}
  function scaleTo(target,anchorX=width/2,anchorY=height/2){
    const next=clamp(target,min,max),ratio=next/zoom;
    x=anchorX-(anchorX-x)*ratio;y=anchorY-(anchorY-y)*ratio;zoom=next;bounds();draw();
  }
  const api={
    home:()=>measure(true),center,zoomBy:ratio=>scaleTo(zoom*ratio),
    get zoom(){return zoom;},get min(){return min;},get max(){return max;},
    screenAt:(wx,wy)=>({x:x+wx*zoom,y:y+wy*zoom}),
  };
  const pair=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)});
  const point=e=>({x:e.clientX,y:e.clientY});
  surface.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.target.closest('button,a,[data-ui]')||pointers.size===2)return;
    pointers.set(e.pointerId,point(e));surface.setPointerCapture(e.pointerId);surface.classList.add('dragging');
  });
  surface.addEventListener('pointermove',e=>{
    const previous=pointers.get(e.pointerId);if(!previous)return;
    const current=point(e),other=pointers.size===2?[...pointers].find(([id])=>id!==e.pointerId)[1]:null;
    pointers.set(e.pointerId,current);
    if(!other){pan(current.x-previous.x,current.y-previous.y);return;}
    const before=pair(previous,other),after=pair(current,other),rect=surface.getBoundingClientRect();
    const next=clamp(zoom*after.d/Math.max(1,before.d),min,max),ratio=next/zoom;
    x=after.x-rect.left-(before.x-rect.left-x)*ratio;y=after.y-rect.top-(before.y-rect.top-y)*ratio;zoom=next;bounds();draw();
  });
  const end=e=>{pointers.delete(e.pointerId);surface.classList.toggle('dragging',pointers.size!==0);};
  for(const name of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(name,end);
  surface.addEventListener('wheel',e=>{
    if(e.target.closest('[data-ui]'))return;
    e.preventDefault();const r=surface.getBoundingClientRect(),delta=e.deltaMode===1?e.deltaY*18:e.deltaY;
    scaleTo(zoom*Math.exp(clamp(-delta*.0018,-.55,.55)),e.clientX-r.left,e.clientY-r.top);
  },{passive:false});
  surface.addEventListener('keydown',e=>{
    if(e.target!==surface)return;
    const move={ArrowLeft:[55,0],ArrowRight:[-55,0],ArrowUp:[0,55],ArrowDown:[0,-55]}[e.key];
    if(move)pan(...move);
    else if(e.key==='+'||e.key==='=')api.zoomBy(1.25);
    else if(e.key==='-')api.zoomBy(.8);
    else if(e.key==='0')api.home();
    else return;
    e.preventDefault();
  });
  new ResizeObserver(()=>{if(width&&height)measure(false);else measure(true);}).observe(surface);
  return api;
}
