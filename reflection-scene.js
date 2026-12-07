import {layoutArchive} from './universe-layout.js';

const ns='http://www.w3.org/2000/svg';
const views=new Map();
let scene;
function viewport(){
  const root=document.createElement('div'),world=document.createElement('div');
  root.className='scene';root.tabIndex=0;world.className='scene-world';root.append(world);
  const details=document.createElement('output');details.className='fixture-info';root.append(details);
  const svg=document.createElementNS(ns,'svg');world.append(svg);
  const nodes=new Map();let bounds,cam,key,current;
  function draw(){world.style.transform='translate('+cam.x+'px,'+cam.y+'px) scale('+cam.z+')';}
  function fit(){
    if(!bounds)return;
    const scale=Math.min(1.6,(root.clientWidth-36)/Math.max(1,bounds.r-bounds.l),(root.clientHeight-52)/Math.max(1,bounds.b-bounds.t));
    cam.z=Math.max(.005,scale);cam.x=root.clientWidth/2-(bounds.l+bounds.r)*cam.z/2;cam.y=root.clientHeight/2-(bounds.t+bounds.b)*cam.z/2;draw();
  }
  function zoom(mult,x=root.clientWidth/2,y=root.clientHeight/2){const z=Math.max(.005,Math.min(5,cam.z*mult));cam.x=x-(x-cam.x)*z/cam.z;cam.y=y-(y-cam.y)*z/cam.z;cam.z=z;draw();}
  root.onwheel=e=>{e.preventDefault();const rect=root.getBoundingClientRect();if(e.ctrlKey||e.metaKey)zoom(Math.exp(-e.deltaY*.01),e.clientX-rect.left,e.clientY-rect.top);else{cam.x-=e.deltaX;cam.y-=e.deltaY;draw();}};
  let drag;
  const pointers=new Map(),distance=(a,b)=>Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
  root.onpointerdown=e=>{const p={x:e.clientX,y:e.clientY};pointers.set(e.pointerId,p);drag={...p,moved:pointers.size>1};};
  root.onpointermove=e=>{
    const p=pointers.get(e.pointerId);if(!p||!drag)return;
    const now={x:e.clientX,y:e.clientY},other=[...pointers].find(([id])=>id!==e.pointerId)?.[1];
    const dx=now.x-drag.x,dy=now.y-drag.y;
    if(!other&&!drag.moved&&Math.hypot(dx,dy)<4)return;
    root.setPointerCapture(e.pointerId);
    if(other){
      const rect=root.getBoundingClientRect();
      cam.x+=(now.x-p.x)/2;cam.y+=(now.y-p.y)/2;
      zoom(distance(now,other)/distance(p,other),(now.x+other.x)/2-rect.left,(now.y+other.y)/2-rect.top);
    }else{cam.x+=dx;cam.y+=dy;draw();}
    pointers.set(e.pointerId,now);drag={...now,moved:true};
  };
  root.onpointerup=root.onpointercancel=e=>{pointers.delete(e.pointerId);const other=pointers.values().next().value;if(other)drag={...other,moved:true};};
  root.onpointerleave=e=>{if(!root.hasPointerCapture(e.pointerId))pointers.delete(e.pointerId);};
  root.onclick=e=>{if(drag?.moved){e.stopPropagation();e.preventDefault();}drag=null;};
  root.onkeydown=e=>{if('+-'.includes(e.key))zoom(e.key==='+'?1.25:.8);else if(e.key.startsWith('Arrow')){cam.x+=({ArrowLeft:40,ArrowRight:-40}[e.key]||0);cam.y+=({ArrowUp:40,ArrowDown:-40}[e.key]||0);draw();}else return;e.preventDefault();e.stopPropagation();};
  function focus(){
    if(!current)return;
    cam.x=Math.min(40,Math.max(0,(root.clientWidth-201*cam.z)/2))-current.x*cam.z;
    cam.y=root.clientHeight/2-(current.y+38)*cam.z;draw();
  }
  function update(s,d,model,select){
    const next=s.id+s.mode,initial=key!==next;
    const previous=current;current=null;details.textContent='';
    if(initial){key=next;nodes.forEach(n=>n.remove());nodes.clear();svg.replaceChildren();cam=views.get(key)||{x:0,y:0,z:1};}
    const seen=new Set();bounds={l:Infinity,r:-Infinity,t:Infinity,b:-Infinity};
    function item(id,tag,x,y,w,h){
      let n=nodes.get(id);if(!n){n=document.createElement(tag);nodes.set(id,n);world.append(n);}
      seen.add(id);const geometry=[x,y,w,h].join(',');
      if(n.dataset.geometry!==geometry){Object.assign(n.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});n.dataset.geometry=geometry;}
      bounds.l=Math.min(bounds.l,x);bounds.r=Math.max(bounds.r,x+w);bounds.t=Math.min(bounds.t,y);bounds.b=Math.max(bounds.b,y+h);
      return n;
    }
    function row(id,caption){
      const span=document.createElement('span'),a=d.albums[id];
      if(a?.image){const img=document.createElement('img');img.src=a.image;img.loading='lazy';img.alt='';span.append(img);}
      span.append(document.createTextNode(a?.title||caption));return span;
    }
    if(s.mode==='Organic Universe'){
      const collection=d.collections.find(c=>c.id===s.cid);
      for(const p of layoutArchive({...d,collections:[collection]})[0].nodes){
        const n=item(p.id,'div',p.x,p.y,p.size,p.size);n.className='scene-record'+(!s.settled&&s.pair.includes(p.id)?' paired':'');n.style.rotate=p.tilt+'deg';n.title=p.rank+' · '+d.albums[p.id].title;
        if(!n.childElementCount)n.append(row(p.id,''));
      }
    }else{
      const rounds=new Map(),positions=new Map(),first=Math.ceil(s.seeding.length/2),height=2**Math.ceil(Math.log2(first))*92,maxStage=Math.ceil(Math.log2(s.seeding.length));
      for(const g of model.games){const k=g.path+g.stage;if(!rounds.has(k))rounds.set(k,[]);rounds.get(k).push(g);}
      let path='';
      for(const [k,games] of rounds){
        const g=games[0],secondary=g.path==='Rediscovery path',final=g.path==='Final reflection';
        const x=(final?maxStage*2+g.stage-2:secondary?g.stage:g.stage*2-2)*238,y0=secondary?height+76:0;
        const heading=item('heading'+k,'strong',x,y0,210,25);if(!heading.textContent)heading.textContent=g.path+' · '+g.stage;
        games.forEach((game,i)=>{
          const y=y0+32+(i+.5)*height/games.length-38;
          const n=item(game.slot,'button',x,y,201,76),eligible=!game.event&&game.pair.every(Boolean);
          const selected=s.slot===game.slot,status=game.event?'Recorded':game.bye?'Bye':game.deferred?'Deferred':selected?'Current':eligible?'Available':'Pending';
          const signature=JSON.stringify([game.pair,selected,status,game.event?.choice,(s.recommendedSlot??s.slot)===game.slot]);
          if(n.dataset.signature!==signature){
            n.dataset.signature=signature;n.className='fixture '+(selected?'paired':'');n.dataset.ready=eligible?'true':'false';n.setAttribute('aria-disabled',String(!eligible));
            n.title=[game.path+' · Stage '+game.stage,status,...game.parents.filter(Boolean).map(parent=>'From '+parent)].join(' · ');
            const label=document.createElement('small');label.textContent=status+((s.recommendedSlot??s.slot)===game.slot?' · Suggested':'');
            n.replaceChildren(label,...game.pair.map((id,j)=>{const line=row(id,id===null?'Bye':'Awaiting placement');if(game.event?.choice===(j?'right':'left'))line.append(' ↑');return line;}));
          }
          n.onclick=()=>{if(drag?.moved)return;
            if(eligible)select(game.slot);
            else details.textContent=[game.path+' · Stage '+game.stage,status,...game.pair.map(id=>id?d.albums[id].title:id===null?'Bye':'Awaiting placement'),game.event?.note,...game.parents.filter(Boolean).map(id=>'From '+id)].filter(Boolean).join(' · ');
          };
          if(s.slot===game.slot)current={x,y,slot:game.slot};
          positions.set(game.slot,{x,y});
          game.parents.forEach((parent,j)=>{const p=positions.get(parent);if(!p)return;const start=p.x+201,end=x,mid=(start+end)/2;path+='M'+start+' '+(p.y+38)+'H'+mid+'V'+(y+31+23*j)+'H'+end;});
        });
      }
      let lines=svg.firstChild;if(!lines){lines=document.createElementNS(ns,'path');svg.append(lines);}if(lines.getAttribute('d')!==path)lines.setAttribute('d',path);
    }
    for(const [id,n] of nodes)if(!seen.has(id)){n.remove();nodes.delete(id);}
    root.hidden=false;root.setAttribute('aria-label',s.mode+' workspace');
    if(initial&&!views.has(key)){if(current){cam.z=Math.min(1.12,Math.max(.35,(root.clientWidth-24)/201));focus();}else fit();}
    else if(!initial&&current&&previous?.slot!==current.slot){
      const left=cam.x+current.x*cam.z,top=cam.y+current.y*cam.z;
      if(left<8||top<8||left+201*cam.z>root.clientWidth-8||top+76*cam.z>root.clientHeight-8)focus();
      else draw();
    }else draw();
    views.set(key,cam);
  }
  return {update,fit,focus,zoom,root};
}
export function sceneView(){return scene??=viewport();}
export function hideScene(){if(scene)scene.root.hidden=true;}
export function clearScene(){scene?.root.remove();scene=null;views.clear();}
