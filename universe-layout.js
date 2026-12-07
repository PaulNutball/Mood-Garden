// All positions are based on rank and collection identity, never the window size.
const widths = [150, 137, 131, 123, 116];

function noise(seed, n) {
  const value = Math.sin(seed * 0.00019 + n * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function seedFor(id) {
  let seed = 17;
  for (const ch of id) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) >>> 0;
  return seed;
}

function rowCapacity(first) {
  if (first === 0) return 3;
  if (first < 15) return 4;
  if (first < 30) return 5;
  return first < 60 ? 4 : 3;
}

export function sizeFor(rank) {
  if (rank <= 5) return widths[rank - 1];
  if (rank <= 15) return 98 - (rank - 6) * 1.7;
  if (rank <= 30) return 72 - (rank - 16) * 0.9;
  return Math.max(39, 58 - Math.log1p(rank - 31) * 3);
}

export function icebergLayout(id, albumIds) {
  const seed = seedFor(id);
  const nodes = [];
  let y = 0, row = 0;
  for (let first = 0; first < albumIds.length;) {
    const count = Math.min(rowCapacity(first), albumIds.length - first);
    const rowNodes = Array.from({length:count}, (_, index) => {
      const rank = first + index + 1;
      const size = sizeFor(rank);
      return {id:albumIds[first + index], rank, size,
        dy:noise(seed, rank) * (rank <= 5 ? 42 : 29),
        tilt:noise(seed, rank + 1331) * 9 - 4.5};
    });
    const gap = (first < 15 ? 34 : 27) + noise(seed, row + 690) * 13;
    const width = rowNodes.reduce((total, node) => total + node.size, 0) + gap * (count - 1);
    let x = -width / 2 + Math.sin(row * 1.76 + seed % 3) * 25;
    // Slightly offset the leading record from its neighbours.
    const ordered = row % 2 ? [...rowNodes].reverse() : [...rowNodes];
    if (!row && count === 3) [ordered[0], ordered[1]] = [ordered[1], ordered[0]];
    for (const node of ordered) {
      node.x = x;
      node.y = y + (node.rank === 1 ? 0 : node.dy + (row ? 0 : 22));
      x += node.size + gap;
    }
    nodes.push(...rowNodes);
    y = Math.max(...rowNodes.map(node => node.y + node.size)) + (first < 15 ? 32 : 22);
    first += count;
    row++;
  }
  return {nodes, bottom:Math.max(y, 120)};
}

function icebergPositions(collectionId, ids) {
  const positions = {};
  let precedingY = -Infinity;
  for (const n of icebergLayout(collectionId,ids).nodes) {
    const y = Math.max(precedingY, n.y + n.size / 2);
    positions[n.id] = {x:n.x+n.size/2, y, size:n.size, manual:false, tilt:n.tilt};
    precedingY = y;
  }
  return positions;
}

export function seedPositions(collectionId, ids) {
  const points={}, seed=seedFor(collectionId);
  const rows=Math.max(1,Math.floor((Math.sqrt(8*ids.length+1)-1)/2));
  const extra=ids.length-rows*(rows+1)/2;
  let first=0, row=0, top=0;
  while(first<ids.length){
    const capacity=row+1+(row>=rows-extra?1:0), count=Math.min(capacity,ids.length-first);
    const width=capacity*168, tallest=sizeFor(first+1);
    for(let i=0;i<count;i++){
      const rank=first+i+1, size=sizeFor(rank);
      const x=count===1?0:(i/(count-1)-0.5)*(width-tallest);
      points[ids[first+i]]={x:x+(noise(seed,rank)-0.5)*10,y:top+tallest/2+i*4,size,manual:false,tilt:noise(seed,rank+90)*8-4};
    }
    top+=tallest+25+count*4;
    first+=count;row++;
  }
  return points;
}

export function layoutArchive(archive) {
  const sequence = [...archive.collections].sort((a,b) => Number(a.year || Infinity) - Number(b.year || Infinity));
  const fields=sequence.map(collection => ({
    collection, origin:0,
    nodes:archive.orders[collection.id].map((id,i) => {
      const p = archive.spatial[collection.id][id];
      return {id, rank:i+1, x:p.x-p.size/2, y:p.y-p.size/2, size:p.size, tilt:p.tilt};
    })
  }));
  let previousRight=0;
  fields.forEach((field,index)=>{
    const edges=field.nodes.reduce((box,n)=>({left:Math.min(box.left,n.x),right:Math.max(box.right,n.x+n.size)}),{left:-320,right:320});
    if(index)field.origin=previousRight+160-edges.left;
    previousRight=field.origin+edges.right;
  });
  return fields;
}

export function sortByHeight(state, cid) {
  const positions = state.spatial[cid];
  // Stable sort uses the preceding order as the tie breaker.
  state.orders[cid].sort((a,b) => positions[a].y - positions[b].y);
}

export function placeAtRank(state, cid, id, position) {
  const ids = state.orders[cid];
  const from = ids.indexOf(id);
  if (from < 0 || position === from+1 || !Number.isInteger(position) || position<1 || position>ids.length) return;
  ids.splice(from,1);
  ids.splice(position-1,0,id);
  const points=state.spatial[cid], point=points[id];
  const before=points[ids[position-2]], after=points[ids[position]];
  if ((!before || point.y >= before.y) && (!after || point.y <= after.y)) return;
  if (before && after) point.y = before.y/2 + after.y/2;
  else if (before) point.y = before.y + (before.size+point.size)/2 + 20;
  else if (after) point.y = after.y - (after.size+point.size)/2 - 20;
}

export function organize(state,cid,selection,action) {
  const points=state.spatial[cid], order=state.orders[cid];
  const ids=order.filter(id=>selection.has(id));
  if (!ids.length) return;
  const first=points[ids[0]], last=points[ids.at(-1)];
  const top=first.y, bottom=last.y;
  const left=ids.reduce((min,id)=>Math.min(min,points[id].x),Infinity);
  const step=ids.reduce((max,id)=>Math.max(max,points[id].size),0)+28;
  const columns=Math.ceil(Math.sqrt(ids.length));
  const meanX=ids.reduce((sum,id)=>sum+points[id].x/ids.length,0);
  const average=ids.reduce((sum,id)=>sum+points[id].size/ids.length,0);
  const template=action==='iceberg'?icebergPositions(cid,ids):action==='pyramid'?seedPositions(cid,ids):null;
  ids.forEach((id,i)=>{
    const p=points[id];
    switch(action) {
      case 'grid': p.x=left+(i%columns)*step;p.y=top+Math.floor(i/columns)*step;break;
      case 'pyramid': case 'iceberg': p.x=meanX+template[id].x;p.y=top+template[id].y-template[ids[0]].y;break;
      case 'hierarchy': p.x=meanX;p.y=top+i*step;break;
      case 'align-x': p.x=meanX;break;
      case 'align-y': p.y=top;break;
      case 'distribute': if(ids.length>2)p.y=top+(bottom-top)*i/(ids.length-1);break;
      case 'normalize': p.size=average;p.manual=true;break;
      case 'default': p.size=sizeFor(order.indexOf(id)+1);p.manual=false;break;
    }
  });
  sortByHeight(state,cid);
}

// At fixed y each oriented square excludes one horizontal interval. Intersect
// the projections on both squares' edge normals (the separating axis test).
export function cleanOverlaps(points, ids) {
  const boxes=ids.map(id=>{
    const p=points[id], angle=(p.tilt||0)*Math.PI/180;
    const u=[Math.cos(angle),Math.sin(angle)],v=[-u[1],u[0]];
    return {id,x:p.x,y:p.y,half:p.size/2,u,v};
  });
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
  function interval(a,b,gap){
    let lo=-Infinity,hi=Infinity;
    for(const axis of [a.u,a.v,b.u,b.v]){
      const radius=a.half*(Math.abs(dot(axis,a.u))+Math.abs(dot(axis,a.v)))+
        b.half*(Math.abs(dot(axis,b.u))+Math.abs(dot(axis,b.v)))+gap;
      const offset=(a.y-b.y)*axis[1];
      if(Math.abs(axis[0])<1e-9){if(Math.abs(offset)>=radius)return;continue;}
      const l=b.x+(-radius-offset)/axis[0],r=b.x+(radius-offset)/axis[0];
      lo=Math.max(lo,Math.min(l,r));hi=Math.min(hi,Math.max(l,r));
      if(lo>=hi)return;
    }
    return [lo,hi];
  }
  const fixed=[],moving=[],changes=[];
  // Keep the first noncolliding set anchored, including isolated covers.
  for(const a of boxes){
    if(fixed.some(b=>{const i=interval(a,b,0);return i&&i[0]<a.x&&a.x<i[1];}))moving.push(a);
    else fixed.push(a);
  }
  for(const a of moving){
    const spans=fixed.map(b=>interval(a,b,4)).filter(Boolean).sort((l,r)=>l[0]-r[0]);
    let lo,hi;
    for(const [l,r] of spans){
      if(hi===undefined||l>hi){if(lo<a.x&&a.x<hi)break;lo=l;hi=r;}
      else hi=Math.max(hi,r);
    }
    if(lo<a.x&&a.x<hi){
      const before=a.x;a.x=a.x-lo<=hi-a.x?lo:hi;
      points[a.id].x=a.x;changes.push({id:a.id,before,after:a.x});
    }
    fixed.push(a);
  }
  return changes;
}
