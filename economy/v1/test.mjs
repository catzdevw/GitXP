import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {economy} from './model.mjs';
const read=f=>JSON.parse(readFileSync(new URL(f,import.meta.url)));
const rules=read('rules.json');
const {classify,threshold,progress,replay,appearances}=economy(rules);
const ids=read('../../assets/badges/manifest.json').badges.map(b=>b.id).sort();
const today={zone:'Asia/Manila',asOf:'2026-12-22'};
const sample=read('sample.json');
const run=(a,opt=today)=>replay(a,opt);
function conserved(result){
  assert.equal(result.xp,result.general+Object.values(result.skills).reduce((x,y)=>x+y,0));
  for(const d of result.ledger){
    assert.ok(d.rows.reduce((s,r)=>s+r.amount,0)<=45);
    for(const row of d.rows)assert.equal(Object.values(row.allocation).reduce((s,v)=>s+v,0),row.amount);
  }
}
const a=run(sample);
assert.equal(sample.reduce((s,e)=>s+e.sourceFiles,0),84);
assert.deepEqual([a.xp,a.skills.frontend,a.skills.documentation,a.streak],[20,10,10,1]);
assert.deepEqual(run([...sample,...sample].reverse()),a);
assert.throws(()=>run([sample[0],{...sample[0],verified:false}]),/conflicting/);
assert.equal(run(Array.from({length:500},(_,i)=>({...sample[0],key:'repo'+i}))).xp,20);
for(const bad of [{verified:false},{bot:true},{held:true},{withdrawn:true},{repeated:true},{paths:['dist/bundle.js','package-lock.json']}]){
  assert.equal(run([{...sample[0],...bad}]).xp,0);
}
for(let n=1;n<1001;n++){
  const t=threshold(n);
  assert.equal(progress(t).level,n);
  if(n>1)assert.equal(progress(t-1).level,n-1);
}
assert.deepEqual([1,10,25,50].map(threshold),[0,324,1584,5684]);
assert.deepEqual(appearances(5684),['initiate','adept','ascendant','mythic']);
const paths=['web/Home.tsx','api/handler.ts','db/catalog.sql','.github/workflows/check.yml',
  'auth/login.test.ts','security/access.go','docs/API.md'];
assert.deepEqual(paths.map(classify),Object.keys(rules.classes));
assert.equal(classify('src/util.ts'),'general');
const ship={...sample[0],paths,independent:true};
const review={...ship,key:'r1',kind:'review',paths:['tests/auth.ts']};
const report={...review,key:'b1',kind:'report',paths:[]};
const full=run([ship,review,report]);
conserved(full);
assert.deepEqual([full.xp,full.general,full.skills.testing],[45,5,14]);
assert.deepEqual(full.ledger[0].rows[0].allocation,{frontend:3,backend:3,database:3,devops:3,testing:3,security:3,documentation:2});
assert.equal(run([{...review,independent:false},{...report,independent:false}]).xp,0);
assert.equal(run([{...ship,paths:['lib/math.ts']}]).general,30);
assert.equal(run([review,report]).badges.length,0);
const edge=[{...review,at:'2026-12-21T15:59:00Z'},{...report,at:'2026-12-21T16:00:00Z'}];
assert.equal(run(edge).streak,2);
assert.equal(run(edge,{...today,zone:'UTC'}).best,1);
assert.equal(run(edge,{...today,asOf:'2026-12-24'}).streak,0);
assert.equal(run([{...ship,actorAt:'2026-12-22T14:00:00Z'}]).badges.includes('night-owl'),true);
assert.equal(run([{...ship,actorAt:'2026-12-21T21:00:00Z'}]).badges.includes('night-owl'),false);
const dated=i=>new Date(Date.UTC(2025,0,1+i,8)).toISOString();
function simulate(n,types,weekdays=false){
  const rows=[];
  for(let i=0;i<n;i++){
    const at=dated(i);
    if(weekdays&&[0,6].includes(new Date(at).getUTCDay()))continue;
    for(const v of types)rows.push({...v,key:v.kind+'-'+i,at});
  }
  const result=run(rows,{...today,asOf:dated(n-1).slice(0,10)});
  conserved(result);
  return result;
}
const solo={...ship,independent:false,paths:['ui/entry.tsx']};
const tests={...ship,paths:['tests/entry.ts'],actorAt:'2025-01-01T14:30:00Z',externalOpenSource:true,bugFix:true};
const all=simulate(200,[tests]);
assert.equal(all.badges.length,new Set(all.badges).size);
assert.equal(all.characters['testing-alchemist'].level,51);
assert.equal(all.ledger.flatMap(d=>d.newly).length,all.badges.length);
const mixed=simulate(100,[ship]);
const split=Object.values(mixed.skills);
assert(Math.max(...split)-Math.min(...split)<=1);
assert.deepEqual([...new Set([...mixed.badges,...all.badges])].sort(),ids);
for(const [d,name] of [[30,'consistency-master'],[50,'quality-guardian'],[100,'code-warrior'],[190,'architect'],[11,'testing-alchemist']]){
  assert(!simulate(d-1,[tests]).badges.includes(name));
  assert(simulate(d,[tests]).badges.includes(name));
}
assert(simulate(42,[solo],true).badges.includes('consistency-master'));
assert(!simulate(41,[solo],true).badges.includes('consistency-master'));
const sparse=Array.from({length:30},(_,i)=>({...solo,key:'s'+i,at:dated(i*2)}));
assert(!run(sparse).badges.includes('consistency-master'));
const combined=run([{...solo,paths:[...paths,...paths,...paths]}]);
const sliced=run(paths.map((path,i)=>({...solo,key:'file'+i,paths:[path]})));
assert.deepEqual(combined.skills,sliced.skills);
assert.equal(combined.xp,sliced.xp);
assert.equal(run([{...ship,independent:false}]).xp,20);
const example=run([{...ship,paths:['api/login.ts','db/up.sql','tests/login.ts']},{...review,paths:['ui/login.tsx']},report]);
assert.deepEqual([example.skills.backend,example.skills.database,example.skills.testing,example.skills.frontend,example.general],[10,10,10,10,5]);
const backfill=[...edge,{...ship,at:'2026-12-20T01:00:00Z'}];
assert.deepEqual(run(backfill),run([...backfill].reverse()));
assert.equal(run(backfill).streak,3);
assert.equal(run(backfill.map(e=>e.kind==='review'?{...e,withdrawn:true}:e)).streak,1);

for(const [label,types] of [['Solo',[solo]],['Two skills',[sample[0]]],['Reviewer',[review]],['All four',[ship,review,report]]]){
 const r=simulate(364,types,true);
 console.log(label,r.xp,'player',r.player.level,'skills',Object.values(r.characters).map(c=>c.level).join('/'),'longest run',r.best);
}
console.log('PASS: 15 badge IDs, 1,000 level boundaries, replay, exclusions, allocation, caps, calendar and milestone tests.');
