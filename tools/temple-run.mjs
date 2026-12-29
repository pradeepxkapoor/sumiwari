// Build the optional playable lesson with the game's normal renderer and assets.
// node tools/temple-run.mjs [temporary web build folder] [output HTML]
import {build} from 'vite';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';

const root=fileURLToPath(new URL('../',import.meta.url));
const site=resolve(process.argv[2]||join(root,'dist_lesson'));
const output=resolve(process.argv[3]||join(root,'A bridge of tiles.html'));
if(site===root||site===resolve(root,'dist_v2'))throw Error('Use a separate folder for the lesson.');
await build({
  root,
  configFile:join(root,'vite.config.js'),
  plugins:[{
    name:'lesson',
    transformIndexHtml:{
      order:'pre',handler(html){
        return html.replace('/src/main.js','/src/dev/temple-run.js')
          .replace('<title>Sumiwari</title>','<title>A bridge of tiles | Sumiwari</title>');
      }
    }
  }],
  build:{outDir:site,emptyOutDir:false}
});
execFileSync(process.execPath,[join(root,'portable.mjs'),site,output],{stdio:'inherit',windowsHide:true});
