import {loadFile} from '../files.js';
// UV-mapped ornamental surfaces backed by inexpensive, separately destructible hulls.
// All cells share the same atlas and draw call as ordinary building members.
import { Vector3 } from 'three/webgpu';
import { gunzipSync } from 'three/addons/libs/fflate.module.js';
import { massProps } from './convex.js';

const parts={};
export async function loadCarvings(){await Promise.all([loadFittings(),loadFangs()])}
async function loadFangs(){
  const buffer=await (await loadFile('./models/fangs.bin')).arrayBuffer();
  const reader=new DataView(buffer);
  let i=0;
  parts.fang=[];
  while(i<reader.byteLength){
    const n=reader.getUint16(i,true);i+=2;
    const pos=new Float32Array(n*3),nrm=new Float32Array(n*3),cap=new Uint8Array(n);
    for(let j=0;j<n;j++,i+=10){
      for(let k=0;k<3;k++){pos[3*j+k]=reader.getInt16(i+k*2,true)/8192;nrm[3*j+k]=reader.getInt8(i+k+6)/127}
      cap[j]=reader.getUint8(i+9);
    }
    parts.fang.push({pos,nrm,cap,name:'fang'});
  }
}
async function loadFittings(){
  const bytes=gunzipSync(new Uint8Array(await (await loadFile('./models/fittings.bin')).arrayBuffer()));
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength), n=view.getUint32(0,true);
  const manifest=JSON.parse(new TextDecoder().decode(bytes.subarray(4,n+4)));
  let o=n+4;
  for(const [name,id,count] of manifest){
    const pos=new Float32Array(count*3),nrm=new Float32Array(count*3),uv=new Float32Array(count*2);
    for(let i=0;i<count;i++,o+=14){
      for(let j=0;j<3;j++){pos[i*3+j]=view.getInt16(o+2*j,true)/8192;nrm[i*3+j]=view.getInt8(o+6+j)/127;}
      uv[2*i]=view.getUint16(o+10,true)/65535;uv[2*i+1]=view.getUint16(o+12,true)/65535;
    }
    (parts[name]||=[])[id]={name,pos,nrm,uv,cap:new Uint8Array(count)};
  }
  if(o!==bytes.length)throw new Error('Invalid shrine asset');
}

export function carve(name,scale=1,id=0,turn=false,offset=[0,0,0]){
  const data=parts[name][id];
  if(scale===1&&!turn&&!offset.some(x=>x))return data;
  const dim=typeof scale==='number'?[scale,scale,scale]:scale;
  const pos=new Float32Array(data.pos.length),nrm=new Float32Array(data.nrm.length);
  const [sx,sy,sz]=dim;
  for(let i=0;i<pos.length;i+=3){
    const xi=turn?i+2:i,zi=turn?i:i+2;
    pos[i]=data.pos[xi]*sx+offset[0];pos[i+1]=data.pos[i+1]*sy+offset[1];pos[i+2]=data.pos[zi]*sz*(turn?-1:1)+offset[2];
    let x=data.nrm[xi]/sx,y=data.nrm[i+1]/sy,z=data.nrm[zi]/sz*(turn?-1:1);
    const len=Math.sqrt(x*x+y*y+z*z)||1;
    nrm[i]=x/len;nrm[i+1]=y/len;nrm[i+2]=z/len;
  }
  return {...data,pos,nrm};
}

// Split a window at its actual jambs. The aperture has no collider.
// All four pieces retain the original painted texture at their boundaries.
const cutouts=new Map();
export function panel(name,scale,corner){
  const key=name+':'+scale.join()+':'+corner;
  if(cutouts.has(key))return cutouts.get(key);
  const o=carve(name,scale),[width,height]=scale;
  const dx=width*.348,dy=height*.279;
  const d=corner%2?1:-1,side=corner<2;
  let p={pos:o.pos,nrm:o.nrm,uv:o.uv};
  const planes=side?[v=>v[0]*d-dx]:[v=>dx-v[0],v=>dx+v[0],v=>d*v[1]-dy];
  for(const plane of planes){
    const out={pos:[],nrm:[],uv:[],cap:[]};
    const get=i=>[p.pos[3*i],p.pos[3*i+1],p.pos[3*i+2],p.nrm[3*i],p.nrm[3*i+1],p.nrm[3*i+2],p.uv[2*i],p.uv[2*i+1]];
    for(let i=0;i<p.pos.length/3;i+=3){
      const tri=[get(i),get(i+1),get(i+2)];
      clip(out,tri,tri.map(plane),1,0);
    }
    p=out;
  }
  const x=side?d*(width*.5+dx)*.5:0,y=side?0:d*(height*.5+dy)*.5;
  for(let i=0;i<p.pos.length;i+=3){p.pos[i]-=x;p.pos[i+1]-=y;}
  const item={vis:{name,pos:new Float32Array(p.pos),nrm:new Float32Array(p.nrm),uv:new Float32Array(p.uv),cap:new Uint8Array(p.cap)},x,y,w:side?width*.5-dx:dx*2,h:side?height:height*.5-dy};
  cutouts.set(key,item);return item;
}

function append(out,a,b,c,cap=0) {
  for(const v of [a,b,c]) {
    out.pos.push(v[0],v[1],v[2]);out.nrm.push(v[3],v[4],v[5]);
    out.uv.push(v[6],v[7]);out.cap.push(cap);
  }
}
function clip(out,tri,s,sign,cap){
  const result=[];let a=tri[2],d=s[2]*sign;
  for(let i=0;i<3;i++){
    const b=tri[i],e=s[i]*sign;
    if((d>=0)!==(e>=0)){
      const f=d/(d-e),p=[];
      for(let j=0;j<8;j++)p.push(a[j]+(b[j]-a[j])*f);
      result.push(p);
    }
    if(e>=0)result.push(b);
    a=b;d=e;
  }
  for(let i=2;i<result.length;i++)append(out,result[0],result[i-1],result[i],cap);
}

// Cuts preserve painted grain and ornament on both sides. Closed inner faces
// come from the hull, so the bright cut can cool without the piece going hollow.
export function cutCarving(p,groups,sever){
  const src=p.vis;if(!src?.uv||!groups.length)return null;
  const children=groups.map(g=>({pos:[],nrm:[],uv:[],cap:[],centre:massProps(g).c,name:src.name}));
  const [ox,oy,oz]=src.c,read=i=>[src.pos[3*i]-ox,src.pos[3*i+1]-oy,src.pos[3*i+2]-oz,src.nrm[3*i],src.nrm[3*i+1],src.nrm[3*i+2],src.uv[i*2],src.uv[i*2+1]];
  for(let i=0;i<src.cap.length;i+=3){
    const a=read(i),b=read(i+1),c=read(i+2);
    if(sever){
      const tri=[a,b,c],s=tri.map(sever);
      for(const o of children)clip(o,tri,s,sever(o.centre)>0?1:-1,src.cap[i]);
    }else{
      const x=(a[0]+b[0]+c[0])/3,y=(a[1]+b[1]+c[1])/3,z=(a[2]+b[2]+c[2])/3;
      let best=-1,min=Infinity;
      for(let j=0;j<children.length;j++){
        const v=children[j].centre,d=(v[0]-x)**2+(v[1]-y)**2+(v[2]-z)**2;
        if(d<min){min=d;best=j;}
      }
      append(children[best],a,b,c,src.cap[i]);
    }
  }
  return children.map((o,i)=>{
    if(!o.cap.length)return null;
    for(const shell of groups[i])for(const f of shell.f)if(f.c){
      const read=k=>[f.p[k],f.p[k+1],f.p[k+2],...f.n,0,0];
      for(let k=6;k<f.p.length;k+=3)append(o,read(0),read(k-3),read(k),1);
    }
    return {pos:new Float32Array(o.pos),nrm:new Float32Array(o.nrm),uv:new Float32Array(o.uv),cap:new Uint8Array(o.cap),name:o.name};
  });
}

