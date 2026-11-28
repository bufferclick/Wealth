'use strict';
(() => {
const $ = id => document.getElementById(id);
const fmt = new Intl.NumberFormat();
const ORES = [
  {id:'stone-tailings', name:'Stone Tailings', tier:'Common', price:2, weight:29},
  {id:'iron-fines', name:'Iron Fines', tier:'Common', price:5, weight:30},
  {id:'copper-grit', name:'Copper Grit', tier:'Common', price:7, weight:23},
  {id:'cobalt-geode', name:'Cobalt Geode', tier:'Uncommon', price:16, weight:10},
  {id:'ember-seam', name:'Ember Seam', tier:'Rare', price:30, weight:6},
  {id:'trace-gold', name:'Trace Gold', tier:'Rare', price:44, weight:2}
];
const SAVE = 'wealth:blackstone-yard:v1';
const CAP = 100, CHARGE = 20, COST = 5, CYCLE = 3000;
const clamp = (n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const safeInt = (n,max=1e9)=>typeof n==='number'&&Number.isFinite(n)?clamp(Math.floor(n),0,max):0;
let state={energy:20, coins:0, cycles:0, running:false, ore:Object.fromEntries(ORES.map(o=>[o.id,0]))};
try {
  const saved=JSON.parse(localStorage.getItem(SAVE));
  if(saved&&typeof saved==='object')state={energy:safeInt(saved.energy,CAP),coins:safeInt(saved.coins),cycles:safeInt(saved.cycles),running:saved.running===true,ore:Object.fromEntries(ORES.map(o=>[o.id,safeInt(saved.ore?.[o.id])]))};
} catch { /* A corrupt or unavailable save does not prevent play. */ }
let elapsed=0, selected=null, lastDrop=null, flashUntil=0, dirty=true;
const save=()=>{try{localStorage.setItem(SAVE,JSON.stringify(state));}catch{/* Local storage may be blocked. */}};
function announce(text){$('activity-text').textContent=text;}
const stats=()=>ORES.reduce((acc,o)=>({qty:acc.qty+state.ore[o.id],value:acc.value+state.ore[o.id]*o.price}),{qty:0,value:0});
const active=()=>state.running&&state.energy>=COST;
const controls=Array.from(document.querySelectorAll('[data-sell]'));
const oreList=$('ore-list');
oreList.innerHTML=ORES.map(o=>`<li class="ore"><img src="assets/icons/mining/${o.id}.png" alt=""><div class="ore-info"><b>${o.name}</b><small>${o.tier} · ${o.price} coin</small></div><strong data-qty="${o.id}">0</strong><button type="button" data-unit="${o.id}" aria-label="Sell one ${o.name}" disabled>Sell 1</button></li>`).join('');
const rows=new Map(ORES.map(o=>[o.id,[oreList.querySelector(`[data-qty="${o.id}"]`),oreList.querySelector(`[data-unit="${o.id}"]`)]]));
function paintHUD(){
  const stock=stats();
  $('credits').textContent=fmt.format(state.coins); $('power').textContent=state.energy; $('stored').textContent=fmt.format(stock.qty);
  $('power-fill').style.setProperty('--fill',`${state.energy}%`); $('power-meter').setAttribute('aria-valuenow',state.energy);
  $('inventory-badge').textContent=stock.qty; $('sell-value').textContent=`${fmt.format(stock.value)} COIN`; $('inventory-value').textContent=`${fmt.format(stock.value)} coin`;
  $('generate').disabled=state.energy===CAP;
  $('drill-state').textContent=active()?'MINING':state.running?'NEEDS POWER':'IDLE';
  $('map-state').textContent=active()?'DRILL ACTIVE':state.running?'AWAITING POWER':'YARD ONLINE';
  $('drill-copy').textContent=state.running&&!active()?'Crank the dynamo to resume mining.':'Uses 5 energy per mining cycle.';
  $('drill-progress').hidden=!active();
  $('toggle-drill').innerHTML=state.running?'Stop mining <span aria-hidden="true">■</span>':'Start mining <span aria-hidden="true">▶</span>';
  controls.forEach(b=>{b.disabled=!stock.qty;b.textContent=stock.qty?`Sell all ore · ${fmt.format(stock.value)} coin`:'Sell all ore';});
  ORES.forEach(o=>{const [qty,btn]=rows.get(o.id);qty.textContent=fmt.format(state.ore[o.id]);btn.disabled=!state.ore[o.id];});
}
function update(){save();paintHUD();dirty=true;}
function setTab(tab){const inv=tab==='inv';$('tab-ops').setAttribute('aria-pressed',String(!inv));$('tab-inv').setAttribute('aria-pressed',String(inv));$('operations').hidden=inv;$('inventory').hidden=!inv;}
$('tab-ops').addEventListener('click',()=>setTab('ops'));
$('tab-inv').addEventListener('click',()=>setTab('inv'));
$('generate').addEventListener('click',()=>{
  const charge=Math.min(CHARGE,CAP-state.energy); if(!charge)return;
  state.energy+=charge;flashUntil=performance.now()+600;
  announce(`Dynamo cranked: +${charge} energy.${state.running?' Drill running.':''}`);update();
});
$('toggle-drill').addEventListener('click',()=>{
  state.running=!state.running;elapsed=0;
  announce(state.running?(active()?'Deepcore Drill online. The first ore drop takes 3 seconds.':'Drill ready. Generate energy to start boring.'):'Deepcore Drill stopped.');update();
});
function sell(id){
  if(id){
    const ore=ORES.find(o=>o.id===id);if(!ore||!state.ore[id])return;
    state.ore[id]--;state.coins+=ore.price;announce(`Sold 1 ${ore.name} for ${ore.price} coin.`);
  }else{
    const {qty,value}=stats();if(!qty)return;
    ORES.forEach(o=>state.ore[o.id]=0);state.coins+=value;announce(`Sold ${fmt.format(qty)} ${qty===1?'unit':'units'} of ore for ${fmt.format(value)} coin.`);
  }
  update();
}
controls.forEach(b=>b.addEventListener('click',()=>sell()));
oreList.addEventListener('click',e=>{const button=e.target.closest('[data-unit]');if(button)sell(button.dataset.unit);});
function completeCycle(){
  if(!active())return;
  let pick= Math.random()*100, ore=ORES[1];
  if(state.cycles>0)for(const o of ORES){pick-=o.weight;if(pick<0){ore=o;break;}}
  state.energy-=COST; state.ore[ore.id]++;state.cycles++;
  lastDrop={id:ore.id,until:performance.now()+1100};
  announce(`Recovered 1 ${ore.name}.${active()?'':' Drill waiting for more energy.'}`);update();
}
let prev=performance.now();
document.addEventListener('visibilitychange',()=>{prev=performance.now();dirty=true;});
setInterval(()=>{
  const now=performance.now(), delta=Math.min(CYCLE,now-prev);prev=now;
  if(document.hidden||!active())return;
  elapsed+=delta;
  if(elapsed>=CYCLE){elapsed-=CYCLE;completeCycle();}
  const pct=Math.round(elapsed/CYCLE*100);
  $('drill-fill').style.setProperty('--fill',`${pct}%`);$('drill-progress').setAttribute('aria-valuenow',pct);
},60);
paintHUD();

// Build a pixel-aligned map using the existing Groundwork tiles and three station sprites.
const tileIds={earth:'terrain/packed-earth',gravel:'terrain/quarry-gravel',basalt:'terrain/basalt-ground',slag:'terrain/clinker-yard',steel:'terrain/riveted-steel',brick:'terrain/foundry-brick',concrete:'terrain/poured-concrete',grate:'terrain/iron-grating',edge:'plot/plot-edge',corner:'plot/plot-corner',hazard:'plot/hazard-edge',hazardCorner:'plot/hazard-corner',conveyor:'plot/conveyor-belt',drain:'plot/drain-channel',anchor:'plot/machine-anchor',foundation:'plot/plot-foundation',loading:'plot/loading-marker'};
const baseSprites={generator:'sprites/mining/crank-dynamo',drill:'sprites/mining/deepcore-drill-idle',drilling:'sprites/mining/deepcore-drill-mining-strip',sell:'sprites/mining/ore-exchange',anvil:'icons/forge/anvil',charcoal:'icons/forge/forge-charcoal',chest:'icons/treasure-chest',rubble:'icons/mining/stone-tailings',ore:'icons/iron-ore'};
const sources={...Object.fromEntries(Object.entries(tileIds).map(([k,v])=>[k,`textures/${v}`])),...baseSprites,...Object.fromEntries(ORES.map(o=>[o.id,`icons/mining/${o.id}`]))};
const images={};let mapReady=false;
const W=576,H=352,T=16, cols=W/T, rowsY=H/T;
const coords={generator:{x:152,y:151,labelY:202},drill:{x:288,y:140,labelY:202},sell:{x:424,y:151,labelY:202}};
const mapBg=document.createElement('canvas');mapBg.width=W;mapBg.height=H;
const bg=mapBg.getContext('2d');bg.imageSmoothingEnabled=false;
function px(ctx,x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
function poly(ctx,points,color){ctx.fillStyle=color;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();}
function sprite(ctx,img,x,y,w=16,h=w){if(images[img])ctx.drawImage(images[img],x,y,w,h);}
function tile(id,x,y,quarter=0){if(!images[id]){px(bg,x*T,y*T,T,T,'#454749');return;}if(!quarter){sprite(bg,id,x*T,y*T);return;}
  bg.save();bg.translate(x*T+8,y*T+8);bg.rotate(quarter*Math.PI/2);sprite(bg,id,-8,-8);bg.restore();
}
function seeded(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function buildMap(){
  const random=seeded(1169);
  for(let y=0;y<rowsY;y++)for(let x=0;x<cols;x++){
    let id='gravel';
    const ridge=3+Math.round(Math.cos(x*.35)+Math.sin(x*.7)*.7);
    const next=20+Math.round(Math.sin(x*.42)*1.4);
    if(y<=ridge||x<2||x>33||y>=next)id='basalt';
    else if(y>=16||x<4)id=random()<.3?'gravel':'earth';
    else if((x+y)%5===1&&random()>.45)id='slag';
    tile(id,x,y,Math.floor(random()*4));
  }
  // Stacked quarry ledges follow the upper excavation line.
  for(let x=0;x<cols;x++){
    const yy=16*(3+Math.round(Math.cos(x*.35)+Math.sin(x*.7)*.7))+10;
    px(bg,x*T,yy,16,5,'#2b3039');px(bg,x*T,yy+5,16,4,'#232833');px(bg,x*T,yy-1,16,1,'#666974');
    if(x%3!==1){px(bg,x*T+3,yy+3,4,3,'#50545e');px(bg,x*T+12,yy+5,3,3,'#353a45');}
  }
  // Service lane behind and under the equipment building.
  for(let x=0;x<cols;x++){
    tile('brick',x,18);tile('brick',x,19);
    px(bg,x*T,18*T,16,1,'#85715c');px(bg,x*T,19*T+15,16,1,'#877561');
    if(x%3===0){px(bg,x*T,18*T+15,9,1,'#a69a6e');}
  }
  for(let y=5;y<=17;y++)for(let x=4;x<=31;x++){
    const top=y===5,bottom=y===17,left=x===4,right=x===31;
    if((top||bottom)&&(left||right))tile('corner',x,y,top?(left?0:1):(left?3:2));
    else if(top||bottom||left||right)tile('edge',x,y,top?0:right?1:bottom?2:3);
    else tile(y>=14?'steel':'concrete',x,y);
  }
  // Three machine pads; the center one is surrounded by safety markings.
  for(const [idx,o] of [[5,'steel'],[14,'foundation'],[23,'brick']]){
    for(let y=6;y<=13;y++)for(let x=idx;x<=Math.min(30,idx+8);x++){
      if(idx===14){
        const top=y===6,bottom=y===13,left=x===idx,right=x===idx+8;
        if((top||bottom)&&(left||right))tile('hazardCorner',x,y,top?(left?0:1):(left?3:2));
        else if(top||bottom||left||right)tile('hazard',x,y,top?0:right?1:bottom?2:3);
        else tile(o,x,y);
      }else tile(o,x,y);
    }
  }
  for(let x=9;x<=26;x++)tile('conveyor',x,14);
  for(let x=6;x<=29;x++){
    if(x%5<3)tile('drain',x,16);
    else tile('steel',x,16);
  }
  [[7,7],[12,7],[7,12],[12,12],[15,7],[21,7],[15,12],[21,12],[24,7],[29,7],[25,12],[29,12]].forEach(([x,y])=>tile('anchor',x,y));
  [[4,14],[31,14],[6,15],[29,15]].forEach(([x,y])=>tile('loading',x,y));
  // Main power conduit, inset under the dynamo.
  px(bg,104,162,52,4,'#35302b');px(bg,105,162,49,1,'#bc8653');px(bg,105,164,50,1,'#75604b');
  for(let i=0;i<4;i++)px(bg,109+i*10,162,1,3,'#272b30');
  // Marker lamps and bedrock rubble around the tycoon lot.
  for(const [x,y] of [[65,82],[506,82],[65,280],[506,280],[79,226],[481,226]]){
    px(bg,x,y,5,6,'#29252c');px(bg,x+1,y,3,3,'#daab60');px(bg,x+2,y,2,1,'#ffe0a0');
  }
  for(let i=0;i<28;i++){
    let x=Math.floor(random()*(W-12)),y=Math.floor(random()*(H-12));
    if(x>52&&x<522&&y>76&&y<315)continue;
    sprite(bg,x%3?'rubble':'ore',x,y,11+Math.floor(random()*10));
  }
  for(const [id,x,y,size] of [['chest',89,117,21],['chest',455,111,22],['rubble',107,246,16],['ore',452,247,16],['charcoal',193,258,15],['anvil',389,249,19]])sprite(bg,id,x,y,size);
  for(const [x,y] of [[54,145],[518,147],[54,202],[518,209]]){
    px(bg,x,y,6,22,'#493e39');px(bg,x+1,y,4,20,'#6e6658');px(bg,x+1,y+2,4,2,'#b19770');
  }
  mapReady=true;dirty=true;
}
Promise.all(Object.entries(sources).map(([key,path])=>new Promise(resolve=>{
  const im=new Image();im.onload=()=>{images[key]=im;resolve();};im.onerror=resolve;im.src=`assets/${path}.png`;
}))).then(buildMap);

const viewport=$('viewport'), canvas=$('map'), ctx=canvas.getContext('2d');
const scene=document.createElement('canvas');scene.width=W;scene.height=H;const sc=scene.getContext('2d');sc.imageSmoothingEnabled=false;
let vw=0,vh=0,dpr=1,fit=1, initialized=false;
let camera={x:W/2,y:H/2,z:1};
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const pinButtons=Array.from(document.querySelectorAll('.map-pin'));
const selectedColor={generator:'#e0b476',drill:'#c1ddaf',sell:'#f4ca81'};
function viewportSize(){
  const {width,height}=viewport.getBoundingClientRect();if(!width||!height)return;
  const previous=fit;
  vw=width;vh=height;dpr=Math.min(devicePixelRatio||1,2);
  const floor=Math.min(vw/W,vh/H);
  fit=vw<600?Math.min(vw/(W*.82),vh/H):Math.max(floor,Math.min(vw/(W*.91),vh/(H*.9)));
  canvas.width=Math.max(1,Math.round(vw*dpr));canvas.height=Math.max(1,Math.round(vh*dpr));
  camera.z=initialized?clamp(camera.z*fit/previous,fit*.58,fit*3.5):fit;
  initialized=true;bound();pins();
}
function bound(){camera.x=clamp(camera.x,0,W);camera.y=clamp(camera.y,0,H);}
function screen(x,y){return [vw/2+(x-camera.x)*camera.z,vh/2+(y-camera.y)*camera.z];}
function worldAt(x,y){return [camera.x+(x-vw/2)/camera.z,camera.y+(y-vh/2)/camera.z];}
let lastZoom='';
function pins(){
  dirty=true;
  for(const btn of pinButtons){
    const pos=coords[btn.dataset.station];const [x,y]=screen(pos.x,pos.labelY);
    btn.style.setProperty('--x',`${Math.round(x)}px`);btn.style.setProperty('--y',`${Math.round(y)}px`);
    btn.hidden=x<0||y<0||x>vw||y>vh;
  }
  const label=`${Math.round(camera.z/fit*100)}%`;
  if(lastZoom!==label){$('zoom-label').textContent=label;lastZoom=label;}
  $('zoom-in').disabled=camera.z>=fit*3.5-.001;$('zoom-out').disabled=camera.z<=fit*.58+.001;
}
function zoom(factor,x=vw/2,y=vh/2){
  const [ax,ay]=worldAt(x,y);
  camera.z=clamp(camera.z*factor,fit*.58,fit*3.5);
  camera.x=ax-(x-vw/2)/camera.z;camera.y=ay-(y-vh/2)/camera.z;bound();pins();
}
function recenter(){camera={x:W/2,y:H/2,z:fit};pins();}
function pan(dx,dy){camera.x-=dx/camera.z;camera.y-=dy/camera.z;bound();pins();}
function select(id){
  selected=id;dirty=true;setTab('ops');
  pinButtons.forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.station===id)));
  document.querySelectorAll('.station').forEach(el=>el.classList.toggle('selected',el.id===`station-${id}`));
  if(window.matchMedia('(max-width:760px)').matches)$(`station-${id}`).scrollIntoView({behavior:reduced.matches?'auto':'smooth',block:'nearest'});
}
pinButtons.forEach(b=>b.addEventListener('click',()=>select(b.dataset.station)));
$('zoom-in').addEventListener('click',()=>zoom(1.22));$('zoom-out').addEventListener('click',()=>zoom(1/1.22));$('recenter').addEventListener('click',recenter);
viewport.addEventListener('wheel',e=>{
  e.preventDefault();const r=viewport.getBoundingClientRect();
  const steps=e.deltaMode===1?e.deltaY*16:e.deltaMode===2?e.deltaY*vh:e.deltaY;
  zoom(Math.exp(-clamp(steps,-240,240)*.002),e.clientX-r.left,e.clientY-r.top);
},{passive:false});
viewport.addEventListener('keydown',e=>{
  if(e.target!==viewport)return;
  const step=e.shiftKey?46:24;
  const actions={ArrowUp:()=>pan(0,step),ArrowDown:()=>pan(0,-step),ArrowLeft:()=>pan(step,0),ArrowRight:()=>pan(-step,0),w:()=>pan(0,step),s:()=>pan(0,-step),a:()=>pan(step,0),d:()=>pan(-step,0),'+':()=>zoom(1.22),'=':()=>zoom(1.22),'-':()=>zoom(1/1.22),'0':recenter};
  if(actions[e.key]){e.preventDefault();actions[e.key]();}
});
const touches=new Map(); let travel=0,multi=false,pressedPin=null;
const pointerPosition=e=>{const rect=viewport.getBoundingClientRect();return {x:e.clientX-rect.left,y:e.clientY-rect.top};};
function pair(){const [a,b]=[...touches.values()];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};}
viewport.addEventListener('pointerdown',e=>{
  if(e.target.closest('.map-tools button')||e.button!==0||touches.size>1)return;
  if(!touches.size){travel=0;multi=false;pressedPin=e.target.closest('.map-pin')?.dataset.station??null;}
  else multi=true;
  touches.set(e.pointerId,pointerPosition(e));
  viewport.setPointerCapture(e.pointerId);viewport.classList.add('grabbing');
});
viewport.addEventListener('pointermove',e=>{
  if(!touches.has(e.pointerId))return;
  const before=touches.get(e.pointerId), after=pointerPosition(e);
  if(touches.size===2){
    const old=pair();touches.set(e.pointerId,after);const current=pair();
    const [ax,ay]=worldAt(old.x,old.y);
    camera.z=clamp(camera.z*(current.d/old.d),fit*.58,fit*3.5);
    camera.x=ax-(current.x-vw/2)/camera.z;camera.y=ay-(current.y-vh/2)/camera.z;bound();pins();
  }else{
    touches.set(e.pointerId,after);const dx=after.x-before.x,dy=after.y-before.y;
    travel+=Math.hypot(dx,dy);pan(dx,dy);
  }
});
function release(e,tap){
  if(!touches.has(e.pointerId))return;
  const up=pointerPosition(e);
  if(tap&&touches.size===1&&!multi&&travel<6){
    const [x,y]=worldAt(up.x,up.y);
    const id=pressedPin??Object.keys(coords).find(id=>Math.abs(coords[id].x-x)<30&&Math.abs(coords[id].y-y)<32);
    if(id)select(id);
  }
  touches.delete(e.pointerId);if(!touches.size)viewport.classList.remove('grabbing');
}
viewport.addEventListener('pointerup',e=>release(e,true));viewport.addEventListener('pointercancel',e=>release(e,false));viewport.addEventListener('lostpointercapture',e=>release(e,false));
new ResizeObserver(viewportSize).observe(viewport);
viewportSize();

function drawStation(id,time){
  const {x,y}=coords[id]; const isDrill=id==='drill';
  const size=isDrill?76:79;
  const xx=Math.round(x-size/2),yy=Math.round(y-size/2);
  // Pixel-corner shadow plate keeps each building grounded on the tiles.
  poly(sc,[[x-34,y+25],[x+31,y+25],[x+36,y+32],[x+30,y+36],[x-32,y+36],[x-38,y+30]],'#171d2580');
  if(id===selected){
    for(const [i,j,dirX,dirY] of [[-34,-34,1,1],[34,-34,-1,1],[-34,36,1,-1],[34,36,-1,-1]]){
      px(sc,x+i+(dirX<0?-7:0),y+j,8,1,selectedColor[id]);px(sc,x+i,y+j+(dirY<0?-6:0),1,7,selectedColor[id]);
    }
  }
  if(isDrill&&active()&&images.drilling&&!reduced.matches){const f=Math.floor(time/126)%4;sc.drawImage(images.drilling,f*64,0,64,64,xx,yy,size,size);}
  else sprite(sc,id,xx,yy,size);
  if(isDrill&&active()){
    px(sc,x-1,y-24,2,2,'#b4f8b8');
    if(!reduced.matches&&Math.floor(time/85)%3===0)px(sc,x+8,y+33,2,1,'#ffdc94');
  }
  if(id==='generator'&&time<flashUntil&&!reduced.matches){
    const fade=Math.round((flashUntil-time)/600*8);
    px(sc,x+22,y-17-fade,1,5,'#b2efbd');px(sc,x+20,y-15-fade,5,1,'#d6ffd0');px(sc,x+28,y-11-fade,2,2,'#b9e99d');
  }
}
let outside=null,lastPaint=-Infinity,wasAnimating=false;
function frame(time){
  requestAnimationFrame(frame);if(document.hidden||!initialized)return;
  const animating=Boolean(lastDrop&&lastDrop.until>time)||(!reduced.matches&&(active()||time<flashUntil));
  if(!dirty&&!(wasAnimating&&!animating)&&(!animating||time-lastPaint<38))return;
  dirty=false;wasAnimating=animating;lastPaint=time;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.imageSmoothingEnabled=false;
  ctx.fillStyle='#313841';ctx.fillRect(0,0,vw,vh);
  if(!mapReady)return;
  if(!outside&&images.basalt)outside=ctx.createPattern(images.basalt,'repeat');
  sc.clearRect(0,0,W,H);sc.drawImage(mapBg,0,0);
  if(active()){
    const shift=reduced.matches?0:Math.floor(time/62)%16;
    for(let j=0;j<17;j++)px(sc,144+j*16+shift,238,3,1,'#c8b278');
  }
  Object.keys(coords).forEach(id=>drawStation(id,time));
  if(lastDrop&&lastDrop.until>time){
    const elapsed=1-(lastDrop.until-time)/1100,x=289+Math.round(elapsed*33),y=218-Math.round((reduced.matches?0:Math.sin(elapsed*Math.PI))*15);
    px(sc,x,y+12,15,2,'#202633a0');sprite(sc,lastDrop.id,x,y,14);
  }
  const [left,top]=screen(0,0);
  ctx.save();ctx.translate(Math.round(left*dpr)/dpr,Math.round(top*dpr)/dpr);ctx.scale(camera.z,camera.z);
  if(outside){ctx.fillStyle=outside;const x=Math.floor(-left/camera.z)-2,y=Math.floor(-top/camera.z)-2;ctx.fillRect(x,y,vw/camera.z+4,vh/camera.z+4);}
  ctx.drawImage(scene,0,0);ctx.restore();
}
requestAnimationFrame(frame);
})();
