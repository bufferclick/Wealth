import {currencies,fresh,restore,income,advance,upgradeState,buy,tradeYield,convert} from './economy.mjs';

const $=id=>document.getElementById(id);
const image=name=>`assets/game/${name}.png`;
const icons={
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>', check:'<path d="m4 12 5 5L20 6"/>', plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>', clock:'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.6 8.4-2 5.2-5.2 2 2-5.2z"/>', target:'<circle cx="12" cy="12" r="5"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>',
  map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15"/>', arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  hand:'<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v4c0 5-3 8-7 8-3 0-5-2-7-5l-2-3c-.7-1.8 1-2.5 2-1z"/>',
};
const svg=key=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${icons[key]}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=svg(el.dataset.icon));
const formatMoney = (n,d=0)=>`$${formatNumber(n,d)}`;
const counters=[0,1,2].map(maximumFractionDigits=>new Intl.NumberFormat('en-US',{maximumFractionDigits}));
const largeNumber=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2});
const formatNumber=(n,d=0)=>{
  if(n>=1e9) return largeNumber.format(n);
  const factor=10**d;
  return counters[d].format(Math.floor(n*factor+1e-7)/factor);
};
const units=(i,amount,d=0)=>i===0?formatMoney(amount,d):`${formatNumber(amount,d)} ${currencies[i].name}`;
const css=c=>`--tone:${c.color};--tint:${c.tint};--light:${c.glow}`;
const statusLabels={owned:'Unlocked',ready:'Available',saving:'Saving',locked:'Locked',undiscovered:'Undiscovered'};
const statusIcons={owned:'check',ready:'plus',saving:'clock',locked:'lock',undiscovered:'lock'};
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const smallScreen=()=>matchMedia('(max-width: 850px)').matches;
const saveKey='wealth-islands-v1';
let storage=true, state;
try{state=restore(JSON.parse(localStorage.getItem(saveKey)));}catch{state=fresh();}
let rates=income(state), island=0, selection=1, progressTier=-1;
const elapsed=advance(state,Date.now(),rates);
function save(){
  if(!storage)return;
  try{localStorage.setItem(saveKey,JSON.stringify(state));}
  catch{storage=false;$('save-state').textContent='Local save unavailable';}
}
function say(message){$('announcement').textContent=message;}
save();
if(elapsed>=60)say('Your islands kept earning while you were away.');
$('wallet').innerHTML=currencies.map((c,i)=>`<div class="wallet-cell" style="${css(c)}" id="wallet-${i}"><img src="${image(c.art)}" alt=""><div><small>${c.name}</small><strong>—</strong><em></em></div></div>`).join('');
$('markers').innerHTML=currencies.map((c,i)=>`<button type="button" class="marker" data-island="${i}" style="${css(c)}"><img src="${image(c.art)}" alt=""><span>${c.island}</span><span class="island-status"></span></button>`).join('');
$('island-nav').innerHTML=currencies.map((c,i)=>`<button type="button" data-island="${i}" style="${css(c)}"><img src="${image(c.art)}" alt=""><span>${c.name}</span><span class="island-status"></span></button>`).join('');
const wallets=[...$('wallet').children], markers=[...$('markers').children], destinations=[...$('island-nav').children];
const nodeCoordinates=[[50,13.3],[25.33,34.57],[74.67,34.57],[25.33,60.1],[74.67,60.1],[50,89.9]];
const edges=[...document.querySelectorAll('[data-edge]')].map(line=>[line,Number(line.dataset.edge.split('-')[0])]);
let nodeButtons=[];
const setText=(element,text)=>{if(element.textContent!==text)element.textContent=text;};
function updateDiscovery(){
  progressTier=state.tier;
  setText($('charted'),String(state.tier+1));
  currencies.forEach((c,i)=>{
    const locked=i>state.tier;
    wallets[i].classList.toggle('is-closed',locked);
    for(const button of [markers[i],destinations[i]]){
      button.classList.toggle('is-closed',locked);
      button.querySelector('.island-status').innerHTML=svg(locked?'lock':'arrow');
      button.setAttribute('aria-label',`${c.island}${locked?' (undiscovered)':''}`);
    }
  });
}
function openIsland(index,{jump=false,reveal=false}={}){
  island=index;
  const options=currencies[island];
  selection=options.nodes.findIndex((_,i)=>i>0&&['ready','saving'].includes(upgradeState(state,island,i)));
  if(selection===-1)selection=island>state.tier?1:5;
  $('island-art').src=image(options.art);
  setText($('island-kicker'),`ISLAND ${options.number} / ${options.name.toUpperCase()}`);
  setText($('island-title'),options.island);setText($('island-flavor'),options.flavor);
  $('inspector').style.cssText=css(options);
  for(const list of [markers,destinations]) list.forEach((button,i)=>button.setAttribute('aria-current',String(i===island)));
  $('tree-nodes').innerHTML=options.branches.map((title,i)=>`<span class="branch-name" style="--x:${i?74.67:25.33}%">${title}</span>`).join('')+options.nodes.map((node,i)=>`<button type="button" class="upgrade-node" data-node="${i}" style="--x:${nodeCoordinates[i][0]}%;--y:${nodeCoordinates[i][1]}%"><img src="${image(node.art)}" alt=""><span class="node-mark"></span></button>`).join('');
  nodeButtons=[...$('tree-nodes').querySelectorAll('button')];
  if(jump)focusIsland(index);
  render();
  if(reveal&&smallScreen()){
    $('island-title').focus({preventScroll:true});
    $('inspector').scrollIntoView({block:'start',behavior:reduce()?'instant':'smooth'});
  }
}
function render(){
  if(progressTier!==state.tier)updateDiscovery();
  wallets.forEach((cell,i)=>{
    const locked=i>state.tier, amount=state.balances[i];
    setText(cell.querySelector('strong'),locked?'—':i===0?formatMoney(amount,2):formatNumber(amount,2));
    setText(cell.querySelector('em'),locked?'Locked':`${i===0?'$':''}${counters[2].format(rates[i])}/sec`);
  });
  const options=currencies[island], active=options.nodes[selection], available=island<=state.tier;
  setText($('tree-complete'),available?`${state.bought[island].length+1} / ${options.nodes.length} UNLOCKED`:'UNDISCOVERED');
  nodeButtons.forEach((button,i)=>{
    const status=upgradeState(state,island,i), pressed=i===selection;
    if(button.dataset.state!==status){
      button.dataset.state=status;
      button.querySelector('.node-mark').innerHTML=svg(statusIcons[status]);
      button.setAttribute('aria-label',`${options.nodes[i].name} — ${statusLabels[status]}`);
    }
    if(button.getAttribute('aria-pressed')!==String(pressed))button.setAttribute('aria-pressed',String(pressed));
  });
  edges.forEach(([line,from])=>line.classList.toggle('open',available&&upgradeState(state,island,from)==='owned'));
  const status=upgradeState(state,island,selection);
  setText($('upgrade-name'),active.name);setText($('upgrade-effect'),active.effect);setText($('upgrade-state'),statusLabels[status]);
  const prereq=$('upgrade-prerequisite');
  prereq.hidden=status!=='locked';
  if(!prereq.hidden)setText(prereq,`Requires ${active.needs.filter(i=>upgradeState(state,island,i)!=='owned').map(i=>options.nodes[i].name).join(' and ')}.`);
  $('buy').disabled=status!=='ready';
  setText($('buy-label'),{owned:'Upgrade unlocked',ready:'Buy upgrade',saving:'Saving for upgrade',locked:'Prerequisite needed',undiscovered:'Discover island to upgrade'}[status]);
  setText($('buy-cost'),selection&&status!=='owned'?units(island,active.cost):'');
  const next=currencies[island+1], previous=currencies[island-1];
  const exchangeArt=image(available&&next?next.art:options.art);
  if($('exchange-icon').getAttribute('src')!==exchangeArt)$('exchange-icon').src=exchangeArt;
  setText($('exchange-category'),!available?'DISCOVERY':next?'ISLAND EXCHANGE':'THE LAST ISLAND');
  setText($('exchange-title'),!available?`Discover ${options.island}`:next?`Exchange for ${next.name}`:'Amethyst Resonance');
  setText($('exchange-copy'),!available?`Trade ${units(island-1,previous.trade)} at ${previous.island} to discover this island.`:next?`Earn 1 ${next.name} per ${units(island,options.trade)}. Trading resets your ${options.name.toLowerCase()} balance and upgrades.`:'Amethyst upgrades increase earlier currencies’ income. There is no further exchange.');
  $('exchange-meter').hidden=!available||!next;
  if(available&&next){
    const made=tradeYield(state,island);
    $('trade-progress').value=Math.min(1,state.balances[island]/options.trade);
    setText($('trade-count'),`${iFormat(island,state.balances[island])} / ${iFormat(island,options.trade)}`);
    $('trade').disabled=made===0;
    setText($('trade-label'),made?`Trade for ${units(island+1,made)}`:`Need ${units(island,options.trade)}`);
  }
  if(dialog.open&&tradeFrom!==null)renderTradeQuote();
}
const iFormat=(i,n)=>i===0?formatMoney(n):formatNumber(n);
function tick(){advance(state,Date.now(),rates);render();}
$('tree-nodes').addEventListener('click',event=>{
  const button=event.target.closest('[data-node]');if(!button)return;
  selection=Number(button.dataset.node);tick();
});
$('buy').addEventListener('click',()=>{
  advance(state,Date.now(),rates);
  if(!buy(state,island,selection))return;
  rates=income(state);save();render();nodeButtons[selection].focus({preventScroll:true});
  say(`${currencies[island].nodes[selection].name} purchased.`);
});
const dialog=$('trade-dialog');
let tradeFrom=null;
$('trade').addEventListener('click',()=>{
  tick();const value=tradeYield(state,island);if(!value)return;
  tradeFrom=island;
  renderTradeQuote();
  dialog.returnValue='cancel';dialog.showModal();
});
function renderTradeQuote(){
  const source=currencies[tradeFrom].name.toLowerCase(), value=tradeYield(state,tradeFrom);
  setText($('trade-dialog-copy'),`Trade your ${source} balance for ${units(tradeFrom+1,value)}. This clears all ${source} upgrades and any leftover ${source}. Other islands are unaffected.`);
}
dialog.addEventListener('close',()=>{
  const index=tradeFrom;tradeFrom=null;
  if(dialog.returnValue!=='trade'||index===null)return;
  advance(state,Date.now(),rates);
  const value=convert(state,index);if(!value)return;
  rates=income(state);save();openIsland(index+1,{jump:true,reveal:true});
  if(!smallScreen())$('island-title').focus({preventScroll:true});
  say(`Received ${units(index+1,value)}. ${currencies[index].name} balance and upgrades reset.`);
});
for(const [id,jump] of [['markers',false],['island-nav',true]]) $(id).addEventListener('click',event=>{
  const button=event.target.closest('[data-island]');if(button)openIsland(Number(button.dataset.island),{jump,reveal:true});
});

// Camera. World coordinates stay independent of the UI markers, whose hit
// targets and text remain the same size as the artwork zooms.
const map=$('islands-map'),world=$('world'), W=1264,H=848;
let width=0,height=0, x=0,y=0,zoom=1,fit=1,initial=true,frame=0;
const clamp=(a,lo,hi)=>Math.max(lo,Math.min(a,hi));
const zoomRange=()=>[fit*.83,Math.max(fit*3.1,.85)];
function clampCamera(){
  const w=W*zoom,h=H*zoom;
  const mx=Math.min(78,width*.22),my=Math.min(78,height*.22);
  x=clamp(x,Math.min((width-w)/2-mx,width-w-mx),Math.max((width-w)/2+mx,mx));
  y=clamp(y,Math.min((height-h)/2-my,height-h-my),Math.max((height-h)/2+my,my));
}
function requestDraw(){
  if(!frame)frame=requestAnimationFrame(()=>{
    frame=0;
    world.style.transform=`translate3d(${Math.round(x)}px,${Math.round(y)}px,0) scale(${zoom})`;
    currencies.forEach((c,i)=>{
      const dx=x+c.x*W*zoom/100,dy=y+c.y*H*zoom/100;
      const labelX=width<520?clamp(dx,58,width-58):dx;
      markers[i].style.left=`${labelX}px`;markers[i].style.top=`${dy}px`;
      markers[i].hidden=dx<20||dx>width-20||dy<15||dy>height-15;
    });
    const [lo,hi]=zoomRange();$('zoom-in').disabled=zoom>=hi-.002;$('zoom-out').disabled=zoom<=lo+.002;
  });
}
function home(){
  // On a phone, start just close enough to read the bank; zoom out for the full map.
  zoom=width<490?Math.max(fit,.43):fit;
  x=(width-W*zoom)/2;y=(height-H*zoom)/2;
  clampCamera();requestDraw();
}
function sizeMap(){
  const oldX=(width/2-x)/zoom,oldY=(height/2-y)/zoom, oldFit=fit;
  width=map.clientWidth;height=map.clientHeight;
  fit=Math.min(width/W,height/H);
  if(initial){initial=false;home();return;}
  if(Math.abs(zoom/oldFit-1)<.01){home();return;}
  zoom=clamp(zoom*fit/oldFit,...zoomRange());
  x=width/2-oldX*zoom;y=height/2-oldY*zoom;clampCamera();requestDraw();
}
function setZoom(target,cx=width/2,cy=height/2){
  const next=clamp(target,...zoomRange()), ratio=next/zoom;
  x=cx-(cx-x)*ratio;y=cy-(cy-y)*ratio;zoom=next;clampCamera();requestDraw();
}
function focusIsland(index){
  const c=currencies[index], px=x+c.x*W*zoom/100, py=y+c.y*H*zoom/100;
  if(px>width*.16&&px<width*.84&&py>height*.18&&py<height*.82)return;
  x=width/2-c.x*W*zoom/100;y=height*.59-c.y*H*zoom/100;
  clampCamera();requestDraw();
}
$('zoom-in').addEventListener('click',()=>setZoom(zoom*1.22));
$('zoom-out').addEventListener('click',()=>setZoom(zoom/1.22));
$('recenter').addEventListener('click',home);
map.addEventListener('wheel',event=>{
  if(event.ctrlKey||event.metaKey)return;
  event.preventDefault();
  const bounds=map.getBoundingClientRect(), delta=event.deltaMode===1?event.deltaY*18:event.deltaY;
  setZoom(zoom*Math.exp(clamp(-delta*.0016,-.5,.5)),event.clientX-bounds.left,event.clientY-bounds.top);
},{passive:false});
const pointers=new Map();
const point=event=>({x:event.clientX,y:event.clientY});
const pair=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)});
map.addEventListener('pointerdown',event=>{
  if(event.button!==0||event.target.closest('button')||pointers.size>=2)return;
  pointers.set(event.pointerId,point(event));map.setPointerCapture(event.pointerId);map.classList.add('is-panning');
});
map.addEventListener('pointermove',event=>{
  const prev=pointers.get(event.pointerId);if(!prev)return;
  const current=point(event), other=pointers.size===2?[...pointers].find(([id])=>id!==event.pointerId)[1]:null;
  pointers.set(event.pointerId,current);
  if(other){
    const before=pair(prev,other), after=pair(current,other), bounds=map.getBoundingClientRect();
    const next=clamp(zoom*(after.d/Math.max(1,before.d)),...zoomRange()), ratio=next/zoom;
    x=after.x-bounds.left-(before.x-bounds.left-x)*ratio;
    y=after.y-bounds.top-(before.y-bounds.top-y)*ratio;zoom=next;
  }else{x+=current.x-prev.x;y+=current.y-prev.y;}
  clampCamera();requestDraw();
});
function endPan(event){pointers.delete(event.pointerId);map.classList.toggle('is-panning',pointers.size>0);}
for(const event of ['pointerup','pointercancel','lostpointercapture'])map.addEventListener(event,endPan);
map.addEventListener('keydown',event=>{
  if(event.target!==map)return;
  const moves={ArrowLeft:[45,0],ArrowRight:[-45,0],ArrowUp:[0,45],ArrowDown:[0,-45]};
  if(moves[event.key]){event.preventDefault();x+=moves[event.key][0];y+=moves[event.key][1];clampCamera();requestDraw();}
  else if(event.key==='+'||event.key==='='){event.preventDefault();setZoom(zoom*1.22);}
  else if(event.key==='-'){event.preventDefault();setZoom(zoom/1.22);}
  else if(event.key==='0'){event.preventDefault();home();}
});
sizeMap();new ResizeObserver(sizeMap).observe(map);
openIsland(0);
setInterval(tick,250);setInterval(save,4000);
function checkpoint(){advance(state,Date.now(),rates);save();}
document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint();else tick();});
window.addEventListener('pagehide',checkpoint);
