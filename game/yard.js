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
const GUIDE='wealth:forge-guide:v1';
const lessons=[
  {title:'Take a few steps',copy:'Tap the baseplate to walk. On desktop, you can also use WASD or the arrow keys.',action:'move'},
  {title:'Power the yard',copy:'Press the Dynamo to open its menu, then choose Generate energy.',action:'power',target:'generator',hint:'Generate energy to charge the drill.'},
  {title:'Mine your first ore',copy:'Close the generator menu and press the Drill. Start mining and wait for an ore drop.',action:'mine',target:'drill',hint:'Start the drill. The first drop takes about 3 seconds.'},
  {title:'Check your inventory',copy:'Open Inventory at the top of the screen to see what the drill recovered.',action:'inventory',target:'inventory'},
  {title:'Make your first sale',copy:'Visit the Ore Exchange and sell your ore for coin.',action:'sell',target:'sell',hint:'Sell your ore to finish your first shift.'},
  {title:'First shift complete',copy:'Keep the drill powered, collect ore, and sell it whenever you like.'}
];
let lesson=0, toastTimer;
try{const stored=localStorage.getItem(GUIDE);if(stored!==null)lesson=safeInt(Number(stored),lessons.length);}catch{}
function showGuide(){
  const current=lessons[lesson];$('tutorial').hidden=!current;
  document.querySelectorAll('.map-pin').forEach(pin=>pin.classList.toggle('is-target',pin.dataset.station===current?.target));
  $('open-inventory').classList.toggle('is-target',current?.target==='inventory');
  $('skip-tutorial').hidden=lesson>=lessons.length-1;
  let hint=current?.target===selected?current?.hint:null;
  $('menu-lesson').hidden=!hint;$('menu-lesson').textContent=hint||'';
  if(!current)return;
  $('lesson-title').textContent=current.title;$('lesson-copy').textContent=current.copy;
  const numbered=lessons.length-1;$('lesson-count').textContent=lesson===numbered?'COMPLETE':`${String(lesson+1).padStart(2,'0')} / ${String(numbered).padStart(2,'0')}`;
  $('lesson-progress').innerHTML=Array.from({length:numbered},(_,i)=>`<span class="${i<lesson?'done':i===lesson?'current':''}"></span>`).join('');
  $('finish-tutorial').hidden=lesson!==numbered;
}
function setLesson(next){lesson=next;try{localStorage.setItem(GUIDE,String(next));}catch{}showGuide();}
function advance(event){if(lessons[lesson]?.action===event)setLesson(lesson+1);}
function announce(text){
  $('activity-text').textContent=text;
  if($('machine-menu').open)$('menu-notice').textContent=text;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('activity-text').textContent='';},2800);
}
$('skip-tutorial').addEventListener('click',()=>setLesson(lessons.length));
$('finish-tutorial').addEventListener('click',()=>setLesson(lessons.length));
$('help').addEventListener('click',()=>{player.travel=0;setLesson(0);});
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
  $('menu-power').textContent=`${state.energy} / ${CAP}`; $('sell-value').textContent=`${fmt.format(stock.value)} coin`; $('inventory-value').textContent=`${fmt.format(stock.value)} coin`;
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
$('generate').addEventListener('click',()=>{
  const charge=Math.min(CHARGE,CAP-state.energy); if(!charge)return;
  state.energy+=charge;flashUntil=performance.now()+600;
  announce(`Dynamo cranked: +${charge} energy.${state.running?' Drill running.':''}`);advance('power');update();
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
  advance('sell');update();
}
controls.forEach(b=>b.addEventListener('click',()=>sell()));
oreList.addEventListener('click',e=>{const button=e.target.closest('[data-unit]');if(button)sell(button.dataset.unit);});
function completeCycle(){
  if(!active())return;
  let pick= Math.random()*100, ore=ORES[1];
  if(state.cycles>0)for(const o of ORES){pick-=o.weight;if(pick<0){ore=o;break;}}
  state.energy-=COST; state.ore[ore.id]++;state.cycles++;
  lastDrop={id:ore.id,until:performance.now()+1100};
  announce(`Recovered 1 ${ore.name}.${active()?'':' Drill waiting for more energy.'}`);advance('mine');update();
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
const tileIds={basalt:'terrain/basalt-ground',steel:'terrain/riveted-steel',brick:'terrain/foundry-brick',concrete:'terrain/poured-concrete',edge:'plot/plot-edge',corner:'plot/plot-corner',hazard:'plot/hazard-edge',hazardCorner:'plot/hazard-corner',conveyor:'plot/conveyor-belt',drain:'plot/drain-channel',anchor:'plot/machine-anchor',foundation:'plot/plot-foundation',loading:'plot/loading-marker'};
const baseSprites={generator:'sprites/mining/crank-dynamo',drill:'sprites/mining/deepcore-drill-idle',drilling:'sprites/mining/deepcore-drill-mining-strip',sell:'sprites/mining/ore-exchange',anvil:'icons/forge/anvil',charcoal:'icons/forge/forge-charcoal',chest:'icons/treasure-chest',ore:'icons/iron-ore'};
const sources={...Object.fromEntries(Object.entries(tileIds).map(([k,v])=>[k,`textures/${v}`])),...baseSprites,...Object.fromEntries(ORES.map(o=>[o.id,`icons/mining/${o.id}`]))};
const images={};let mapReady=false;
const W=576,H=512,T=16, cols=W/T, rowsY=H/T;
const layouts={
  landscape:{center:176, focusHeight:352, player:{x:289,y:261}, bounds:{left:76,right:500,top:92,bottom:274}, coords:{generator:{x:159,y:153,labelY:201},drill:{x:288,y:141,labelY:194},sell:{x:417,y:153,labelY:201}}},
  portrait:{center:239, focusHeight:401, player:{x:247,y:383}, bounds:{left:139,right:436,top:75,bottom:420}, coords:{generator:{x:219,y:125,labelY:163},drill:{x:320,y:222,labelY:263},sell:{x:351,y:338,labelY:379}}}
};
let layout=layouts.landscape, coords=layout.coords, portrait=false;
const mapBg=document.createElement('canvas');mapBg.width=W;mapBg.height=H;
const bg=mapBg.getContext('2d');bg.imageSmoothingEnabled=false;
function px(ctx,x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
function poly(ctx,points,color){ctx.fillStyle=color;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();}
function sprite(ctx,img,x,y,w=16,h=w){if(images[img])ctx.drawImage(images[img],x,y,w,h);}
function tile(id,x,y,quarter=0){if(!images[id]){px(bg,x*T,y*T,T,T,'#454749');return;}if(!quarter){sprite(bg,id,x*T,y*T);return;}
  bg.save();bg.translate(x*T+8,y*T+8);bg.rotate(quarter*Math.PI/2);sprite(bg,id,-8,-8);bg.restore();
}
function tileFrame(x0,y0,x1,y1,edge,corner,fill){
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const top=y===y0,bottom=y===y1,left=x===x0,right=x===x1;
    if((top||bottom)&&(left||right))tile(corner,x,y,top?(left?0:1):(left?3:2));
    else if(top||bottom||left||right)tile(edge,x,y,top?0:right?1:bottom?2:3);
    else tile(fill,x,y);
  }
}
function buildPortraitPlate(){
  px(bg,130,69,322,371,'#161e23bd');px(bg,128,69,320,366,'#2d3734');
  px(bg,130,431,316,4,'#526055');
  tileFrame(8,4,27,26,'edge','corner','concrete');
  for(let y=5;y<=11;y++)for(let x=9;x<=26;x++)tile('steel',x,y);
  tileFrame(16,10,25,17,'hazard','hazardCorner','foundation');
  for(let y=18;y<=25;y++)for(let x=15;x<=26;x++)tile('brick',x,y);
  for(let y=8;y<=23;y++)tile('conveyor',12,y,1);
  for(let y=9;y<=23;y+=2)tile('drain',10,y,1);
  [[9,5],[26,5],[9,25],[26,25],[16,9],[25,9],[16,18],[25,18],[15,24],[24,24]].forEach(([x,y])=>tile('anchor',x,y));
  [[9,13],[9,18],[13,23],[24,20]].forEach(([x,y])=>tile('loading',x,y));
  for(const [id,x,y,size] of [['chest',386,93,21],['chest',393,335,21],['ore',408,379,15],['charcoal',149,241,14],['anvil',260,365,21]])sprite(bg,id,x,y,size);
  for(const [x,y] of [[138,73],[431,73],[138,413],[431,413]]){px(bg,x,y,5,5,'#292329');px(bg,x+1,y,3,3,'#e0b26a');}
  for(let y=92;y<=419;y+=12)px(bg,228,y,1,4,'#a89470a0');
  bg.fillStyle='#899d89';bg.font='7px monospace';bg.fillText('F O R G E   /   P L O T   0 1',133,57);
}
function buildMap(){
  for(let y=0;y<rowsY;y++)for(let x=0;x<cols;x++)tile('basalt',x,y,(x*3+y*2)%4);
  // Ground outside the foundation stays quiet: only guide lines and survey marks.
  px(bg,0,0,W,H,'#14251e72');
  for(let x=0;x<W;x+=16)px(bg,x,0,1,H,'#1d2826a0');
  for(let y=0;y<H;y+=16)px(bg,0,y,W,1,'#1d2826a0');
  for(let x=0;x<W;x+=64)for(let y=0;y<H;y+=64){px(bg,x-2,y,5,1,'#647964');px(bg,x,y-2,1,5,'#647964');}
  if(portrait){buildPortraitPlate();mapReady=true;dirty=true;return;}
  px(bg,67,85,449,206,'#141d22ad');px(bg,64,83,448,207,'#262d31');
  px(bg,67,283,443,4,'#536053');px(bg,72,287,435,3,'#344138');
  for(let y=5;y<=17;y++)for(let x=4;x<=31;x++){
    const top=y===5,bottom=y===17,left=x===4,right=x===31;
    if((top||bottom)&&(left||right))tile('corner',x,y,top?(left?0:1):(left?3:2));
    else if(top||bottom||left||right)tile('edge',x,y,top?0:right?1:bottom?2:3);
    else tile(y>=14?'steel':'concrete',x,y);
  }
  for(const [ix,o] of [[5,'steel'],[14,'foundation'],[22,'brick']]){
    for(let y=6;y<=13;y++)for(let x=ix;x<=Math.min(30,ix+8);x++){
      if(ix===14){
        const top=y===6,bottom=y===13,left=x===ix,right=x===ix+7;
        if(x>ix+7)continue;
        if((top||bottom)&&(left||right))tile('hazardCorner',x,y,top?(left?0:1):(left?3:2));
        else if(top||bottom||left||right)tile('hazard',x,y,top?0:right?1:bottom?2:3);
        else tile(o,x,y);
      }else tile(o,x,y);
    }
  }
  for(let x=9;x<=26;x++)tile('conveyor',x,14);
  for(let x=6;x<=29;x++)tile(x%5<3?'drain':'steel',x,16);
  [[7,7],[12,7],[7,12],[12,12],[15,7],[20,7],[15,12],[20,12],[24,7],[29,7],[24,12],[29,12]].forEach(([x,y])=>tile('anchor',x,y));
  [[5,14],[30,14],[6,15],[29,15]].forEach(([x,y])=>tile('loading',x,y));
  for(let x=98;x<=468;x+=11){px(bg,x,253,4,1,'#9c8a63');px(bg,x,252,2,1,'#4e5650');}
  px(bg,106,156,53,4,'#322d2d');px(bg,107,156,50,1,'#bf8957');px(bg,107,158,51,1,'#75604b');
  for(let i=0;i<4;i++)px(bg,112+i*10,156,1,3,'#272b30');
  for(const [x,y] of [[75,88],[495,88],[75,270],[495,270],[91,222],[479,222]]){
    px(bg,x,y,5,6,'#2b2b2f');px(bg,x+1,y,3,3,'#d1a763');px(bg,x+2,y,2,1,'#ffe2a1');
  }
  for(const [id,x,y,size] of [['chest',91,113,21],['chest',452,108,20],['ore',446,243,15],['charcoal',174,241,14],['anvil',398,241,19]])sprite(bg,id,x,y,size);
  bg.fillStyle='#8a9b87';bg.font='7px monospace';bg.fillText('F O R G E   /   P L O T   0 1',69,73);
  mapReady=true;dirty=true;
}
Promise.all(Object.entries(sources).map(([key,path])=>new Promise(resolve=>{
  const im=new Image();im.onload=()=>{images[key]=im;resolve();};im.onerror=resolve;im.src=`assets/${path}.png`;
}))).then(buildMap);

const viewport=$('viewport'), canvas=$('map'), ctx=canvas.getContext('2d');
const scene=document.createElement('canvas');scene.width=W;scene.height=H;const sc=scene.getContext('2d');sc.imageSmoothingEnabled=false;
let vw=0,vh=0,dpr=1,fit=1, initialized=false;
let camera={x:W/2,y:layout.center,z:1};
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const pinButtons=Array.from(document.querySelectorAll('.map-pin'));
const selectedColor={generator:'#e0b476',drill:'#c1ddaf',sell:'#f4ca81'};
function viewportSize(){
  const {width,height}=viewport.getBoundingClientRect();if(!width||!height)return;
  const previous=fit;
  const compact=width<=620&&height>width*1.12;
  const changed=compact!==portrait;
  if(changed){portrait=compact;layout=portrait?layouts.portrait:layouts.landscape;coords=layout.coords;Object.assign(player,layout.player);route=[];if(mapReady)buildMap();}
  vw=width;vh=height;dpr=Math.min(devicePixelRatio||1,2);
  const floor=Math.min(vw/W,vh/layout.focusHeight);
  fit=portrait?Math.min(vw/348,vh/570):vw<600?Math.min(vw/(W*.84),vh/352):Math.max(floor,Math.min(vw/(W*.91),vh/(layout.focusHeight*.9)));
  canvas.width=Math.max(1,Math.round(vw*dpr));canvas.height=Math.max(1,Math.round(vh*dpr));
  if(!initialized||changed)camera={x:W/2,y:layout.center,z:fit};
  else camera.z=clamp(camera.z*fit/previous,fit*.58,fit*3.5);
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
function recenter(){camera={x:W/2,y:layout.center,z:fit};pins();}
function pan(dx,dy){camera.x-=dx/camera.z;camera.y-=dy/camera.z;bound();pins();}
const menu=$('machine-menu');
const menus={
  generator:['01 / POWER','Crank Dynamo','assets/sprites/mining/crank-dynamo.png'],
  drill:['02 / EXTRACTION','Deepcore Drill','assets/icons/mining/deepcore-drill.png'],
  sell:['03 / TRADE','Ore Exchange','assets/icons/gold-coin.png'],
  inventory:['CARRIED ITEMS','Ore Inventory','assets/icons/money-pouch.png']
};
let returnFocus=null,backdropPress=false;
function select(id){
  const entry=menus[id];if(!entry)return;
  held.clear();route=[];selected=id;dirty=true;backdropPress=false;
  document.querySelectorAll('.station').forEach(el=>{el.hidden=el.id!==`station-${id}`;});
  $('menu-label').textContent=entry[0];$('menu-title').textContent=entry[1];$('menu-image').src=entry[2];
  $('menu-notice').textContent='';
  if(!menu.open){returnFocus=document.activeElement;menu.showModal();}
  menu.querySelector('.close').focus();
  if(id==='inventory')advance('inventory');
  if(id==='generator'&&state.energy===CAP)advance('power');
  showGuide();
}
function outsideMenu(e){
  if(e.target!==menu)return false;
  const r=menu.getBoundingClientRect();
  return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;
}
menu.addEventListener('pointerdown',e=>{backdropPress=outsideMenu(e);});
menu.addEventListener('click',e=>{if(backdropPress&&outsideMenu(e))menu.close();backdropPress=false;});
menu.addEventListener('close',()=>{selected=null;dirty=true;showGuide();if(returnFocus?.isConnected&&!returnFocus.hidden)returnFocus.focus({preventScroll:true});});
$('open-inventory').addEventListener('click',()=>select('inventory'));
$('stockpile').addEventListener('click',()=>select('inventory'));
pinButtons.forEach(b=>b.addEventListener('click',()=>select(b.dataset.station)));
$('zoom-in').addEventListener('click',()=>zoom(1.22));$('zoom-out').addEventListener('click',()=>zoom(1/1.22));$('recenter').addEventListener('click',recenter);
viewport.addEventListener('wheel',e=>{
  if(e.ctrlKey||!menu.open){
    e.preventDefault();const r=viewport.getBoundingClientRect();
    const steps=e.deltaMode===1?e.deltaY*16:e.deltaMode===2?e.deltaY*vh:e.deltaY;
    zoom(Math.exp(-clamp(steps,-240,240)*.002),e.clientX-r.left,e.clientY-r.top);
  }
},{passive:false});

const player={...layout.player,facing:0,travel:0};
let route=[],walking=false;
const held=new Set();
const directions={arrowup:[0,-1],w:[0,-1],arrowdown:[0,1],s:[0,1],arrowleft:[-1,0],a:[-1,0],arrowright:[1,0],d:[1,0]};
function walkable(x,y){
  const {bounds}=layout;
  if(x<bounds.left||x>bounds.right||y<bounds.top||y>bounds.bottom)return false;
  return !Object.entries(coords).some(([id,c])=>Math.abs(c.x-x)<(id==='drill'?19:26)&&y>c.y-26&&y<c.y+27);
}
function setDestination(x,y){
  const {bounds}=layout;
  if(x<bounds.left||x>bounds.right||y<bounds.top||y>bounds.bottom)return;
  // A small grid routes touch movement around all three machines.
  const step=8,wide=1+Math.floor((bounds.right-bounds.left)/step),tall=1+Math.floor((bounds.bottom-bounds.top)/step);
  const cells=Array.from({length:wide*tall},(_,i)=>({x:bounds.left+(i%wide)*step,y:bounds.top+Math.floor(i/wide)*step}));
  const nearest=(x0,y0)=>{let best=-1,min=Infinity;cells.forEach((c,i)=>{const d=(c.x-x0)**2+(c.y-y0)**2;if(d<min&&walkable(c.x,c.y)){best=i;min=d;}});return best;};
  const start=nearest(player.x,player.y),target=nearest(x,y);if(target<0||start<0)return;
  const queue=[start], parents=new Int16Array(cells.length).fill(-1);parents[start]=start;
  for(let i=0;i<queue.length&&parents[target]===-1;i++){
    const here=queue[i], col=here%wide, row=Math.floor(here/wide);
    for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]){
      if(col+dx<0||col+dx>=wide||row+dy<0||row+dy>=tall)continue;
      const next=here+dx+dy*wide;
      if(parents[next]===-1&&walkable(cells[next].x,cells[next].y)){parents[next]=here;queue.push(next);}
    }
  }
  if(parents[target]===-1)return;
  const steps=[];for(let i=target;i!==start;i=parents[i])steps.push(cells[i]);
  steps.push(cells[start]);route=steps.reverse();if(walkable(x,y))route.push({x,y});dirty=true;
}
function moveFrame(seconds){
  const old=walking;walking=false;if(menu.open||!seconds)return;
  let dx=0,dy=0;
  for(const key of held){dx+=directions[key][0];dy+=directions[key][1];}
  const step=75*seconds;
  if(dx||dy){
    route=[];const ratio=step/Math.hypot(dx,dy);dx*=ratio;dy*=ratio;
  }else if(route.length){
    const point=route[0],distance=Math.hypot(point.x-player.x,point.y-player.y);
    const ratio=distance?Math.min(1,step/distance):0;
    dx=(point.x-player.x)*ratio;dy=(point.y-player.y)*ratio;
    if(distance<=step)route.shift();
  }
  let distance=0;
  if(dx&&walkable(player.x+dx,player.y)){player.x+=dx;distance+=Math.abs(dx);}
  if(dy&&walkable(player.x,player.y+dy)){player.y+=dy;distance+=Math.abs(dy);}
  if(distance){
    player.facing=Math.abs(dx)>Math.abs(dy)?(dx<0?-1:1):dy<0?2:0;
    player.travel+=distance;walking=true;dirty=true;
    if(player.travel>=7)advance('move');
    const [sx,sy]=screen(player.x,player.y);
    if(sx<vw*.22||sx>vw*.78||sy<vh*.23||sy>vh*.77){
      camera.x+=(sx-clamp(sx,vw*.22,vw*.78))/camera.z;
      camera.y+=(sy-clamp(sy,vh*.23,vh*.77))/camera.z;bound();pins();
    }
  }else if(old)dirty=true;
}
document.addEventListener('keydown',e=>{
  if(menu.open||e.altKey||e.metaKey||e.ctrlKey)return;
  const key=e.key.toLowerCase();
  if(directions[key]){e.preventDefault();held.add(key);return;}
  if(key==='i'){e.preventDefault();select('inventory');}
  else if(key==='e'){
    const near=Object.entries(coords).map(([id,c])=>[id,Math.hypot(c.x-player.x,c.y-player.y)]).sort((a,b)=>a[1]-b[1])[0];
    if(near[1]<63)select(near[0]);else announce('Walk closer to a machine or tap it to open its menu.');
  }else if(['+','=','-','0'].includes(key)){e.preventDefault();if(key==='0')recenter();else zoom(key==='-'?1/1.22:1.22);}
});
document.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>held.clear());
const touches=new Map(); let travel=0,multi=false,pressedPin=null;
const pointerPosition=e=>{const rect=viewport.getBoundingClientRect();return {x:e.clientX-rect.left,y:e.clientY-rect.top};};
function pair(){const [a,b]=[...touches.values()];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};}
viewport.addEventListener('pointerdown',e=>{
  if(e.target.closest('.map-tools,.tutorial,.hud-actions')||e.button!==0||touches.size>1)return;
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
    if(id)select(id);else setDestination(x,y);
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
function drawPlayer(time){
  const x=Math.round(player.x),y=Math.round(player.y);
  if(route.length){const dest=route[route.length-1],tx=Math.round(dest.x),ty=Math.round(dest.y);
    px(sc,tx-4,ty,2,1,'#e6cd89');px(sc,tx+3,ty,2,1,'#e6cd89');px(sc,tx,ty-3,1,2,'#e6cd89');px(sc,tx,ty+2,1,2,'#e6cd89');
  }
  const step=walking&&!reduced.matches?Math.floor(time/110)%2:0;
  px(sc,x-5,y+1,11,2,'#22273299');
  px(sc,x-3,y-3,2,4-step,'#172532');px(sc,x+1,y-3,2,3+step,'#172532');
  px(sc,x-4,y-8,8,6,'#263d3c');px(sc,x-3,y-8,6,5,'#668b78');
  px(sc,x-4,y-6,2,3,'#e3ba72');px(sc,x+3,y-6,2,3,'#a87a4d');
  px(sc,x-3,y-8,6,1,'#4d614e');px(sc,x-2,y-5,4,1,'#d2aa69');
  px(sc,x-3,y-13,6,5,'#543e32');px(sc,x-2,y-14,4,1,'#6e5c42');
  px(sc,x-2,y-13,4,3,'#dfaa51');px(sc,x-2,y-12,2,1,'#f8d580');px(sc,x-4,y-10,8,1,'#f0c16d');
  if(player.facing!==2){const dir=player.facing===-1?-2:player.facing===1?1:-1;px(sc,x+dir,y-9,2,1,'#d0a177');}
}
let outside=null,lastPaint=-Infinity,wasAnimating=false,previousFrame=0;
function frame(time){
  requestAnimationFrame(frame);const dt=previousFrame?Math.min(.055,(time-previousFrame)/1000):0;previousFrame=time;
  if(document.hidden||!initialized)return;moveFrame(dt);
  const animating=!menu.open&&(Boolean(lastDrop&&lastDrop.until>time)||(!reduced.matches&&(active()||time<flashUntil)));
  if(!dirty&&!(wasAnimating&&!animating)&&(!animating||time-lastPaint<38))return;
  dirty=false;wasAnimating=animating;lastPaint=time;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.imageSmoothingEnabled=false;
  ctx.fillStyle='#313841';ctx.fillRect(0,0,vw,vh);
  if(!mapReady)return;
  if(!outside&&images.basalt)outside=ctx.createPattern(images.basalt,'repeat');
  sc.clearRect(0,0,W,H);sc.drawImage(mapBg,0,0);
  if(active()){
    const shift=reduced.matches?0:Math.floor(time/62)%16;
    if(portrait){for(let j=0;j<15;j++)px(sc,199,128+j*16+shift,1,3,'#c8b278');}
    else for(let j=0;j<17;j++)px(sc,144+j*16+shift,238,3,1,'#c8b278');
  }
  const actors=Object.keys(coords).map(id=>({id,y:coords[id].y+27}));actors.push({id:'player',y:player.y});
  actors.sort((a,b)=>a.y-b.y).forEach(a=>a.id==='player'?drawPlayer(time):drawStation(a.id,time));
  if(lastDrop&&lastDrop.until>time){
    const elapsed=1-(lastDrop.until-time)/1100,x=coords.drill.x+Math.round(elapsed*(portrait?-36:33)),y=coords.drill.y+48-Math.round((reduced.matches?0:Math.sin(elapsed*Math.PI))*15);
    px(sc,x,y+12,15,2,'#202633a0');sprite(sc,lastDrop.id,x,y,14);
  }
  const [left,top]=screen(0,0);
  ctx.save();ctx.translate(Math.round(left*dpr)/dpr,Math.round(top*dpr)/dpr);ctx.scale(camera.z,camera.z);
  if(outside){ctx.fillStyle=outside;const x=Math.floor(-left/camera.z)-2,y=Math.floor(-top/camera.z)-2;ctx.fillRect(x,y,vw/camera.z+4,vh/camera.z+4);ctx.fillStyle='#14251e72';ctx.fillRect(x,y,vw/camera.z+4,vh/camera.z+4);}
  ctx.drawImage(scene,0,0);ctx.restore();
}
showGuide();
requestAnimationFrame(frame);
})();
