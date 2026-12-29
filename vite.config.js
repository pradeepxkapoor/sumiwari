import {defineConfig} from 'vite';
import {readFileSync,readdirSync,copyFileSync,cpSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const base=path.dirname(fileURLToPath(import.meta.url));
const notices=['CREDITS.md',...['licenses','public/fonts'].flatMap(dir=>
  readdirSync(path.join(base,dir)).sort().filter(f=>f.endsWith('.txt')).map(f=>dir+'/'+f))];
const imprint=notices.map(f=>f+'\n\n'+readFileSync(path.join(base,f),'utf8').trim()).join('\n\n\n');
export default defineConfig({
  base:'./',
  plugins:[{
    name:'ship-attribution',
    writeBundle({dir}){
      if(!dir)return;
      copyFileSync(path.join(base,'CREDITS.md'),path.resolve(dir,'CREDITS.md'));
      cpSync(path.join(base,'licenses'),path.resolve(dir,'licenses'),{recursive:true});
    }
  }],
  server:{port:5199,host:'127.0.0.1'},
  define:{__SUMIWARI_NOTICES__:JSON.stringify(imprint.replaceAll('http://www.apache.org/', 'https://www.apache.org/').replaceAll('http://scripts.sil.org/', 'https://scripts.sil.org/'))},
  build:{outDir:'dist_v2',target:'esnext',assetsInlineLimit:0,chunkSizeWarningLimit:6000}
});

