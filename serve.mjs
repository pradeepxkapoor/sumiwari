// Optional local server for the hosted build. The portable file works without it.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';

const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'dist_v2');
const types=new Map(Object.entries({
  '.md':'text/markdown; charset=utf-8', '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.wasm':'application/wasm', '.txt':'text/plain; charset=utf-8',
  '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg', '.ogg':'audio/ogg',
  '.glb':'model/gltf-binary', '.woff2':'font/woff2', '.ttf':'font/ttf', '.json':'application/json'
}));
if(!fs.existsSync(path.join(root,'index.html'))){
  console.error('Build the site with npm run build first.');
  process.exit(1);
}
let port=5200;
const s=http.createServer((q,r)=>{
  const finish=code=>{r.writeHead(code);r.end()};
  if(!['GET','HEAD'].includes(q.method))return finish(405);
  let pathname;
  try{pathname=decodeURIComponent(q.url.split('?')[0])}catch{return finish(400)}
  if(!pathname.startsWith('/')||/[\\:\x00-\x1f]/.test(pathname))return finish(400);
  if(pathname.endsWith('/'))pathname+='index.html';
  const file=path.resolve(root,'.'+pathname);
  if(!file.startsWith(root+path.sep))return finish(404);
  fs.stat(file,(err,st)=>{
    if(err||!st.isFile())return finish(404);
    r.writeHead(200,{
      'Content-Type':types.get(path.extname(file).toLowerCase())||'application/octet-stream',
      'Content-Length':st.size,
      'Cache-Control':'no-cache',
      'X-Content-Type-Options':'nosniff'
    });
    if(q.method==='HEAD')return r.end();
    const stream=fs.createReadStream(file);
    stream.on('error',()=>r.destroy());
    r.on('close',()=>stream.destroy());
    stream.pipe(r);
  });
});
s.on('error',e=>{
  if(e.code==='EADDRINUSE'&&port<5220)s.listen(++port,'127.0.0.1');
  else throw e;
});
s.on('listening',()=>{
  const url='http://127.0.0.1:'+port+'/';
  console.log('Sumiwari is running at '+url+'\nClose this window to stop it.');
  if(process.argv.includes('--quiet'))return;
  const app=process.platform==='win32'?'explorer.exe':process.platform==='darwin'?'open':'xdg-open';
  execFile(app,[url],{windowsHide:true},e=>{if(e&&process.platform!=='win32')console.log('Open '+url+' in Chrome or Edge.')});
});
s.listen(port,'127.0.0.1');

