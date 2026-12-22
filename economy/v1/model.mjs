// Offline reference model. Input is one account's reconciled evidence, never raw webhooks.
export function economy(rules) {
  const {daily,curve,appearance,badges,classes}=rules;
  const skills=Object.keys(classes);
  const empty=()=>Object.fromEntries(skills.map(s=>[s,0]));
  const ignore=new RegExp(rules.exclude,'i');
  const patterns=rules.paths.map(([skill,pattern])=>[skill,new RegExp(pattern,'i')]);

  function classify(path) {
    if(ignore.test(path)) return null;
    return patterns.find(([,re])=>re.test(path))?.[0] ?? 'general';
  }
  function threshold(level) {
    const n=level-1;
    return curve.firstStep*n+curve.stepGrowth*n*(n-1)/2;
  }
  function progress(xp) {
    if(!Number.isSafeInteger(xp)||xp<0) throw RangeError('Invalid XP');
    let lo=1,hi=2;
    while(threshold(hi)<=xp){lo=hi;hi*=2}
    while(hi-lo>1){
      const mid=Math.floor((lo+hi)/2);
      if(threshold(mid)<=xp) lo=mid;
      else hi=mid;
    }
    const within=xp-threshold(lo),cost=threshold(hi)-threshold(lo);
    return {level:lo,within,cost,remaining:cost-within,percent:Math.floor(100*within/cost)};
  }
  const appearances=xp=>Object.keys(appearance).filter(t=>xp>=threshold(appearance[t]));
  const ordinal=day=>Date.parse(day+'T00:00:00Z')/86400000;

  function replay(records,{zone='UTC',asOf}={}) {
    if(!/^\d{4}-\d{2}-\d{2}$/.test(asOf)||!Number.isInteger(ordinal(asOf))) throw Error('Supply an asOf day');
    const clock=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
    const local=at=>{
      if(typeof at!=='string'||!/(Z|[+-]\d\d:\d\d)$/.test(at)) throw Error('Expected a timestamp with offset');
      const {year,month,day,hour}=Object.fromEntries(clock.formatToParts(new Date(at)).map(p=>[p.type,p.value]));
      return {date:[year,month,day].join('-'),hour:Number(hour)};
    };
    const days=new Map(),seen=new Map(),excluded=[];
    for(const event of records) {
      const {key,kind,at,paths=[]}=event;
      if(!key||!['ship','review','report'].includes(kind)) throw Error('Invalid evidence');
      const signature=JSON.stringify(event,Object.keys(event).sort());
      if(seen.has(key)){
        if(seen.get(key)!==signature) throw Error('Reconcile conflicting evidence for '+key);
        continue;
      }
      seen.set(key,signature);
      const skip=reason=>excluded.push({key,reason});
      if(event.verified!==true||event.bot||event.repeated||event.held||event.withdrawn){
        skip('unverified, excluded or held');continue;
      }
      if(kind!=='ship'&&event.independent!==true){skip('no independent participant');continue}
      const labels=new Set(paths.map(classify).filter(Boolean));
      if(kind!=='report'&&!labels.size){skip('no eligible file');continue}
      const {date}=local(at);
      if(date>asOf){skip('future day');continue}
      if(!days.has(date)) days.set(date,[]);
      days.get(date).push({...event,labels});
    }
    const unlocked=new Set(),ledger=[],totals=empty(),cursors=new Map();
    const recent=[];
    let xp=0,general=0,run=0,best=0,last=null,shipDays=0,testDays=0;
    for(const date of [...days.keys()].sort()){
      const events=days.get(date);
      const shipped=events.filter(e=>e.kind==='ship');
      const lanes={ship:shipped,collaboration:shipped.filter(e=>e.independent===true),
        review:events.filter(e=>e.kind==='review'),report:events.filter(e=>e.kind==='report')};
      const rows=[];
      for(const [lane,batch] of Object.entries(lanes)){
        if(!batch.length)continue;
        const targets=lane==='report'?[]:skills.filter(s=>batch.some(e=>e.labels.has(s)));
        const amount=daily[lane],allocation={};
        if(!targets.length){general+=amount;allocation.general=amount}
        else {
          // Continue the integer split where this exact set last stopped.
          const set=targets.join(','),k=targets.length,start=cursors.get(set)??0;
          targets.forEach((s,i)=>{
            const share=Math.floor(amount/k)+Number((i-start+k)%k<amount%k);
            totals[s]+=share;
            allocation[s]=share;
          });
          cursors.set(set,(start+amount)%k);
        }
        xp+=amount;
        rows.push({lane,amount,allocation,sources:batch.map(e=>e.key).sort()});
      }
      run=last!==null&&ordinal(date)-ordinal(last)===1?run+1:1;
      best=Math.max(run,best);last=date;
      const newly=[];
      function award(id){
        if(!unlocked.has(id)){unlocked.add(id);newly.push(id)}
      }
      if(shipped.length){
        award('first-blood');
        shipDays++;
        if(shipDays>=badges.warriorShipDays)award('code-warrior');
        if(shipped.some(e=>e.labels.has('testing')))testDays++;
        if(testDays>=badges.guardianTestDays)award('quality-guardian');
        if(shipped.some(e=>e.bugFix===true))award('bug-slayer');
        if(shipped.some(e=>e.externalOpenSource===true&&e.independent===true))award('open-source-hero');
      }
      if(events.some(e=>{
        if(!e.actorAt)return false;
        const {hour}=local(e.actorAt);
        return hour>=badges.nightStart||hour<badges.nightEnd;
      }))award('night-owl');
      recent.push(ordinal(date));
      while(recent[0]<=ordinal(date)-badges.windowDays)recent.shift();
      if(recent.length>=badges.activeDays)award('consistency-master');
      for(const s of skills){
        if(totals[s]>=threshold(badges.crestLevel))award(classes[s]);
        if(totals[s]>=threshold(badges.architectLevel))award('architect');
      }
      ledger.push({date,rows,newly});
    }
    return {version:rules.version,xp,player:progress(xp),skills:totals,general,
      characters:Object.fromEntries(skills.map(s=>[classes[s],{...progress(totals[s]),appearances:appearances(totals[s])}])),
      badges:[...unlocked],streak:last&&ordinal(asOf)-ordinal(last)<=1?run:0,best,
      shipDays,testDays,ledger,excluded};
  }
  return {classify,threshold,progress,appearances,replay};
}
