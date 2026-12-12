import {el,button,cover,percent} from './statistics-components.js';
const palette=['#ad9bc9','#80acbb','#93b49f','#d3aa8e','#bd92a8','#80b3ac','#a0a9ca','#c2b187'];
const color=label=>palette[[...label].reduce((h,c)=>(h*31+c.codePointAt(0))>>>0,0)%palette.length];
const number=n=>Number(n.toFixed(2)).toLocaleString();
const svgNS='http://www.w3.org/2000/svg';
function shape(parent,tag,attrs){
  const n=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  parent.append(n);return n;
}
const packMemo=new Map();
export function geometry(type,items){
  const values=items.map(i=>i.value),key=JSON.stringify([type,values]);
  if(packMemo.has(key))return packMemo.get(key);
  const root=globalThis.d3.hierarchy({children:values.map(value=>({value}))}).sum(d=>d.value||0);
  if(type==='bubbles')globalThis.d3.pack().size([400,300]).padding(2)(root);
  else globalThis.d3.treemap().size([400,300])(root);
  const nodes=root.leaves().map(n=>type==='bubbles'?{cx:n.x,cy:n.y,r:n.r}:{x:n.x0,y:n.y0,width:n.x1-n.x0,height:n.y1-n.y0,rx:3});
  if(packMemo.size>=24)packMemo.delete(packMemo.keys().next().value);packMemo.set(key,nodes);return nodes;
}
function valueText(item,model,units){
  const count=number(item.value)+' '+model.unit;
  if(model.unit==='share')return percent(item.secondary)+' / '+percent(item.value);
  if(model.denominator==null||!model.denominator)return count;
  const share=percent(item.value/model.denominator);
  return units==='percent'?share:units==='count'?count:count+' · '+share;
}
function sector(start,end,inner){
  const point=(angle,r)=>[200+Math.sin(angle)*r,150-Math.cos(angle)*r].join(' ');
  const large=end-start>Math.PI?1:0;
  return 'M '+point(start,140)+' A 140 140 0 '+large+' 1 '+point(end,140)+(inner?' L '+point(end,inner)+' A '+inner+' '+inner+' 0 '+large+' 0 '+point(start,inner):' L 200 150')+' Z';
}
export function drawChart(root,module,model,onPick,onImprove,selected){
  const {items,caption}=model,type=module.chart;
  if(caption)el('p',caption,root,'chart-caption');
  if(!items.length){
    const n=el('div',null,root,'chart-empty');
    const metadata=['genres','pairs','month','year','decade','country','duration','tracks'].includes(module.dataset);
    el('strong',metadata?'No matching metadata yet':'No matching observations',n);
    if(metadata)button(n,'Improve metadata',onImprove);return;
  }
  const label=i=>i.label+' · '+valueText(i,model,module.units)+(i.detail?' · '+i.detail:'');
  function pick(item,n){n.setAttribute('aria-pressed','true');onPick(item.rows,item.label);}
  function interactive(n,i){
    n.classList.add('mark');n.setAttribute('role','button');n.setAttribute('tabindex','0');n.setAttribute('aria-label',label(i));n.setAttribute('aria-pressed',String(selected===i.label));
    shape(n,'title',{}).textContent=label(i);n.onclick=()=>pick(i,n);
    n.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();pick(i,n);}};
  }
  function itemButton(parent,i,text){
    const b=button(parent,text,()=>pick(i,b));b.setAttribute('aria-label',label(i));b.setAttribute('aria-pressed',String(selected===i.label));return b;
  }
  if(type==='number'||type==='diversity'){
    const isArtist=module.dataset==='diversity';
    const panel=el('div',null,root,type==='diversity'?'diversity-panel':'number-panel'),summary=el('div',null,panel);
    el('strong',isArtist?model.artistCount:number(items[0].value),summary,'big-number');
    el('p',isArtist?'distinct credits across '+model.credited+' credited albums':items[0].detail,summary);
    if(type==='diversity'){
      const dots=el('div',null,panel,'diversity-dots');
      const total=items.reduce((sum,item)=>sum+item.rows.length,0);
      dots.style.setProperty('--dot-columns',String(Math.max(2,Math.min(12,Math.ceil(Math.sqrt(total*1.5))))));
      const caption=el('p','',summary,'dot-caption');
      for(const item of items){
        for(const row of item.rows){
          const b=button(dots,'',()=>onPick([row],row.album.title));
          b.style.setProperty('--label-color',color(item.label));
          b.title=b.ariaLabel=item.label+' · '+row.album.title;
          b.onfocus=b.onpointerenter=()=>{caption.textContent=b.title;};
          b.onblur=b.onpointerleave=()=>{caption.textContent='';};
        }
      }
    }else itemButton(root,isArtist?{label:'Credited albums',value:model.credited,rows:items.flatMap(i=>i.rows)}:items[0],'Inspect albums');
    return;
  }
  if(type==='artwork'){
    const grid=el('div',null,root,'art-grid');
    for(const i of items){const r=i.rows[0];if(!r)continue;const b=itemButton(grid,i,'');cover(b,r.album);el('strong',module.dataset==='ranked'?r.album.title:i.label,b);
      el('small',module.dataset==='ranked'?'#'+r.rank+' · '+r.album.artist:i.rows.length+' albums',b);}
    return;
  }
  if(type==='table'){
    const scroll=el('div',null,root,'table-wrap'),t=el('table',null,scroll),head=el('tr',null,el('thead',null,t));
    for(const h of ['Category',model.unit==='share'?'Full / range':'Value','Albums'])el('th',h,head);
    const body=el('tbody',null,t);for(const i of items){const row=el('tr',null,body);itemButton(el('td',null,row),i,i.label);
      el('td',valueText(i,model,module.units)+(i.detail?' · '+i.detail:''),row);el('td',i.rows.length,row);}
    return;
  }
  const percentage=module.units!=='count'&&model.denominator>0;
  const maximum=percentage?model.denominator:Math.max(1,...items.map(i=>i.value));
  if(type==='bars'||type==='paired'){
    el('small',type==='paired'?'Full / range · 0–100%':('Scale · 0–'+(percentage?'100%':number(maximum)+' '+model.unit)),root);
    const graph=el('div',null,root,'horizontal-chart');
    for(const i of items){const b=itemButton(graph,i,'');el('span',i.label,b);const tracks=el('span',null,b);
      for(const [index,v] of (type==='paired'?[i.secondary,i.value]:[i.value/maximum]).entries()){
        const bar=el('i',null,tracks);bar.style.width=100*(v||0)+'%';bar.style.background=type==='paired'?palette[index]:color(i.label);}
      el('small',valueText(i,model,module.units),b);
    }return;
  }
  const chartBody=el('div',null,root,'chart-body'),stage=el('div',null,chartBody,'chart-stage');
  const svg=shape(stage,'svg',{viewBox:'0 0 400 300',role:'group','aria-label':module.dataset+' '+type});
  const positive=items.filter(i=>i.value>0),total=positive.reduce((n,i)=>n+i.value,0);
  if(type==='pie'||type==='donut'){
    let angle=0;
    for(const i of positive){
      const end=angle+2*Math.PI*i.value/total;
      const n=positive.length===1?shape(svg,'circle',type==='pie'?{cx:200,cy:150,r:140,fill:color(i.label)}:{cx:200,cy:150,r:106,fill:'none',stroke:color(i.label),'stroke-width':68}):
        shape(svg,'path',{d:sector(angle,end,type==='donut'?72:0),fill:color(i.label),stroke:'var(--surface)','stroke-width':1.2});
      interactive(n,i);angle=end;
    }
    if(type==='donut'){const t=shape(svg,'text',{x:200,y:160,'text-anchor':'middle',class:'center-value'});t.textContent=number(total);}
  }else if(type==='treemap'||type==='bubbles'){
    if(positive.length)geometry(type,positive).forEach((attrs,index)=>{
      const i=positive[index],n=shape(svg,type==='bubbles'?'circle':'rect',{...attrs,fill:color(i.label),stroke:'var(--surface)','stroke-width':1});interactive(n,i);
    });
  }else if(type==='columns'){
    const width=Math.max(400,items.length*36);svg.setAttribute('viewBox','0 0 '+width+' 300');svg.style.minWidth=width>400?width+'px':'';
    const step=(width-38)/items.length;
    for(const [y,val] of [[268,'0'],[142,percentage?'50%':number(maximum/2)],[16,percentage?'100%':number(maximum)]]){
      shape(svg,'path',{d:'M 37 '+y+' H '+width,stroke:'var(--line)'});shape(svg,'text',{x:1,y:y+4,class:'tick'}).textContent=val;
    }
    items.forEach((i,index)=>{const h=i.value/maximum*252,x=38+step*index;interactive(shape(svg,'rect',{x:x+step*.12,y:268-h,width:step*.76,height:h,rx:3,fill:color(i.label)}),i);
      shape(svg,'text',{x:x+step*.5,y:288,'text-anchor':'middle',class:'tick'}).textContent=i.label.length>7?i.label.slice(0,5)+'…':i.label;});
  }else if(type==='heatmap'&&module.dataset==='pairs'){
    const tags=[...new Set(items.flatMap(i=>i.axes))].sort(),step=Math.max(18,Math.min(52,235/tags.length));
    const size=69+tags.length*step;
    svg.setAttribute('viewBox','0 0 '+size+' '+size);
    if(tags.length>14){svg.style.minWidth=size+'px';svg.style.height=size+'px';}
    tags.forEach((tag,j)=>{
      const mid=67+(j+.5)*step,short=tag.length>11?tag.slice(0,10)+'…':tag;
      shape(svg,'text',{x:62,y:mid+3,'text-anchor':'end',class:'tick'}).textContent=short;
      shape(svg,'text',{transform:'translate('+mid+' 63) rotate(-65)',class:'tick'}).textContent=short;
    });
    for(const i of items){
      const [x,y]=i.axes.map(tag=>tags.indexOf(tag));
      for(const [col,row] of [[x,y],[y,x]]){
        const n=shape(svg,'rect',{x:67+col*step,y:67+row*step,width:step-1,height:step-1,rx:3,fill:palette[0],'fill-opacity':.18+.82*i.value/maximum});
        interactive(n,i);if(col>row)n.setAttribute('tabindex','-1');
      }
    }
    el('small','Albums sharing both genres · 0 to '+number(maximum),stage);
  }else if(type==='heatmap'){
    const cols=Math.ceil(Math.sqrt(items.length*4/3)),step=Math.min(90,390/cols,290/Math.ceil(items.length/cols));
    items.forEach((i,index)=>{const x=200-cols*step/2+(index%cols)*step,y=150-Math.ceil(items.length/cols)*step/2+Math.floor(index/cols)*step;
      interactive(shape(svg,'rect',{x,y,width:step-2,height:step-2,rx:5,fill:palette[0],'fill-opacity':.15+.85*i.value/maximum}),i);
      if(step>35)shape(svg,'text',{x:x+step/2,y:y+step*.55,'text-anchor':'middle',class:'cell-label'}).textContent=i.label.slice(0,5);
    });el('small','Intensity · 0 to '+number(maximum)+' '+model.unit,stage);
  }else if(type==='overlap'){
    const [a,b,c]=['First only','Shared','Second only'].map(s=>items.find(i=>i.label===s));
    const clipId='overlap-'+module.id;
    const clip=shape(shape(svg,'defs',{}),'clipPath',{id:clipId});shape(clip,'circle',{cx:145,cy:150,r:100});
    interactive(shape(svg,'circle',{cx:145,cy:150,r:100,fill:palette[0]}),a);
    interactive(shape(svg,'circle',{cx:255,cy:150,r:100,fill:palette[1]}),c);
    interactive(shape(svg,'circle',{cx:255,cy:150,r:100,fill:palette[2],'clip-path':'url(#'+clipId+')'}),b);
    [a,b,c].forEach((i,j)=>shape(svg,'text',{x:110+j*90,y:158,'text-anchor':'middle',class:'cell-label'}).textContent=i.value);
    el('small','Schematic · counts show membership',stage);
  }
  const legend=el('div',null,chartBody,'chart-legend');
  for(const i of items){const b=itemButton(legend,i,'');const swatch=el('i',null,b);swatch.style.background=type==='heatmap'?palette[0]:type==='overlap'?palette[{'First only':0,'Second only':1,Shared:2}[i.label]]:color(i.label);
    el('span',i.label,b);el('small',valueText(i,model,module.units),b);}
}
