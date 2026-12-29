// npm run build, then npm run portable. Requires only Node's built-in modules.
// This packages the hosted version. It never needs a browser extension or server.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.dirname(fileURLToPath(import.meta.url));
const source=path.resolve(process.argv[2]||path.join(root,'dist_v2'));
const output=path.resolve(process.argv[3]||path.join(root,'Play Sumiwari.html'));
const bytes=file=>fs.readFileSync(path.join(source,file));
const html=bytes('index.html').toString();
const [,js]=html.match(/<script[^>]+src="(.+?\.js)"/);
const [,css]=html.match(/<link[^>]+href="(.+?\.css)"/);
const mime={'.webp':'image/webp','.glb':'model/gltf-binary','.json':'application/json','.ogg':'audio/ogg',
  '.ttf':'font/ttf','.woff2':'font/woff2','.bin':'application/octet-stream'};
function embed(file){
  const name=path.posix.normalize(file),type=mime[path.extname(name)];
  if(!type||name.startsWith('../'))throw Error('Bad asset '+name);
  return 'data:'+type+';base64,'+bytes(name).toString('base64');
}
const unique=new Set();
const styles=bytes(css).toString().replace(/url\(["']?([^'")]+)["']?\)/g,(_,url)=>{
  const name=path.posix.join(path.posix.dirname(css),url);
  unique.add(name);
  return 'url('+embed(name)+')';
});
const ignore=new Set(['models/warrior.glb','models/katana.glb','audio/m_trailer.ogg','tex/flames.webp','tex/puffs.webp','tex/inkA.webp','tex/sky-eyes.webp']);
const pack=[];
for(const folder of ['audio','models','motion','ui','tex']){
  for(const f of fs.readdirSync(path.join(source,folder)).sort()){
    const n=folder+'/'+f;
    if(ignore.has(n)||unique.has(n)||n.startsWith('ui/world-'))continue;
    const type=mime[path.extname(f)];
    if(!type)throw Error('Unknown file type for '+n);
    pack.push('mount('+JSON.stringify('./'+n)+',"'+type+'","'+bytes(n).toString('base64')+'");');
  }
}
const boot=['<script>','{',
  'const book=globalThis.SUMIWARI_FILES=new Map();',
  'function mount(name,type,base64){',
  'const bins=Uint8Array.fromBase64?Uint8Array.fromBase64(base64):Uint8Array.from(atob(base64),x=>x.charCodeAt(0));',
  'book.set(name,URL.createObjectURL(new Blob([bins],{type})));',
  '}',...pack,'}','document.currentScript.remove();','</script>'].join('\n');
const main=bytes(js).toString().replace(/<\/script/gi,'<\\/script');
const result=html
  .replace(/<script[^>]+src=".+?\.js"><\/script>/,'')
  .replace(/<link[^>]+href=".+?\.css"[^>]*>/,()=>'<style>'+styles+'</style>')
  .replace('href="./ui/hole.webp"',()=>'href="'+embed('ui/hole.webp')+'"')
  .replace('</body>',()=>boot+'\n<script type="module">'+main+'\n</script></body>');
fs.writeFileSync(output,result);
console.log(output,'with',pack.length,'mounted resources,',Buffer.byteLength(result),'bytes.');

