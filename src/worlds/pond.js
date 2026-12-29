import {buoyancy} from './buoyancy.js';
import * as THREE from 'three/webgpu';
import {Fn,reflector,uv,vec2,vec3,vec4,float,mix,step,smoothstep,texture,sin,cos,abs,length,positionWorld,cameraPosition,uniform,uniformArray,normalize,dot,clamp,pow,max,exp,int,Loop} from 'three/tsl';

export const POND=[12.28,-8.19,12.01,9.79],surface=-.188;
export function inPond(x,z,s=1){
  return ((x-POND[0])/(POND[2]*s))**2+((z-POND[1])/(POND[3]*s))**2<1;
}

// One planar reflection of the real scene. Only the water uses this texture.
// The sheet hides itself for the mirrored view. Ripples stay in world space.
function clipMirror(mirror,pane,g){
  const view=uniform(new THREE.Matrix4()),lastP=new THREE.Vector3(),lastQ=new THREE.Quaternion();
  let last=-5,lastFov=-1,lastDraw=-5,prior=1;
  // The glass is a small disk on most approaches. Traverse the same scene but
  // shade only the rectangle the ripples can sample. Screen UV is flipped in X.
  const bounds=new THREE.Vector4(),size=new THREE.Vector2(),v=new THREE.Vector3();
  const rim=Array.from({length:48},(_,i)=>{
    const a=i*Math.PI/24;
    return new THREE.Vector3(POND[0]+POND[2]*Math.cos(a),surface,POND[1]+POND[3]*Math.sin(a));
  });
  const update=mirror.updateBefore;
  mirror.updateBefore=function(frame){
    const {camera,renderer}=frame;
    const rt=this.getRenderTarget(this.getVirtualCamera(camera));
    renderer.getDrawingBufferSize(size);
    const w=Math.round(size.x*this.resolutionScale),h=Math.round(size.y*this.resolutionScale);
    // When the near plane intersects the water some projected coordinates
    // change sign. Use the full view there, particularly for photo mode.
    let l=1,r=0,t=1,b=0;
    for(const p of rim){
      v.copy(p).applyMatrix4(camera.matrixWorldInverse);
      if(v.z> -camera.near){l=t=0;r=b=1;break}
      v.applyMatrix4(camera.projectionMatrix);
      const x=.5-.5*v.x,y=.5-.5*v.y;
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
    }
    const x=Math.floor(Math.max(0,l-.072)*w),y=Math.floor(Math.max(0,t-.072)*h);
    const width=Math.ceil(Math.min(1,r+.072)*w)-x,height=Math.ceil(Math.min(1,b+.072)*h)-y;
    if(width<=0||height<=0)return;
    const portion=width*height/(w*h);
    // Reproject the mirrored water plane as the viewer walks. A distant
    // reflection changes slowly, but waves, speculars and the bank still
    // move continuously. Refresh at once on a turn, a resize or a close view.
    const period=g.world.time-(g.stormLight?.time??-10)<.63||g.world.bodies.size>0?0:portion<.068?.047:0;
    const gap=g.real-lastDraw;lastDraw=g.real;
    if(period&&g.cam.mode==='play'&&this.hasOutput&&rt.width===w&&rt.height===h
      &&g.real-last<period&&gap<.102&&Math.abs(camera.fov-lastFov)<1.22
      &&Math.abs(prior-portion)<.038&&lastP.distanceToSquared(camera.position)<.229
      &&Math.abs(lastQ.dot(camera.quaternion))>.99932)return;
    view.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    last=g.real;lastFov=camera.fov;lastQ.copy(camera.quaternion);lastP.copy(camera.position);prior=portion;
    bounds.set(x,y,width,height);
    rt.setSize(w,h);rt.scissor.copy(bounds);rt.scissorTest=width<w||height<h;
    pane.userData.coverage=width*height/(w*h);
    return update.call(this,frame);
  };
  const clip=view.mul(vec4(positionWorld,1));
  return vec2(.5).sub(clip.xy.div(max(.001,clip.w)).mul(.5));
}

export function mirror(stage,g){
  const {ink}=stage,{tex,u}=ink;
  const geo=new THREE.CircleGeometry(1,96);
  const water=new THREE.MeshBasicNodeMaterial({side:THREE.FrontSide});
  const pane=new THREE.Mesh(geo,water);
  pane.scale.set(POND[2]*.979,POND[3]*.979,1);pane.rotation.x=-Math.PI*.5;
  pane.position.set(POND[0],surface,POND[1]);pane.name='Memory of the bridge';
  const reflection=reflector({resolutionScale:.419,bounces:false,samples:0});
  pane.add(reflection.target);
  const image=clipMirror(reflection.reflector,pane,g);
  const gestures=Array.from({length:9},()=>new THREE.Vector4(0,0,-30,0)),wake=uniformArray(gestures,'vec4');
  const base=uniform(new THREE.Color('#738477')),shade=uniform(new THREE.Color('#243239'));
  const flash=uniform(new THREE.Vector4(0,0,0,0));
  const P=positionWorld,V=normalize(cameraPosition.sub(P)),dist=length(cameraPosition.sub(P));
  const n=texture(tex.inkB,P.xz.mul(vec2(.053,.309)).add(vec2(u.time.mul(.021),0))).r;
  const c=texture(tex.inkB,P.zx.mul(vec2(.54,.124)).sub(u.time.mul(.014))).g;
  const swell=Fn(()=>{
    const slope=vec2(0).toVar(),spark=float(0).toVar();
    Loop(9,({i})=>{
      const w=wake.element(i),age=u.time.sub(w.z),d=P.xz.sub(w.xy),r=length(d);
      const x=r.sub(age.mul(3.425));
      const tail=smoothstep(-1.43,-.03,x),front=smoothstep(.185,.021,x);
      const power=front.mul(tail).mul(smoothstep(3.47,.03,age)).mul(w.w).mul(smoothstep(.01,.086,age));
      const wave=cos(x.mul(14.33).add(tail.mul(.571))).mul(power);
      slope.addAssign(d.mul(wave.div(max(r,.031))));
      spark.addAssign(smoothstep(.125,.872,wave).mul(smoothstep(.338,.85,tail).mul(.47).add(.41)));
    });
    return vec3(slope,spark);
  })().toVar();
  const draw=sin(P.x.mul(1.87).add(P.z.mul(.871)).add(u.time.mul(.81)));
  const ripples=sin(P.z.mul(17.9).add(n.mul(4.7)).add(u.time).add(draw.mul(1.31))).mul(.224).add(c).sub(.53);
  // Lock the reflection on the waterline. Short strokes pick it up
  // further out, with space for the waves from an impact.
  const clear=smoothstep(.972,.65,length(uv().sub(.5)).mul(2));
  const refract=vec2(n.sub(.5).mul(.0019),ripples.mul(.0035)).add(swell.xy.mul(.0185)).mul(clear);
  reflection.uvNode=image.add(refract.clamp(-.059,.059).mul(smoothstep(72,3,dist))).clamp(.003,.997);
  const intensity=clamp(V.y.mul(.93),0,1);
  const cast=reflection.rgb.mul(vec3(.84,.915,.91));
  const color=Fn(()=>{
    const edge=length(uv().sub(.5)).mul(2),N=normalize(vec3(n.sub(.5).mul(.35),1,ripples.mul(.31)));
    const under=mix(shade,base,smoothstep(.16,.61,n.add(c.mul(.214))));
    const result=mix(cast,under,mix(.094,.556,intensity)).toVar();
    const light=pow(max(dot(N,normalize(V.add(u.sun))),0),114).mul(smoothstep(.22,.69,c.add(draw.mul(.16)))).mul(.644);
    result.addAssign(vec3(1.56,1.234,.922).mul(light));
    const wash=smoothstep(.241,.73,c.add(n.mul(.271))).mul(.091);
    result.assign(mix(result,vec3(.231,.337,.322),wash));
    const streak=smoothstep(.911,.986,n.add(ripples.mul(.134)));
    const rel=P.xz.sub(flash.xy),ray=normalize(flash.xy.sub(cameraPosition.xz).add(vec2(.001,.002)));
    const along=dot(rel,ray),band=abs(dot(rel,vec2(ray.y,ray.x.negate())).add(ripples.mul(.741)));
    const stroke=smoothstep(1.54,.012,band).mul(smoothstep(2.63,-1,along)).mul(smoothstep(-19,-1,along));
    const shock=smoothstep(.11,.48,ripples.add(stroke.mul(.147))).mul(stroke);
    result.addAssign(vec3(1.442,1.36,2.41).mul(shock).mul(flash.z));
    result.assign(mix(result,ink.u.bone,clamp(streak.mul(.39).add(swell.z.mul(.727).mul(clear)),0,.89)));
    result.assign(mix(result,shade,smoothstep(.812,.993,edge.add(n.mul(.069))).mul(.486)));
    return mix(result,u.haze,smoothstep(28,76,dist).mul(.437));
  })();
  ink.finish(water,color,vec3(0,1,0),.26);
  stage.scene.add(pane);
  let nWake=0;
  const splash=(p,power=1)=>{
    if(!inPond(p.x,p.z,.961))return;
    g.traces?.splash(new THREE.Vector3(p.x,surface,p.z),power);
    gestures[nWake++%gestures.length].set(p.x,p.z,g.time,Math.min(2,power));
  };
  g.splash=splash;
  buoyancy(g,inPond,surface,splash);
  pane.userData.dispose=()=>{reflection.dispose();water.dispose();geo.dispose();if(g.splash===splash)g.splash=null};
  g.updaters.push(dt=>{
    const distance=stage.camera.position.distanceTo(pane.position);
    const r=reflection.reflector;
    if(g.cam.mode==='play'&&distance>(pane.userData.far?19:23))pane.userData.far=true;
    else pane.userData.far=false;
    r.resolutionScale=pane.userData.far?.314:g.opt.quality<.73?.263:g.opt.quality<.91?.412:.601;
    const cam=stage.camera;
    pane.visible=cam.position.y>surface+.003&&cam.position.distanceToSquared(pane.position)<6400;
    const s=g.stormLight,age=g.world.time-(s?.time??-1);
    if(s&&age<.57){
      const strength=(1-THREE.MathUtils.smoothstep(age,.029,.57))*s.k;
      flash.value.set(s.point.x,s.point.z,strength*(g.opt.reduce||!g.opt.flash?.233:1.35),0);
      if(!s.splashed&&age>=0&&s.point.y<surface+1.45){
        splash(s.point,1.61);s.splashed=true;
      }
    }else flash.value.z=0;
  });
  return pane;
}

