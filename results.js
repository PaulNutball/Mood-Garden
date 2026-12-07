const node=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
const path=e=>e.slot?.split('-')[0]||'Supplemental';
export function recordFor(e,id,i){
  const preferred=e.pair[e.choice==='left'?0:1]===id;
  const outcome=e.choice==='same'?'Same-Same but Different':e.choice==='skip'?'Skipped':preferred?'Preferred':'Alternate';
  return {opponent:e.pair.find(a=>a!==id),path:path(e),sequence:i+1,note:e.note,outcome,
    symbol:({'Preferred':'↑','Alternate':'↓','Skipped':'○','Same-Same but Different':'≈'})[outcome]};
}
export function resultsTable(root,{s,order,model,album,move,undo}){
  const bar=node('div');bar.className='controls';
  const compare=node('button','Compare original order'),reset=node('button','Undo adjustment');
  reset.disabled=!s.adjustments?.length;reset.onclick=undo;bar.append(compare);if(move)bar.append(reset);
  const box=node('div');box.className='results-scroll';box.tabIndex=0;
  const table=node('table');table.className='results-table';box.append(table);root.append(bar,box);
  const head=table.createTHead().insertRow(),labels=['Rank','Cover','Album / artist','Original','Comparison history','Record','Movement','Placement'];
  for(const name of labels)head.append(node('th',name));
  const optional=node('th','Original album');optional.hidden=true;head.append(optional);
  compare.onclick=()=>{optional.hidden=!optional.hidden;for(const cell of table.querySelectorAll('.original-title'))cell.hidden=optional.hidden;compare.setAttribute('aria-pressed',String(!optional.hidden));};
  const body=table.createTBody(),eligible=new Set(s.ids),events=new Map(order.map(id=>[id,[]])),positions=new Map(order.map((id,i)=>[id,i]));
  s.events.forEach((e,i)=>e.pair.forEach(id=>events.get(id)?.push(recordFor(e,id,i))));
  let dragged;
  for(const [i,id] of order.entries()){
    const a=album(id),old=s.baseline.indexOf(id),delta=old-i,row=body.insertRow(),records=events.get(id);
    row.insertCell().textContent=i+1;
    const art=row.insertCell();if(a.image){const img=node('img');img.src=a.image;img.alt='';img.loading='lazy';art.append(img);}
    const title=row.insertCell();title.append(node('strong',a.title),node('small',a.artist));
    row.insertCell().textContent=old+1;
    const timeline=row.insertCell(),markers=node('div'),caption=node('small');markers.className='markers';timeline.append(markers,caption);
    const tally=new Map();let yes=0,no=0;
    for(const r of records){
      const other=album(r.opponent),description=[r.sequence+'. '+r.outcome,other.title,other.artist,r.path,r.note].filter(Boolean).join(' · ');
      const button=node('button',r.symbol);button.dataset.outcome=r.outcome;button.title=description;button.setAttribute('aria-label',description);
      button.onfocus=button.onmouseenter=button.onclick=()=>caption.textContent=description;
      markers.append(button);const t=tally.get(r.path)||[0,0];if(r.symbol==='↑'){t[0]++;yes++;}if(r.symbol==='↓'){t[1]++;no++;}tally.set(r.path,t);
    }
    row.insertCell().textContent=yes+'–'+no;row.insertCell().textContent=delta>0?'↑ '+delta:delta<0?'↓ '+(-delta):'—';
    const details=node('details'),cycle=model.graph?.groups[model.graph.group.get(id)]?.length>1;
    const unresolved=records.filter(r=>r.symbol==='≈'||r.symbol==='○'||(r.symbol==='↑')!==(i<positions.get(r.opponent)));
    details.append(node('summary',cycle?'Contradictory':unresolved.length?'Unresolved':records.length?'Evidence':'Original order'));
    row.insertCell().append(details);
    details.ontoggle=()=>{
      if(!details.open||details.children.length>1)return;
      for(const label of ['Primary path','Rediscovery path','Final reflection','Supplemental'])details.append(node('small',label+' · '+(tally.get(label)||[0,0]).join('–')));
      if(cycle)details.append(node('small','Contradictory group · '+model.graph.groups[model.graph.group.get(id)].map(x=>album(x).title).join(', ')));
      for(const r of records)details.append(node('small',r.symbol+' '+album(r.opponent).title+' · '+r.path+' · '+r.sequence));
      if(eligible.has(id)){
        const inferred=s.ids.filter(other=>other!==id&&!model.graph.edges.get(id).has(other)&&model.graph.group.get(id)!==model.graph.group.get(other)&&model.graph.reaches(id,other));
        if(inferred.length)details.append(node('small','Inferred above · '+inferred.map(x=>album(x).title).join(', ')));
        if(!move)return;
        const target=node('input');target.type='number';target.min=1;target.max=order.length;target.value=i+1;target.setAttribute('aria-label','Destination rank for '+a.title);
        for(const [label,offset] of [['Up',-1],['Down',1],['Move',0]]){
          const b=node('button',label);b.onclick=()=>move(id,offset?i+offset:Number(target.value)-1,offset);
          if(!offset)details.append(target);details.append(b);
        }
      }
    };
    const orig=row.insertCell();orig.className='original-title';orig.hidden=true;orig.textContent=album(s.baseline[i]).title;
    row.draggable=Boolean(move)&&eligible.has(id);row.ondragstart=e=>{if(e.target.closest('button,input,details')){e.preventDefault();return;}dragged=id;e.dataTransfer.setData('text/plain',id);};
    row.ondragover=e=>{if(dragged&&eligible.has(id))e.preventDefault();};
    row.ondrop=e=>{e.preventDefault();if(dragged&&eligible.has(id))move(dragged,i,0);dragged=null;};row.ondragend=()=>dragged=null;
  }
}
