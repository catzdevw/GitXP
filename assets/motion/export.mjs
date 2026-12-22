// Optional offline exporter. The studio and renderer do not require sharp.
import {createRequire} from 'node:module';
const sharp=createRequire(import.meta.url)('sharp');
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {frame,classes,tiers,durations} from './motion.mjs';
import {roster} from './build.mjs';

const dest=process.argv[2];
if(!dest)throw Error('Specify a new output directory.');
mkdirSync(dest);
const index=[];
for(const id of Object.keys(classes)){
  for(const [i,tier] of tiers.entries()){
    const folder='clips/'+id+'/'+tier;
    mkdirSync(join(dest,folder),{recursive:true});
    for(const [action,seconds] of Object.entries(durations)){
      if(i===3 && action==='evolve') continue;
      const loop=action==='idle',frames=seconds*20+(loop?0:1);
      const path=folder+'/'+action+'.webp';
      const pages=[];
      for(let j=0;j<frames;j++){
        const svg=frame(roster,id,i,action,j/20);
        pages.push(await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer());
      }
      const raw={width:352,height:352*frames,pageHeight:352,channels:4};
      const delay=pages.map((_,j)=>!loop && j===frames-1 ? 550 : 50);
      await sharp(Buffer.concat(pages),{raw})
        .webp({quality:91,alphaQuality:100,effort:2,loop:loop?0:1,delay})
        .toFile(join(dest,path));
      index.push({id,tier,action,path,frames,seconds});
    }
  }
}
writeFileSync(join(dest,'clip-index.json'),JSON.stringify(index,null,2));
