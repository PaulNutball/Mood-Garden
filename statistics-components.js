export function el(tag,text,parent,cls){
  const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;parent?.append(n);return n;
}
export function button(root,text,fn){const n=el('button',text,root);n.type='button';n.onclick=fn;return n;}
export function select(root,label,options,selected,onChange){
  const n=el('select',null,el('label',label+' ',root));
  for(const [key,text] of options)n.add(new Option(text,key));
  n.value=selected;n.onchange=()=>onChange(n.value);return n;
}
export const percent=n=>n==null?'—':(100*n).toFixed(1)+'%';
export function bar(root,label,values,detail,fn){
  const n=button(root,'',fn);n.className='bar';el('span',label,n);
  const track=el('span',null,n);for(const value of values)el('i',null,track).style.width=(Math.max(0,Math.min(1,value||0))*100)+'%';
  el('small',detail,n);return n;
}
export function cover(root,album){
  if(!album.image){el('span',null,root,'placeholder');return;}
  const img=el('img',null,root);img.alt='';img.loading='lazy';img.src=album.image;
}
