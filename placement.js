import {preferenceGraph} from './preference-graph.js';
// Maximize the pairwise logistic log likelihood with independent Gaussian priors.
// Each recorded decisive event contributes exactly one likelihood term.
export function fitPlacement(s){
  const ids=s.ids,index=new Map(ids.map((id,i)=>[id,i]));
  const neutral=s.prior==='import',precision=neutral?0.5:3;
  const prior=ids.map((_,i)=>neutral?0:Math.min(4,(ids.length-1)*.08)*(0.5-i/(ids.length-1)));
  const strength=[...prior],opponents=ids.map(()=>new Map());
  function add(i,j,preferred){
    const record=opponents[i].get(j)||[0,0];record[0]+=Number(preferred);record[1]++;opponents[i].set(j,record);
  }
  for(const e of s.events){
    if(e.choice!=='left'&&e.choice!=='right')continue;
    const [a,b]=e.pair.map(id=>index.get(id));add(a,b,e.choice==='left');add(b,a,e.choice==='right');
  }
  // Coordinate Newton ascent. The prior gives each one-dimensional update positive curvature.
  for(let pass=0;pass<80;pass++){
    let maxStep=0;
    for(let i=0;i<ids.length;i++){
      let gradient=precision*(prior[i]-strength[i]),curvature=precision;
      for(const [j,[yes,total]] of opponents[i]){
        const p=1/(1+Math.exp(strength[j]-strength[i]));
        gradient+=yes-total*p;curvature+=total*p*(1-p);
      }
      const step=Math.max(-1,Math.min(1,gradient/curvature));strength[i]+=step;maxStep=Math.max(maxStep,Math.abs(step));
    }
    if(maxStep<1e-9)break;
  }
  const score=new Map(ids.map((id,i)=>[id,strength[i]]));
  const order=[...ids].sort((a,b)=>Math.round(score.get(b)*1e7)-Math.round(score.get(a)*1e7));
  return {score,order,prior:new Map(ids.map((id,i)=>[id,prior[i]])),precision};
}
export function placementDiagnostic(s,id){
  const current=fitPlacement(s),previous=fitPlacement({...s,events:s.events.slice(0,-1)});
  const records=s.events.map((event,i)=>({...event,sequence:i+1})).filter(e=>e.pair.includes(id));
  const disagree=records.filter(e=>['left','right'].includes(e.choice)&&current.order.indexOf(e.pair[e.choice==='left'?0:1])>current.order.indexOf(e.pair[e.choice==='left'?1:0]));
  const graph=preferenceGraph(s.ids,s.events),paths={};
  for(const e of records){const path=e.slot?.split('-')[0]||'Supplemental';
    const counts=paths[path]??={preferred:0,alternate:0,same:0,skip:0};
    const outcome=['same','skip'].includes(e.choice)?e.choice:e.pair[e.choice==='left'?0:1]===id?'preferred':'alternate';counts[outcome]++;
  }
  const opponents=[...new Set(records.map(e=>e.pair.find(other=>other!==id)))].map(other=>({id:other,strength:current.score.get(other)}));
  return {paths,opponents,cycle:graph.groups[graph.group.get(id)],decisive:records.filter(e=>['left','right'].includes(e.choice)).length,
    movementBasis:previous.score.get(id)===current.score.get(id)?'Other albums changed placement':'Updated pairwise strength relative to nearby albums',album:id,original:s.ids.indexOf(id)+1,previous:previous.order.indexOf(id)+1,current:current.order.indexOf(id)+1,
    previousStrength:previous.score.get(id),strength:current.score.get(id),prior:current.prior.get(id),precision:current.precision,
    latest:s.events.at(-1),records,disagree};
}
