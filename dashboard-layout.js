import {datasets} from './statistics-datasets.js';
export const dashboardKey='mood-garden.statistics.dashboard';
export const layouts={Focus:['full'],Comparison:['medium','medium'],Grid:['medium','medium','medium','medium'],Feature:['full','medium','medium'],Mixed:['large','small','small','small','small'],Overview:['small','small','small','medium','medium']};
export function makeModule(dataset,size='medium'){
  return {id:crypto.randomUUID(),dataset,chart:datasets[dataset][1][0],size,limit:dataset==='diversity'?'all':'10',sort:'default',units:'both',source:'global',range:'global',from:1,to:10};
}
export function preset(name,data,ranked){
  const varied=['genres','decade','month','year','artist'].filter(k=>data.groups[k].size>1&&(k!=='artist'||data.groups.artist.size<data.known.artist));
  const choices=[...new Set([...varied,'diversity',...(ranked?['ranked']:[]),'coverage','tracks','duration'])];
  return layouts[name].map((size,i)=>makeModule(choices[i%choices.length],size));
}
export function validDashboard(value){
  if(value?.version!==1||!Object.hasOwn(layouts,value.layout)||!value.pages||!Object.hasOwn(value.pages,value.layout))return false;
  return Object.entries(value.pages).every(([name,modules])=>Object.hasOwn(layouts,name)&&Array.isArray(modules)&&new Set(modules.map(m=>m?.id)).size===modules.length&&modules.every(m=>
    typeof m?.id==='string'&&Object.hasOwn(datasets,m.dataset)&&datasets[m.dataset][1].includes(m.chart)&&['small','medium','large','full'].includes(m.size)));
}
