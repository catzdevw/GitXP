import {pathToFileURL} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {bind,tiers,classes} from './motion.mjs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8').replaceAll('\r\n','\n');
const rig=JSON.parse(read('rig.json'));
export const roster={};
for(const id of Object.keys(classes)){
  roster[id]=tiers.map(tier=>{
    const name=id+'/'+tier+'.svg', source=read('../characters/'+name);
    if(createHash('sha256').update(source).digest('hex')!==rig[name].sha256)
      throw Error('Artwork has changed: verify layer boundaries for '+name);
    return bind(source,rig[name]);
  });
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  if(!process.argv[2]) throw Error("Pass an output path for the standalone studio");
  const engine=read('motion.mjs').replaceAll('export ','');
  const player=read('studio.template.html').replace('/* LOGO */',()=>JSON.stringify(read('../brand/logos/horizontal-on-dark.svg').replace(/width="96" height="30"/,''))).replace('/* ENGINE */',()=>engine)
    .replace('/* ROSTER */',()=>JSON.stringify(roster).replaceAll('<','\\u003c'));
  writeFileSync(process.argv[2],player,{flag:"wx"});
}

