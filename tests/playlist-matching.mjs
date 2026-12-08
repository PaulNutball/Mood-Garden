import assert from 'node:assert/strict';
import {shortlist,equivalent} from '../playlist.js';
const album={id:'local',title:'Garden',artist:'River',year:'2020'};
const release=(id,changes={})=>({id,title:'Garden','artist-credit':[{name:'River'}],
  status:'Official','release-group':{id:'one','primary-type':'Album'},media:[{format:'CD','track-count':2}],date:'2020',...changes});
const cd=release('cd'),digital=release('digital',{media:[{format:'Digital Media','track-count':2}]});
const deluxe=release('deluxe',{title:'Garden (Deluxe Edition)'});
for(const type of ['EP','Single']){
  const record=release(type,{'release-group':{id:'one','primary-type':type}});
  assert.equal(shortlist(album,[record]).length,0);
  assert.equal(shortlist({...album,releaseType:type},[record]).length,1);
}
assert.deepEqual(shortlist(album,[deluxe,cd,digital]).map(x=>x.r.id),['digital','cd']);
assert.equal(shortlist({...album,title:deluxe.title},[cd,deluxe])[0].r.id,'deluxe');
assert.equal(shortlist(album,[cd,release('other',{'release-group':{id:'different','primary-type':'Album'}})]).length,0);
assert.equal(shortlist(album,[release('boot',{status:'Bootleg'}),release('promo',{status:'Promotion'})]).length,0);
assert.equal(shortlist({...album,trackCount:11},[cd]).length,0);
const track={recording:'id',title:'Song',artist:'River',duration:241000};
assert(equivalent([track],[{...track,title:'Regional spelling'}]));
assert(!equivalent([track],[{...track,recording:'other'}]));
assert(equivalent([track],[{...track,recording:'',title:'SONG',duration:242000}]));
assert(!equivalent([track],[{...track,recording:'',duration:280000}]));
console.log('Release identity, format, edition, primary type, ambiguity and track equivalence passed.');
