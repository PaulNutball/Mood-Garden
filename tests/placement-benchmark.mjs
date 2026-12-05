// Identical seeded observations for both estimators, including targeted refinement.
import {bracket,evidence,schedule} from '../bracket.js';
function inversions(seq){
 const tree=new Int32Array(seq.length+1);let total=0;
 seq.forEach((x,i)=>{let less=0;for(let j=x+1;j;j-=j&-j)less+=tree[j];total+=i-less;for(let j=x+1;j<tree.length;j+=j&-j)tree[j]++;});return total;
}
console.log('size prior engine events accuracy tau violations meanMove maxMove unrelatedInversions msPerUpdate');
for(const n of [4,8,16,32,97,100,256,500])for(const prior of ['established','import']){
 const ids=Array.from({length:n},(_,i)=>'A'+i),truth=[...ids];
 let seed=817;for(let i=n-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=prior==='import'?seed%(i+1):Math.max(0,i-seed%Math.min(i+1,9));[truth[i],truth[j]]=[truth[j],truth[i]];}
 const rank=new Map(truth.map((id,i)=>[id,i])),s={ids,seeding:ids,events:[],version:4,prior};
 const methods=[()=>evidence({...s,version:3}).order,()=>evidence(s).order];
 const stats=methods.map(()=>({order:ids,travel:0,max:0,unrelated:0,ms:0}));
 let extra=0;
 while(true){
  const ready=bracket(s).games.find(g=>!g.event&&g.pair.every(Boolean));
  if(!ready&&extra++>=Math.ceil(n/8))break;
  const g=ready||schedule(s);if(!g.pair)break;
  s.events.push({pair:g.pair,slot:g.slot,choice:rank.get(g.pair[0])<rank.get(g.pair[1])?'left':'right'});
  methods.forEach((method,k)=>{const a=stats[k],start=performance.now(),order=method();a.ms+=performance.now()-start;
    const prev=new Map(a.order.map((id,i)=>[id,i])),others=a.order.filter(id=>!g.pair.includes(id)),otherRank=new Map(others.map((id,i)=>[id,i]));
    a.unrelated+=inversions(order.filter(id=>otherRank.has(id)).map(id=>otherRank.get(id)));
    order.forEach((id,i)=>{const move=Math.abs(prev.get(id)-i);a.travel+=move;a.max=Math.max(a.max,move);});a.order=order;
  });
 }
 stats.forEach((a,k)=>{const acc=1-inversions(a.order.map(id=>rank.get(id)))/(n*(n-1)/2),pos=new Map(a.order.map((id,i)=>[id,i]));
  const v=s.events.filter(e=>(pos.get(e.pair[0])<pos.get(e.pair[1]))!==(e.choice==='left')).length;
  console.log(n,prior,k?'BT':'graph',s.events.length,acc.toFixed(4),(2*acc-1).toFixed(4),v,(a.travel/n/s.events.length).toFixed(3),a.max,a.unrelated,(a.ms/s.events.length).toFixed(2));});
}
