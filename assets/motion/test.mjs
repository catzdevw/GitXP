import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {roster} from './build.mjs';
import {frame,classes,durations,tiers} from './motion.mjs';

const records=JSON.parse(readFileSync(new URL('../characters/manifest.json',import.meta.url))).characters;
assert.equal(records.length,28);
let clips=0;
for(const id of Object.keys(classes)){
  for(let i=0;i<tiers.length;i++){
    assert.ok(records.some(r=>r.id===id && r.tier===tiers[i]));
    for(const [action,duration] of Object.entries(durations)){
      const draw=time=>frame(roster,id,i,action,time,'test');
      if(action==='evolve' && i===3){
        assert.throws(()=>draw(1),RangeError);
        continue;
      }
      for(const t of [0,.25,.5,.75,1]){
        const svg=draw(t*duration);
        assert.doesNotMatch(svg,/NaN|undefined|Infinity|BLINK/);
        const ids=[...svg.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
        assert.equal(ids.length,new Set(ids).size);
        for(const [,ref] of svg.matchAll(/url\(#([^)]+)\)/g))assert.ok(ids.includes(ref),ref);
        assert.equal((svg.match(/<g /g)||[]).length,(svg.match(/<\/g>/g)||[]).length);
      }
      assert.notEqual(draw(0),draw(duration*.5));
      if(action==='evolve'){
        assert.ok(draw(duration).includes('test-'+id+'-'+tiers[i+1]+'-m'));
        assert.ok(!draw(duration).includes('test-'+id+'-'+tiers[i]+'-m'));
      }
      clips++;
    }
  }
}
assert.equal(clips,133);
console.log('Passed 28 forms, 112 actions and 21 transitions.');
