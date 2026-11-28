import {currencies,fresh,restore,income,advance,isVisible,quote,buy,tradeYield,convert} from './economy.mjs';
import {camera} from './camera.mjs';

const $=id=>document.getElementById(id);
const art=name=>`assets/game/${name}.png`;
const icons={
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  exchange:'<path d="M3 7h17m-5-4 5 4-5 4M21 17H4m5-4-5 4 5 4"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',
  target:'<circle cx="12" cy="12" r="5"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>',
};
const svg=key=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${icons[key]}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=svg(el.dataset.icon));
const numbers=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
const compact=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2});
const num=n=>n>=1e8?compact.format(n):numbers.format(n);
const balance=n=>num(Math.floor(n*100+1e-7)/100);
const amount=(i,n)=>i===0?`$${num(n)}`:`${num(n)} ${currencies[i].name}`;
const change=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
const css=c=>`--accent:${c.glow};--leaf:${c.tint};--deep:${c.color}`;
const saveKey='wealth-islands-v1';
let state, rates, storage=true;
try{state=restore(JSON.parse(localStorage.getItem(saveKey)));}catch{state=fresh();}
rates=income(state);advance(state,Date.now(),rates);
function save(){
  if(!storage)return;
  try{localStorage.setItem(saveKey,JSON.stringify(state));}catch{storage=false;}
}
save();
const worldView=$('world-view'), dialog=$('tree-dialog'), treeView=$('tree-view'), menu=$('node-menu'), exchange=$('exchange-menu');
const announce=text=>change($('announcement'),text);
let station=null, activeNode=null, opener=null, exchangeConfirm=false;
$('stations').innerHTML=currencies.map((c,i)=>`<button type="button" class="station" data-station="${i}" style="${css(c)}" aria-haspopup="dialog"><img src="${art(c.art)}" alt=""><span><b>${c.island}</b><small></small></span>${svg('arrow')}</button>`).join('');
const stationButtons=[...$('stations').children];
const graph=[[380,95],[380,220],[239,348],[521,348],[239,474],[380,600]];
let nodeButtons=[], paths=[];
const treeCam=camera(treeView,$('tree-world'),c=>{
  $('tree-zoom-out').disabled=c.zoom<=c.min+.001;
  $('tree-zoom-in').disabled=c.zoom>=c.max-.001;
  positionMenu(c);
},(w,h)=>({
  zoom:clamp(Math.min(w/425,(h-105)/590),.53,1.2),min:.38,max:2.35,
  x:380,y:330,centerY:.55,bounds:{left:125,right:635,top:65,bottom:622},
}));
const islandCam=camera(worldView,$('world'),c=>{
  const {clientWidth:w,clientHeight:h}=worldView;
  currencies.forEach((entry,i)=>{
    const button=stationButtons[i], p=c.screenAt(entry.x*768/100,entry.y*512/100);
    // Keep labels legible at all zoom levels; avoid clipping a visible station's tag.
    const space=button.offsetWidth/2 || 65;
    button.style.left=`${clamp(p.x,space+3,w-space-3)}px`;button.style.top=`${p.y}px`;
    button.style.setProperty('--hit-height',`${Math.min(180,70*c.zoom)}px`);
    button.hidden=p.x<-12||p.x>w+12||p.y<0||p.y>h;
  });
},(w,h)=>{
  const fit=Math.min(w/647,h/404), narrow=w<540;
  return {zoom:narrow?Math.max(fit,Math.min(1.1,w/365)):fit,min:Math.min(fit*.66,.8),max:Math.max(fit*2.25,2.4),x:384,y:250,bounds:{left:115,right:650,top:107,bottom:398}};
});
islandCam.home();
function paintWorld(){
  stationButtons.forEach((button,i)=>{
    const awake=i<=state.tier;
    button.classList.toggle('is-dormant',!awake);
    change(button.querySelector('small'),awake?`${i===0?'$':''}${balance(state.balances[i])} · ${i===0?'$':''}${num(rates[i])}/s`:'Open station');
  });
}
function openTree(i,button){
  station=i;activeNode=null;opener=button;exchangeConfirm=false;
  menu.hidden=true;exchange.hidden=true;
  const c=currencies[i];
  dialog.style.cssText=css(c);$('tree-art').src=art(c.art);
  change($('tree-station'),`${c.name} upgrade tree`);change($('tree-title'),c.island);change($('wallet-title'),c.name);
  $('exchange').hidden=!c.trade;
  $('exchange').setAttribute('aria-expanded','false');
  $('tree-nodes').innerHTML=c.nodes.map((n,j)=>{
    const [x,y]=graph[j];
    return `<button type="button" class="upgrade-node" data-node="${j}" style="left:${x}px;top:${y}px" hidden aria-expanded="false" aria-controls="node-menu"><img alt="" src="${art(n.art)}"><b>${n.name}</b><span class="node-level"></span><span class="node-price"></span></button>`;
  }).join('');
  nodeButtons=[...$('tree-nodes').children];
  $('tree-lines').innerHTML=c.nodes.flatMap((n,j)=>n.needs.map(from=>{
    const [x1,y1]=graph[from],[x2,y2]=graph[j], bend=(y1+y2)/2;
    return `<path data-from="${from}" data-to="${j}" d="M${x1} ${y1}V${bend}H${x2}V${y2}"/>`;
  })).join('');
  paths=[...$('tree-lines').children];
  dialog.showModal();treeCam.home();treeView.focus({preventScroll:true});paint();
}
function closeTree(){dialog.close();}
dialog.addEventListener('close',()=>{station=null;activeNode=null;menu.hidden=true;exchange.hidden=true;opener?.focus({preventScroll:true});});
$('close-tree').addEventListener('click',closeTree);
dialog.addEventListener('cancel',e=>{
  e.preventDefault();if(!exchange.hidden)closeExchange(true);else if(activeNode!==null)closeNode(true);else closeTree();
});
$('stations').addEventListener('click',event=>{const b=event.target.closest('[data-station]');if(b)openTree(Number(b.dataset.station),b);});
$('tree-zoom-out').addEventListener('click',()=>treeCam.zoomBy(.8));
$('tree-zoom-in').addEventListener('click',()=>treeCam.zoomBy(1.25));
$('tree-home').addEventListener('click',()=>treeCam.home());
function positionMenu(cam=treeCam){
  if(activeNode===null||menu.hidden)return;
  const {clientWidth:w,clientHeight:h}=treeView;
  const p=cam.screenAt(...graph[activeNode]), menuW=menu.offsetWidth, menuH=menu.offsetHeight;
  const edge=72*cam.zoom, bottom=47*cam.zoom;
  const goesRight=p.x+edge+12+menuW<=w-10;
  const goesLeft=p.x-edge-12-menuW>=10;
  const side=w>=595&&(goesRight||goesLeft);
  menu.style.left=`${clamp(side?(goesRight?p.x+edge+12:p.x-edge-12-menuW):p.x-menuW/2,8,w-menuW-8)}px`;
  menu.style.top=`${clamp(side?p.y-menuH/2:p.y+bottom+10+menuH<=h-12?p.y+bottom+10:p.y-bottom-menuH-10,Math.min(75,Math.max(8,h-menuH-8)),Math.max(8,h-menuH-8))}px`;
}
function inspectNode(index){
  if(!isVisible(state,station,index))return;
  closeExchange();activeNode=index;menu.hidden=false;
  $('menu-art').src=art(currencies[station].nodes[index].art);paintTree();
  $('close-node').focus({preventScroll:true});
}
function closeNode(focus=false){
  const last=activeNode;activeNode=null;menu.hidden=true;
  if(last!==null){nodeButtons[last]?.setAttribute('aria-expanded','false');if(focus)nodeButtons[last]?.focus({preventScroll:true});}
}
$('tree-nodes').addEventListener('click',e=>{const button=e.target.closest('[data-node]');if(button)inspectNode(Number(button.dataset.node));});
$('close-node').addEventListener('click',()=>closeNode(true));
function purchase(max){
  if(activeNode===null)return;
  advance(state,Date.now(),rates);
  const index=activeNode, name=currencies[station].nodes[index].name, n=buy(state,station,index,max);
  if(!n)return;
  rates=income(state);save();paint();
  if(document.activeElement===document.body)$('close-node').focus({preventScroll:true});
  announce(`${name}: bought ${n} ${n===1?'level':'levels'}.`);
}
$('buy-one').addEventListener('click',()=>purchase(false));
$('buy-max').addEventListener('click',()=>purchase(true));
function openExchange(){
  if(!exchange.hidden){closeExchange(true);return;}
  closeNode();exchangeConfirm=false;exchange.hidden=false;$('exchange').setAttribute('aria-expanded','true');
  $('exchange-art').src=art(currencies[station+1].art);paintExchange();$('close-exchange').focus({preventScroll:true});
}
function closeExchange(focus=false){
  const wasOpen=!exchange.hidden;exchange.hidden=true;exchangeConfirm=false;
  $('exchange').setAttribute('aria-expanded','false');if(focus&&wasOpen)$('exchange').focus({preventScroll:true});
}
$('exchange').addEventListener('click',openExchange);
$('close-exchange').addEventListener('click',()=>closeExchange(true));
$('make-exchange').addEventListener('click',()=>{
  advance(state,Date.now(),rates);
  const count=tradeYield(state,station);if(!count)return;
  if(!exchangeConfirm){exchangeConfirm=true;paintExchange();return;}
  const i=station;convert(state,i);rates=income(state);save();closeExchange(true);closeNode();paint();
  announce(`Received ${amount(i+1,count)}. ${currencies[i].name} and its upgrades were reset.`);
});
function paintExchange(){
  const c=currencies[station], next=currencies[station+1], payout=tradeYield(state,station);
  change($('exchange-title'),`Exchange for ${next.name}`);
  change($('exchange-copy'),exchangeConfirm?`Confirm: get ${amount(station+1,payout)} and clear all ${c.name.toLowerCase()} and its upgrade levels.`:`Each ${amount(station,c.trade)} trades for 1 ${next.name}. Exchanging clears this balance and this tree’s purchased levels.`);
  $('exchange-progress').value=Math.min(1,state.balances[station]/c.trade);
  $('make-exchange').disabled=!payout;
  change($('make-exchange'),payout?`${exchangeConfirm?'Confirm':'Trade for'} ${amount(station+1,payout)}`:`Need ${amount(station,c.trade)}`);
}
function paintTree(){
  const i=station,c=currencies[i],active=i<=state.tier;
  change($('wallet-amount'),active?`${i===0?'$':''}${balance(state.balances[i])}`:'—');
  change($('wallet-rate'),active?`${i===0?'$':''}${num(rates[i])}/s`:'Not earned');
  paths.forEach(path=>{
    const to=Number(path.dataset.to), show=isVisible(state,i,to);
    path.style.display=show?'':'none';path.classList.toggle('earned',show&&quote(state,i,to).level>0);
  });
  nodeButtons.forEach((button,j)=>{
    const show=isVisible(state,i,j);button.hidden=!show;
    if(!show)return;
    const q=quote(state,i,j),maxed=q.level===q.max;
    const priceLabel=q.next!==null?amount(i,q.next):maxed?'Maxed':'Discovery';
    change(button.querySelector('.node-level'),`${q.level} / ${q.max}`);change(button.querySelector('.node-price'),priceLabel);
    button.classList.toggle('available',q.quantity>0);button.classList.toggle('maxed',maxed);
    button.setAttribute('aria-expanded',String(activeNode===j));
  });
  if(activeNode!==null){
    const q=quote(state,i,activeNode),node=c.nodes[activeNode];
    const buyable=q.next!==null&&active;
    change($('menu-level'),`LEVEL ${q.level} / ${q.max}`);change($('menu-title'),node.name);
    const effects=[
      ...Object.entries(node.add).map(([key,value])=>`+${amount(currencies.findIndex(item=>item.id===key),value)}/sec`),
      ...Object.entries(node.multiply).map(([key,value])=>`+${num((value-1)*100)}% ${key} multiplier`),
    ];
    change($('menu-effect'),activeNode===0?node.effect:`${effects.join(' · ')} per level.`);
    $('menu-purchase').hidden=!buyable;
    $('menu-note').hidden=buyable;
    if(buyable){
      change($('current-price'),amount(i,q.next));
      $('buy-one').disabled=q.quantity===0;$('buy-max').disabled=q.quantity===0;
      change($('bulk-quote'),q.quantity?`${q.quantity} for ${amount(i,q.total)}`:'0 affordable');
    }else{
      const source=currencies[i-1];
      change($('menu-note'),active?(activeNode===0?'Starting node.':'Maximum level purchased.'):`Unlock by exchanging ${amount(i-1,source.trade)} at ${source.island}.`);
    }
    positionMenu();
  }
  if(!exchange.hidden)paintExchange();
}
function paint(){paintWorld();if(dialog.open&&station!==null)paintTree();}
function checkpoint(){advance(state,Date.now(),rates);save();}
setInterval(()=>{advance(state,Date.now(),rates);paint();},220);
setInterval(checkpoint,4000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint();else{advance(state,Date.now(),rates);paint();}});
window.addEventListener('pagehide',checkpoint);
paint();
