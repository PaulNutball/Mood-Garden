import {datasets,chartNames,derive} from './statistics-datasets.js';
import {drawChart} from './statistics-charts.js';
import {layouts,makeModule,preset,validDashboard,dashboardKey} from './dashboard-layout.js';
import {el,button,select} from './statistics-components.js';

const details={Artists:['diversity','artistScore','artist','preference'],'Musical eras':['decade','year'],Genres:['genres','pairs'],Preferences:['preference'],'Release calendar':['month'],Collections:['overlap','agreement'],Reflection:['decisions','frequency','movement'],Coverage:['coverage','country']};
const options=obj=>Object.entries(obj);
const names=keys=>keys.map(k=>[k,k]);
export function createDashboard(api){
  let config,focus,drag,chosen=new Map(),opened=new Set(),sectionConfigs=new Map(),lastSection;
  try{const stored=JSON.parse(localStorage.getItem(dashboardKey));if(validDashboard(stored))config=stored;}catch{}
  const newPreset=name=>preset(name,api.global(),api.ranked());
  function persist(){try{localStorage.setItem(dashboardKey,JSON.stringify(config));}catch{api.message('Browser storage is full or unavailable. Layout changes apply for this visit.');}}
  function refresh(save=true){
    const active=document.activeElement,card=active?.closest('[data-module]'),group=active?.closest('.chart-settings,.chart-actions,.board-toolbar');
    const key=active?.closest('label')?.firstChild?.textContent||active?.textContent;
    api.render();if(save)persist();
    if(group&&key){
      const parent=card?[...document.querySelectorAll('[data-module]')].find(n=>n.dataset.module===card.dataset.module):document;
      const next=[...parent?.querySelectorAll('.'+group.className+' :is(button,select,input)')||[]].find(n=>(n.closest('label')?.firstChild?.textContent||n.textContent)===key);
      next?.focus({preventScroll:true});
    }
  }
  let lastCharts=new Map();
  function paint(root,section){
    const previous=lastCharts;lastCharts=new Map();
    const overview=section==='Overview';
    if(section!==lastSection){focus=null;lastSection=section;}
    if(!config){config={version:1,layout:'Focus',pages:{Focus:newPreset('Focus')}};persist();}
    let modules;
    if(overview){
      const controls=el('div',null,root,'board-toolbar');
      select(controls,'Layout',names(Object.keys(layouts)),config.layout,name=>{
        config.pages[name]??=newPreset(name);config.layout=name;focus=null;refresh();
      });
      modules=config.pages[config.layout];
      button(controls,'Add chart',()=>{const m=makeModule('artist');modules.push(m);opened.add(m.id);focus=null;refresh();});
      const reset=el('details',null,controls);el('summary','Reset layout',reset);
      button(reset,'Restore this preset',()=>{config.pages[config.layout]=newPreset(config.layout);focus=null;refresh();});
    }else{
      if(!sectionConfigs.has(section))sectionConfigs.set(section,details[section].map(k=>({...makeModule(k,'full'),dimension:section==='Artists'?'artist':'genres'})));
      modules=sectionConfigs.get(section);
    }
    const grid=el('div',null,root,'chart-grid');
    if(!modules.length){el('p','Add a chart to start this layout.',grid);return;}
    for(const [index,m] of modules.entries()){
      if(focus&&focus!==m.id)continue;
      const ctx=api.context(m),model=api.model(m,ctx);
      const signature=JSON.stringify([m,index,modules.length,focus,ctx.scope,chosen.get(m.id),opened.has(m.id),ctx.historyCaption]);
      const prior=previous.get(m.id);
      if(prior?.model===model&&prior.signature===signature&&prior.modules===modules){
        grid.append(prior.card);lastCharts.set(m.id,prior);continue;
      }
      const card=el('section',null,grid,'chart-card '+(focus?'focused full':m.size));card.dataset.module=m.id;
      const header=el('header',null,card,'chart-header'),title=el('div',null,header);

      el('small',ctx.scope,title,'scope');el('h3',datasets[m.dataset][0],title);
      const actions=el('div',null,header,'chart-actions');
      const settings=button(actions,'Settings',()=>{form.hidden=!form.hidden;settings.setAttribute('aria-expanded',String(!form.hidden));if(form.hidden)opened.delete(m.id);else opened.add(m.id);});
      settings.setAttribute('aria-expanded',String(opened.has(m.id)));
      button(actions,focus?'Return':'Expand',()=>{focus=focus?null:m.id;refresh(false);});
      if(overview&&!focus){
        const handle=button(actions,'⠿',()=>{form.hidden=false;opened.add(m.id);settings.setAttribute('aria-expanded','true');form.querySelector('.move')?.focus();});
        handle.draggable=true;handle.title=handle.ariaLabel='Move chart';handle.ondragstart=e=>{drag=m.id;e.dataTransfer.setData('text/plain',m.id);};handle.ondragend=()=>{drag=null;};
        card.ondragover=e=>{if(drag)e.preventDefault();};
        card.ondrop=e=>{e.preventDefault();const from=modules.findIndex(x=>x.id===drag);drag=null;if(from>=0&&from!==index){modules.splice(index,0,modules.splice(from,1)[0]);refresh();}};
      }
      const form=el('div',null,card,'chart-settings');form.hidden=!opened.has(m.id);
      function set(key,value){m[key]=value;refresh(overview);}
      if(overview)select(form,'Dataset',options(datasets).map(([k,v])=>[k,v[0]]),m.dataset,k=>{
        m.dataset=k;m.chart=datasets[k][1][0];chosen.delete(m.id);refresh();
      });
      const types=datasets[m.dataset][1].filter(t=>m.dataset!=='artistScore'||m.metric!=='best'||t==='table');
      select(form,'Chart',types.map(k=>[k,chartNames[k]]),m.chart,k=>set('chart',k));
      select(form,'Categories',names(['5','10','20','all']),m.limit,k=>set('limit',k));
      select(form,'Sort',[['default','Dataset order'],['descending','Highest value'],['ascending','Lowest value'],['name','Name']],m.sort,k=>set('sort',k));
      select(form,'Display',[['both','Counts and shares'],['count','Values'],['percent','Shares']],m.units,k=>set('units',k));
      if(m.dataset==='genres')select(form,'Genre shares',[['assignments','Genre assignments'],['fractional','Fractional albums']],m.weight||'assignments',k=>set('weight',k));
      if(m.dataset==='artistScore')select(form,'Measure',[['mean','Mean normalized rank'],['best','Highest-ranked album']],m.metric||'mean',k=>{if(k==='best')m.chart='table';set('metric',k);});
      if(m.dataset==='preference')select(form,'Compare by',[['genres','Genres'],['artist','Artists'],['year','Years'],['decade','Decades']],m.dimension||'genres',k=>set('dimension',k));
      const collections=api.collections().map(c=>[c.id,c.name]);
      select(form,'Chart source',[['global','Follow workspace'],['library','Album Library'],...collections],m.source,k=>set('source',k));
      if(ctx.ranked){
        select(form,'Chart range',[['global','Follow workspace'],['all','Full collection'],['10','Top 10'],['20','Top 20'],['50','Top 50'],['custom','Custom']],m.range,k=>set('range',k));
        if(m.range==='custom')for(const k of ['from','to']){const n=el('input',null,el('label',k+' ',form));n.type='number';n.min=1;n.value=m[k];n.onchange=()=>set(k,Math.max(1,Number(n.value)||1));}
      }
      if(['overlap','agreement'].includes(m.dataset)&&ctx.ranked&&ctx.other)select(form,'Compared with',collections.filter(([id])=>id!==ctx.cid),ctx.other,k=>set('other',k));
      if(overview){
        select(form,'Size',names(['small','medium','large','full']),m.size,k=>set('size',k));
        for(const [text,delta] of [['Move earlier',-1],['Move later',1]]){
          const b=button(form,text,()=>{modules.splice(index+delta,0,modules.splice(index,1)[0]);refresh();});b.className='move';b.disabled=!modules[index+delta];
        }
        button(form,'Duplicate',()=>{modules.splice(index+1,0,{...m,id:crypto.randomUUID()});focus=null;refresh();});
        button(form,'Remove',()=>{modules.splice(index,1);focus=null;opened.delete(m.id);chosen.delete(m.id);refresh();});
      }
      if(ctx.loadHistory)button(card,'Load historical sessions',ctx.loadHistory);
      drawChart(card,m,model, (rows,label)=>{chosen.set(m.id,label);
        for(const b of card.querySelectorAll('[aria-pressed]'))b.setAttribute('aria-pressed',String(b.getAttribute('aria-label')?.startsWith(label+' · ')));
        api.results(rows,label);},api.improve,chosen.get(m.id));
      lastCharts.set(m.id,{card,modules,model,signature});
    }
  }
  return paint;
}
