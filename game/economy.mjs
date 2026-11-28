const node = (name, art, cost, needs, effect, add = {}, multiply = {}) => ({name, art, cost, needs, effect, add, multiply});
export const currencies = [
  {id:'cash', name:'Cash', island:'Money Island', number:'01', color:'#246846', tint:'#e2eee2', glow:'#adf2b8', art:'cash-bill', x:50, y:73, base:1, trade:10000, flavor:'A little bank, a big ambition.', branches:['OPERATIONS','INVESTMENT'], nodes:[
    node('First Dollar','cash-bill',0,[],'Start with $1/sec.'),
    node('Extra Tills','cash-bundle',12,[0],'+$2/sec cash',{cash:2}),
    node('Better Rates','cash-multiplier',25,[0],'×1.6 cash income',{}, {cash:1.6}),
    node('Night Shift','cash-briefcase',60,[1],'+$7/sec cash',{cash:7}),
    node('Compound Interest','cash-pallet',135,[2],'×2 cash income',{}, {cash:2}),
    node('Central Vault','cash-vault',400,[3,4],'+$22/sec and ×2 cash income',{cash:22},{cash:2}),
  ]},
  {id:'gold', name:'Gold', island:'Gold Island', number:'02', color:'#805715', tint:'#f4e8c9', glow:'#ffce79', art:'gold-bar', x:80.2, y:42.8, base:0, trade:100, bonus:{cash:1.5}, flavor:'Put your first bar to work.', branches:['PRODUCTION','RESERVES'], nodes:[
    node('First Bar','gold-bar',0,[],'Discovery grants ×1.5 cash income.'),
    node('Bullion Press','gold-nugget',1,[0],'+0.3 Gold/sec',{gold:.3}),
    node('Gold Standard','gold-coin',2,[0],'×2 cash income',{}, {cash:2}),
    node('Bar Foundry','gold-bullion-stack',6,[1],'+1.2 Gold/sec',{gold:1.2}),
    node('Trade Routes','coin-magnet',9,[2],'×2 Gold income',{}, {gold:2}),
    node('Royal Reserve','gold-reserve',20,[3,4],'+3 Gold/sec and ×2 Gold income',{gold:3},{gold:2}),
  ]},
  {id:'emerald', name:'Emerald', island:'Emerald Isle', number:'03', color:'#146e62', tint:'#dfefe7', glow:'#82f0cb', art:'emerald', x:81, y:92, base:0, trade:50, bonus:{cash:1.25,gold:1.25}, flavor:'Growth comes naturally here.', branches:['CULTIVATION','TRADE'], nodes:[
    node('Green Spark','emerald',0,[],'Discovery grants ×1.25 Cash and Gold income.'),
    node('Crystal Grove','emerald-cluster',1,[0],'+0.2 Emerald/sec',{emerald:.2}),
    node('Green Market','cash-bundle',2,[0],'×2 Gold income',{}, {gold:2}),
    node('Living Vein','luck-clover',4,[1],'+0.8 Emerald/sec',{emerald:.8}),
    node('Market Charter','cash-briefcase',6,[2],'×3 cash income',{}, {cash:3}),
    node('Evergreen','emerald-cluster',10,[3,4],'×3 Emerald and ×2 Gold income',{}, {emerald:3,gold:2}),
  ]},
  {id:'diamond', name:'Diamond', island:'Diamond Reach', number:'04', color:'#215c84', tint:'#e1edf5', glow:'#9ee4ff', art:'diamond', x:20.5, y:40.5, base:0, trade:30, bonus:{cash:1.5,gold:1.5,emerald:1.5}, flavor:'Precision pays at every level.', branches:['EXTRACTION','REFINING'], nodes:[
    node('First Facet','diamond',0,[],'Discovery grants ×1.5 Cash, Gold and Emerald income.'),
    node('Diamond Quarry','diamond-cluster',1,[0],'+0.15 Diamond/sec',{diamond:.15}),
    node('Precision Cut','diamond',2,[0],'×2 Emerald income',{}, {emerald:2}),
    node('Deep Excavation','speed-bolt',3,[1],'+0.65 Diamond/sec',{diamond:.65}),
    node('Prism Exchange','rainbow-diamond',5,[2],'×3 Gold income',{}, {gold:3}),
    node('Brilliant Cut','prismatic-fracture',8,[3,4],'×3 Diamond and ×2 Emerald income',{}, {diamond:3,emerald:2}),
  ]},
  {id:'amethyst', name:'Amethyst', island:'Amethyst Shoal', number:'05', color:'#763c82', tint:'#efe3f2', glow:'#efb7fd', art:'amethyst', x:19.8, y:88.5, base:0, trade:null, bonus:{cash:2,gold:2,emerald:2,diamond:2}, flavor:'The richest vein in the archipelago.', branches:['CRYSTALWORK','RESONANCE'], nodes:[
    node('Violet Spark','amethyst',0,[],'Discovery doubles all earlier currency income.'),
    node('Geode Garden','amethyst-cluster',1,[0],'+0.1 Amethyst/sec',{amethyst:.1}),
    node('Violet Lens','amethyst',2,[0],'×2 Diamond income',{}, {diamond:2}),
    node('Resonant Vein','eternal-ember-shard',4,[1],'+0.5 Amethyst/sec',{amethyst:.5}),
    node('Island Harmony','prismatic-fracture',6,[2],'×3 Cash, Gold and Emerald income',{}, {cash:3,gold:3,emerald:3}),
    node('Crown Geode','amethyst-cluster',10,[3,4],'×3 Amethyst and ×2 Diamond income',{}, {amethyst:3,diamond:2}),
  ]},
];
export const byId = Object.fromEntries(currencies.map((c,i)=>[c.id,{...c,index:i}]));
export const offlineLimit = 8 * 60 * 60;
export const fresh = (now = Date.now()) => ({ tier:0, balances:currencies.map(()=>0), bought:currencies.map(()=>[]), stamp:now });
export function restore(raw, now = Date.now()) {
  const result = fresh(now);
  if (!raw || !Number.isInteger(raw.tier) || raw.tier<0 || raw.tier>=currencies.length) return result;
  result.tier = raw.tier;
  for (let i=0;i<=result.tier;i++) {
    const value=raw.balances?.[i];
    if (Number.isFinite(value)&&value>=0) result.balances[i]=value;
    const ids=raw.bought?.[i];
    if (Array.isArray(ids)) for (let j=1;j<currencies[i].nodes.length;j++) {
      if (ids.includes(j)&&currencies[i].nodes[j].needs.every(n=>n===0||result.bought[i].includes(n))) result.bought[i].push(j);
    }
  }
  result.stamp = Number.isFinite(raw.stamp) ? Math.min(now,raw.stamp) : now;
  return result;
}
export function income(state) {
  const base=currencies.map(c=>c.base), multi=currencies.map(()=>1);
  for(let i=0;i<=state.tier;i++){
    const currency=currencies[i];
    for(const [id,value] of Object.entries(currency.bonus??{})) multi[byId[id].index]*=value;
    for(const index of state.bought[i]){
      const {add,multiply}=currency.nodes[index];
      for(const [id,value] of Object.entries(add)) base[byId[id].index]+=value;
      for(const [id,value] of Object.entries(multiply)) multi[byId[id].index]*=value;
    }
  }
  return base.map((value,i)=>i<=state.tier?value*multi[i]:0);
}
export function advance(state, now, rates=income(state)) {
  const elapsed=Math.min(offlineLimit, Math.max(0, (now-state.stamp)/1000));
  state.stamp=Math.max(now,state.stamp);
  for(let i=0;i<=state.tier;i++) state.balances[i]+=rates[i]*elapsed;
  return elapsed;
}
export function upgradeState(state,i,j){
  if(state.tier<i) return 'undiscovered';
  if(j===0||state.bought[i].includes(j)) return 'owned';
  const upgrade=currencies[i].nodes[j];
  if(!upgrade.needs.every(n=>n===0||state.bought[i].includes(n))) return 'locked';
  return state.balances[i]>=upgrade.cost?'ready':'saving';
}
export function buy(state,i,j){
  if(upgradeState(state,i,j)!=='ready') return false;
  state.balances[i]-=currencies[i].nodes[j].cost;
  state.bought[i].push(j);
  return true;
}
export function tradeYield(state,i){
  const threshold=currencies[i].trade;
  return !threshold||state.tier<i?0:Math.floor(state.balances[i]/threshold);
}
export function convert(state,i){
  const amount=tradeYield(state,i);
  if(amount<1) return 0;
  state.balances[i]=0;
  state.bought[i]=[];
  state.balances[i+1]+=amount;
  state.tier=Math.max(state.tier,i+1);
  return amount;
}
