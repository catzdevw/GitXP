// Pure SVG renderer. Time is in seconds, all positions are in the original character space.
export const durations = {idle: 4, magic: 2, xp: 2, level: 2.5, evolve: 3};
export const tiers = ['initiate','adept','ascendant','mythic'];
export const classes = {
  'frontend-mage': ['#BC89FF', 'Astral weave'],
  'backend-knight': ['#5FD8FF', 'Arc blade'],
  'database-golem': ['#BDFF73', 'Jade uprising'],
  'devops-ranger': ['#FF9743', 'Wind volley'],
  'testing-alchemist': ['#58FFD0', 'Catalyst bloom'],
  'security-sentinel': ['#FF637F', 'Crimson ward'],
  'documentation-bard': ['#4BF3D8', 'Verse of light']
};
const tau = Math.PI*2, gold = '#FFCC46', orange = '#FF701F', white = '#FFFCE9';
const {sin,cos,pow} = Math;
const clamp = x => Math.max(0,Math.min(1,x));
const step = (u,a,b) => clamp((u-a)/(b-a));
const ease = x => x*x*(3-2*x);
const pulse = (u,a,b) => sin(Math.PI*step(u,a,b));
const r = n => Math.round(n*100)/100;
const move = (x,y) => 'translate('+r(x)+' '+r(y)+')';
const rot = (a,x=0,y=0) => 'rotate('+r(a)+' '+x+' '+y+')';
const size = s => 'scale('+r(s)+')';
const group = (tf,s,alpha=1) => alpha<.004?'':'<g transform="'+tf+'" opacity="'+r(clamp(alpha))+'">'+s+'</g>';
const path = (d,fill,stroke='none',width=1) => '<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
const oval = (x,y,rx,ry,c,w=0,alpha=1) => '<ellipse cx="'+r(x)+'" cy="'+r(y)+'" rx="'+r(rx)+'" ry="'+r(ry)+'" opacity="'+r(alpha)+'" '+(w?'fill="none" stroke="'+c+'" stroke-width="'+w+'"':'fill="'+c+'"')+'/>';
const star = (x,y,s,c=white) => group(move(x,y)+size(s),path('M0 -12Q1 -1 10 0Q1 1 0 12Q-1 1 -10 0Q-1 -1 0 -12Z',c));
const pixel = (x,y,s,c,a) => group(move(x,y)+size(s),path('M-2 -2H2V2H-2Z',c),a);
function shard(x,y,s,a){
  return group(move(x,y)+rot(a)+size(s),
    path('M0 -14L11 0L0 14L-11 0Z',orange,'#61233B',1.5)+
    path('M0 -13V0H-10Z',white)+path('M0 -13L10 0H0Z',gold)+
    path('M0 0L10 0L0 13Z','#D13D0B')+star(0,0,.45));
}

// Bands can repeat: upgraded ornaments sit above earlier equipment in the drawing.
export function bind(source,rig) {
  const lines=source.slice(source.indexOf('<defs>'),source.lastIndexOf('</svg>')).trim().split('\n');
  let start=0;
  const layers=rig.layers.map(([part,n])=>{
    const body=lines.slice(start,start+n).join('\n');
    start+=n;
    return [part,body.replace(/<path d="M94 95[^\n]+\n(?:<ellipse [^\n]+\n){4}<path d="M91 89[^\n]+/g,
      eyes=>'<g transform="translate(0 99) scale(1 BLINK) translate(0 -99)">'+eyes+'</g>')];
  });
  if(start!==lines.length) throw Error('Rebind changed artwork');
  return layers;
}

function pose(layers,id,t,u,action) {
  const phase=t*tau/4, heavy=id==='database-golem', helm=id==='backend-knight';
  const breathe=sin(phase*2), sway=sin(phase);
  const cast=action==='magic'?pulse(u,.04,.92):0;
  const cheer=action==='level'?pulse(u,.15,.68):0;
  const gather=action==='xp'?pulse(u,.25,.78):0;
  const charge=action==='evolve'?pulse(u,.08,.78):0;
  const lift=cast+cheer+charge*.6;
  const y=(heavy?1.5:2.6)*breathe-2*lift;
  const tilt=(heavy||helm ? .7 : 1.7)*sway+3*gather-4*lift;
  // Anticipation, follow-through and recovery around the casting hand.
  const sweep=helm && action==='magic' ?
    -19*pulse(u,.04,.4)+22*pulse(u,.34,.87) : 0;
  const draw=id==='devops-ranger' ? -12*cast : 0;
  const blink=1-.96*pow(pulse((t+.2)%4,.94,1.15)+pulse((t+.2)%4,3.51,3.68),2);
  const tf={
    aura:move(0,2*sway)+rot(1.5*breathe,128,128),
    scarf:rot(5*sin(phase*4)+9*lift,84,120),
    cape:move(2*sway,0)+rot(2*sin(phase*2-.6)+4*lift,117,132),
    boots:'', torso:move(sway,y*.58),
    head:move(1.6*sway,y)+rot(tilt,124,122),
    fists:move(0,y*1.6-10*cast-8*cheer)+rot(1.6*sway,124,151),
    left:move(sway+draw,y*.65-4*gather)+rot(3*sin(phase*2+.7)+16*lift,79,143),
    right:move(sway,y*.7-3*lift)+rot(-2.5*sin(phase*2-.6)-10*lift-4*gather+sweep,171,148)
  };
  const tip={
    'frontend-mage':[217,76],'backend-knight':[216,80],'database-golem':[124,64],
    'devops-ranger':[215,90],'testing-alchemist':[215,92],
    'security-sentinel':[212,85],'documentation-bard':[216,83]
  }[id];
  const glint=group(tf[heavy?'head':'right'],star(...tip,.64+.54*cos(phase*3),classes[id][0]));
  return layers.map(([part,body])=>{
    if(part==='shadow')return '';
    if(part==='defs')return body;
    if(part==='head')body=body.replaceAll('BLINK',Math.max(.05,blink).toFixed(3));
    return group(tf[part],body);
  }).join('')+glint;
}

function spell(id,u,tier,c){
  const a=pulse(u,0,1), v=ease(step(u,.11,.84)), n=5+tier*2;
  let fore='',back='';
  for(let j=0;j<n;j++){
    const phase=tau*(j/n+v*.55),d=100+24*a;
    back+=star(128+cos(phase)*d,114+sin(phase)*d,.5+u*.6,c);
  }
  if(id==='frontend-mage'){
    for(let j=0;j<3;j++){
      const q=tau*(j/3+u);
      const s=group(move(124,115)+rot(j*58+45*u),oval(0,0,133,41,c,2,.8)+
        star(133*cos(q),41*sin(q),1.6));
      if(j===0)fore+=s;else back+=s;
    }
    fore+=star(38,118,2*a,c);
  }else if(id==='backend-knight'){
    const q=step(u,.18,.76);
    fore+=group(move(128,120)+rot(208*q-120),
      path('M-124 42Q-100 -161 114 -68Q-48 -117 -124 42Z',c)+
      path('M-122 33Q-91 -136 100 -73Q-65 -115 -122 33Z',white)+star(108,-70,2),pulse(q,0,1));
    back+=oval(128,116,94+30*a,94+30*a,c,4);
  }else if(id==='database-golem'){
    for(let j=0;j<8;j++){
      const h=(68+(j%4)*38)*pulse(u,.025*(j%4),1);
      const x=j<4?4+21*j:252-21*(j-4);
      back+=group(move(x,226)+rot((x-128)*.08),
        path('M-14 0V-'+r(h*.7)+'L0 -'+r(h)+'L15 -'+r(h*.75)+'V0Z','#318760',c,3)+
        path('M-13 0L0 -'+r(h)+'V0Z',c));
    }
    fore+=oval(128,222,134*a,21*a,c,4);
  }else if(id==='devops-ranger'){
    for(let j=0;j<3;j++){
      const q=step(u,.09*j,.76+.09*j);
      const arrow=group(move(26+220*q,127+41*j-111*q)+rot(-27),
        path('M-74 0H9','none',c,4)+path('M-17 -12L18 0L-17 12L-9 0Z',white,c,2),pulse(q,0,1));
      if(j===0)back+=arrow;else fore+=arrow;
    }
  }else if(id==='testing-alchemist'){
    for(let j=0;j<n+5;j++){
      const q=(u*1.4+j*.372)%1,x=(j%2?204:48)+21*sin(tau*q+j),y=170-184*q,s=5+12*pulse(q,0,1);
      fore+=group(move(x,y),oval(0,0,s,s,c,0,.28)+oval(0,0,s,s,c,2)+oval(-s*.32,-s*.45,3,3,white),pulse(q,0,1));
    }
  }else if(id==='security-sentinel'){
    for(let j=0;j<3;j++){
      const s=.55+.65*((u+j/3)%1);
      const shield=path('M0 -119L99 -77L91 19Q84 80 0 119Q-84 80 -91 19L-99 -77Z','none',c,4);
      const layer=group(move(128,113)+size(s),shield,pulse((u+j/3)%1,0,1));
      if(j===0)fore+=layer;else back+=layer;
    }
    fore+=star(51,145,a*2);
  }else{
    for(let j=0;j<n;j++){
      const q=(u+j/n)%1;
      const note=group(move(31+198*q,142-119*sin(q*Math.PI)+18*cos(j*2))+rot(14+sin(q*8)*20),
        path('M0 0V-22L14 -16L0 -12Z',gold,c,3)+oval(-6,0,8,6,gold),pulse(q,0,1));
      if(j%2)back+=note;else fore+=note;
    }
    fore+=group(move(49,125)+rot(16),path('M-30 0Q0 -20 47 -16T118 -30','none',c,2),a);
  }
  return [group('',back,a),group('',fore,a)];
}

// Render one sample. Time is clamped so one-shot effects can hold their last pose.
export function frame(roster,id,tier,action,seconds,prefix='player') {
  if(!Object.hasOwn(classes,id)||!Number.isInteger(tier)||tier<0||tier>3||
     !Object.hasOwn(durations,action)||!Number.isFinite(seconds)||!/^[\w-]+$/.test(prefix))
    throw RangeError('Invalid character frame parameters');
  const evolve=action==='evolve', level=action==='level';
  if(evolve && tier===3) throw RangeError('Mythic is the final illustrated form');
  const c=classes[id][0], t=Math.max(0,Math.min(seconds,durations[action]));
  const u=t/durations[action], phase=tau*t/4;
  const gain=action==='xp'?pulse(u,.51,.94):0;
  const energy=evolve?pulse(u,.05,.92):level?pulse(u,.09,.91):0;
  const wave=evolve?step(u,.37,.63):0;
  const jump=level?step(u,.17,.62):0;
  const height=level?4*jump*(1-jump)*42:evolve?34*ease(step(u,.1,.42))*(1-ease(step(u,.64,.84))):gain*8;
  const squash=level ? .09*(pulse(u,.03,.17)+pulse(u,.62,.74)):evolve ? .06*pulse(u,.83,.94):0;
  const change=wave>0&&wave<1;
  const poseAt=index=>pose(roster[id][index],id,t,u,action);
  const key=id.replaceAll('-',' ');
  let body=poseAt(tier+(wave===1?1:0));
  if(change){
    const y=r(258-272*ease(wave));
    body='<defs><clipPath id="above"><rect x="-40" y="-60" width="340" height="'+(y+60)+'"/></clipPath>'+
        '<clipPath id="below"><rect x="-40" y="'+y+'" width="340" height="'+(300-y)+'"/></clipPath></defs>'+
        '<g clip-path="url(#above)">'+body+'</g><g clip-path="url(#below)">'+poseAt(tier+1)+'</g>'+
        group(move(128,y),oval(0,0,133,10,c,0,.56)+oval(0,0,126,3,white)+star(-94,0,1.7)+star(86,0,1.3),pulse(wave,0,1));
  }
  const shadow=oval(126,232,91-height*.6,11,'#090A1B',0,.32-height/200);
  let back='',front='';
  // Tier-dependent orbit, using a whole number of revolutions per idle loop.
  for(let j=0;j<4+2*tier;j++){
    const q=(t/4+j/(4+2*tier))%1;
    back+=pixel(126+(j%2?1:-1)*(105+16*sin(tau*q+j)),226-241*q,1+.6*cos(phase+j),j%3?c:gold,pulse(q,0,1));
  }
  if(action==='magic'){
    const [bg,fg]=spell(id,u,tier,c);back+=bg;front+=fg;
  }
  if(action==='xp'){
    for(let j=0;j<5;j++){
      const q=step(u,.012+j*.075,.56+j*.075),side=j%2?-1:1;
      if(q===0||q===1)continue;
      for(let k=4;k>=0;k--){
        const d=Math.max(0,q-.038*k),x=128+side*(128-123*d*d),y=184-34*d-(82+9*j)*sin(Math.PI*d);
        front+=k?pixel(x,y,1.85-.29*k,k%2?orange:gold,pulse(q,0,1)):shard(x,y,pow(pulse(q,0,1),.42)*1.1,side*60*(1-d));
      }
    }
    front+=star(126,153,2.6*gain)+oval(126,153,48*gain,48*gain,gold,2,gain);
  }
  if(level||evolve){
    const main=evolve?c:gold;
    const blast=step(u,evolve ? .48 : .18,evolve ? .93 : .88);
    const shine=pulse(blast,0,1);
    back+=oval(128,109,136,136,main,0,energy*.18);
    for(let j=0;j<20;j++){
      back+=group(move(128,109)+rot(18*j+40*u)+size(.65+.37*energy),
        path('M-8 -84L0 -150L8 -84Z',j%2?main:white),energy*.68);
      const q=(blast*1.2+j*.059)%1,x=128+(j%2?-1:1)*(76+60*Math.abs(sin(j*4)));
      front+=group(move(x,224-267*q)+rot(j*17+u*290),path('M-3 -5H3V5H-3Z',[main,gold,white,orange][j%4]),shine);
    }
    back+=oval(128,233,145*energy,25*energy,main,4,energy);
    if(evolve){
      for(let j=0;j<3;j++){
        const angle=tau*(1.75*u+j/3),x=128+136*cos(angle),y=211-225*u+28*sin(angle);
        const spark=group(move(x,y),star(0,0,2,main)+star(0,0,1),energy);
        if(sin(angle)>0)front+=spark;else back+=spark;
      }
      front+=oval(128,101,154*blast,154*blast,white,3,shine);
    }else{
      const crown=path('M-43 10L-51 -17L-20 -4L0 -28L20 -4L51 -17L43 10Z',gold,'#632914',3)+path('M-40 17H40','none',orange,6)+shard(0,-4,.85,0);
      front+=group(move(128,-15-16*shine)+size(shine),crown,shine);
    }
  }
  const stage=group(move(128,232-height)+'scale('+r(1+squash*.55)+' '+r(1-squash)+') translate(-128 -232)',body);
  const drawing=(shadow+back+stage+front).replaceAll('id="','id="'+prefix+'-').replaceAll('url(#','url(#'+prefix+'-');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-48 -72 352 352" width="352" height="352" role="img" aria-label="'+key+' '+tiers[tier+(wave>=.5?1:0)]+' '+action+'" stroke-linejoin="round" stroke-linecap="round">'+drawing+'</svg>';
}

