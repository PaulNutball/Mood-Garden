// Public release metadata only. User input cannot select a host or API path.
let nextRequest=0;
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const literal=s=>'"'+s.replace(/["\\]/g,'\\$&')+'"';
export default async function handler(req,res){
  if(req.method!=='GET')return res.status(405).end();
  const {kind,id,title,artist,offset='0'}=req.query;
  const url=new URL('https://musicbrainz.org/ws/2/release');url.searchParams.set('fmt','json');
  if(kind==='release'&&uuid.test(id)){url.pathname+='/'+id;url.searchParams.set('inc','recordings artist-credits isrcs release-groups genres tags');}
  else if(kind==='group-details'&&uuid.test(id)){
    url.pathname='/ws/2/release-group/'+id;url.searchParams.set('inc','genres tags');
  }else if(kind==='group'&&uuid.test(id)&&/^\d{1,5}$/.test(offset)){
    url.searchParams.set('release-group',id);url.searchParams.set('inc','artist-credits media release-groups');url.searchParams.set('offset',offset);url.searchParams.set('limit','100');
  }else if(kind==='search'&&[title,artist].every(v=>typeof v==='string'&&v.length>0&&v.length<=300)){
    url.searchParams.set('query','release:'+literal(title)+' AND artist:'+literal(artist));url.searchParams.set('limit','50');
  }else return res.status(400).end();
  if(Date.now()<nextRequest){res.setHeader('Retry-After','1');return res.status(429).end();}
  nextRequest=Date.now()+1100;
  try{
    const r=await fetch(url,{headers:{'User-Agent':'MoodGarden/0.1.16 (https://github.com/PaulNutball/Mood-Garden)',Accept:'application/json'},signal:AbortSignal.timeout(15000)});
    if(!r.ok){res.setHeader('Retry-After',r.headers.get('Retry-After')||'2');return res.status(r.status).end();}
    const data=await r.json();res.setHeader('Cache-Control','public, s-maxage=86400');return res.json(data);
  }catch{return res.status(503).end();}
}
