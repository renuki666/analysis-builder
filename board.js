import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

/* ---------- Расстановка ----------
   Метры от центра поля 105 × 68. x: слева направо, z: вверх экрана минус. Красные атакуют вверх.
   to: где игрок окажется в конце эпизода */
const TEAM=[
 [1,'Mignolet',0,45],[2,'Seys',-24,26,-27,-10],[5,'Ordonez',-8,26,-7,18],[4,'Mechele',8,26,8,16],[3,'Cuyper',24,26,24,12],
 [6,'Onyedika',-13,1,-11,-6],[8,'Vanaken',0,1,1,-5],[10,'Jashari',25,8,22,-8],
 [7,'Tzolis',-17,-28,-10,-40],[9,'Jutgla',0,-28,-2,-37],[11,'Nilsson',17,-28,12,-43]];
const OPP=[[1,'',0,-48,3,-49],[2,'',-20,-33,-15,-38],[4,'',-6,-33,-6,-39],[5,'',7,-33,6,-38],[3,'',20,-34,18,-37],
 [7,'',-20,12,-18,-4],[6,'',-9,11,-6,2],[8,'',6,12,7,0],[11,'',17,14,17,0],[9,'',-12,19,-10,13],[10,'',5,19,4,10]];
const mk=t=>a=>({t,n:a[0],name:a[1],home:[a[2],a[3]],x:a[2],z:a[3],d:a.length>4?[a[4]-a[2],a[5]-a[3]]:[0,0],gk:a[0]===1});
const P=[...TEAM.map(mk(0)),...OPP.map(mk(1))];
const by=(n,t=0)=>P.find(p=>p.n===n&&p.t===t);
const passer=by(5),link=by(8),runner=by(11);

const FIG=2.1,GOAL=1.4,BG='#081022';

/* ---------- Сцена ---------- */
const $=i=>document.getElementById(i),stage=$('stage');
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
let R;try{R=new THREE.WebGLRenderer({antialias:true})}catch(e){$('msg').textContent='В этом браузере не работает 3D. Открой страницу в Chrome или Safari.';throw e}
R.setPixelRatio(Math.min(devicePixelRatio,2));R.toneMapping=THREE.ACESFilmicToneMapping;stage.append(R.domElement);
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(28,1,1,1200);scene.background=new THREE.Color(BG);
const basic=(color,o={})=>new THREE.MeshBasicMaterial({color,...o});
const add=(g,m,x,y,z,to=scene)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);to.add(o);return o};
const tex=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};

/* Разметка задана расстоянием до ближайшей линии: резкая на любом приближении и умеет светиться */
const LIB=`
varying vec3 vW;
vec3 S(vec3 c){return pow(c,vec3(2.2));}
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float bx(vec2 p,vec2 b){vec2 d=abs(p)-b;return abs(length(max(d,0.))+min(max(d.x,d.y),0.));}
float marks(vec2 p){vec2 q=abs(p);float d=bx(p,vec2(34.,52.5));
 d=min(d,length(vec2(max(q.x-34.,0.),q.y)));d=min(d,abs(length(p)-9.15));d=min(d,max(length(p)-.2,0.));
 d=min(d,bx(q-vec2(0.,44.25),vec2(20.16,8.25)));d=min(d,bx(q-vec2(0.,49.75),vec2(9.16,2.75)));
 vec2 s=q-vec2(0.,41.5);d=min(d,max(length(s)-.2,0.));if(q.y<36.)d=min(d,abs(length(s)-9.15));
 if(q.x<34.&&q.y<52.5)d=min(d,abs(length(q-vec2(34.,52.5))-1.));return d;}
float ln(float d,float w){float a=fwidth(d);return 1.-smoothstep(w-a*.5,w+a,d);}
`;

/* ---------- Поле ----------
   Каждая точка берёт цвет команды, чей игрок ближе. Считается только расстояние, без скорости игроков */
const U={pl:{value:P.map(()=>new THREE.Vector3())},zone:{value:1}};
add(new THREE.PlaneGeometry(74,111).rotateX(-Math.PI/2),new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,
  vertexShader:'varying vec3 vW;void main(){vec4 q=modelMatrix*vec4(position,1.);vW=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
  fragmentShader:'uniform vec3 pl[22];uniform float zone;'+LIB+`
  void main(){vec2 p=vW.xz;float a=1e3,b=1e3;for(int i=0;i<22;i++){float d=distance(p,pl[i].xy);if(pl[i].z<.5)a=min(a,d);else b=min(b,d);}
    float inn=1.-smoothstep(0.,.05,max(abs(p.x)-34.,abs(p.y)-52.5)),e=a-b,near=min(a,b);
    vec3 red=S(vec3(.88,.22,.24)),ice=S(vec3(.45,.66,.98)),calm=S(vec3(.34,.46,.80)),t=mix(calm,e<0.?red:ice,zone);
    vec3 c=S(vec3(.032,.063,.133));
    c+=t*inn*mix(.10,.05+.17*exp(-near*.11)+.20*exp(-abs(e)*.55),zone);
    vec2 cell=abs(fract(p/2.)-.5)*2.;c+=t*inn*.22*(1.-smoothstep(.12,.2,length(cell-1.))); // точки через 2 м
    c+=vec3(.5)*zone*inn*(1.-smoothstep(0.,fwidth(e)*1.6+.1,abs(e)));
    float d=marks(p),fade=smoothstep(3.,0.,max(abs(p.x)-34.,abs(p.y)-52.5));
    c=mix(c,S(vec3(.80,.88,1.)),ln(d,.09));c+=S(vec3(.45,.6,.95))*exp(-d*1.8)*.22*fade;
    gl_FragColor=vec4(c,max(inn,exp(-d*1.3)*fade)); // за бровкой остаётся только свечение линий
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`}),0,0,0).renderOrder=-1;

/* ---------- Ворота ---------- */
{ const m=basic('#dfe9ff'),net=new THREE.LineBasicMaterial({color:'#8fb0ff',transparent:true,opacity:.45}),V=(x,y,z)=>new THREE.Vector3(x,y,z),q=3.66,h=2.44,B=2,r=.07;
  for(const s of[-1,1]){const g=new THREE.Group();g.position.z=s*52.5;g.scale.set(GOAL,GOAL,GOAL*s);scene.add(g);
    const rod=(a,b,w)=>{const o=add(new THREE.CylinderGeometry(w,w,a.distanceTo(b),10),m,0,0,0,g);o.position.copy(a).lerp(b,.5);o.quaternion.setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize())};
    rod(V(-q-r,h,0),V(q+r,h,0),r);for(const x of[-q,q]){rod(V(x,0,0),V(x,h,0),r);rod(V(x,h,0),V(x,2,B),r*.4);rod(V(x,2,B),V(x,0,B),r*.4)}
    const pts=[],n=.33;for(let x=-q;x<=q+.01;x+=n)pts.push(V(x,h,0),V(x,2,B),V(x,2,B),V(x,0,B));for(let y=0;y<=2;y+=n)pts.push(V(-q,y,B),V(q,y,B),V(-q,y,0),V(-q,y,B),V(q,y,0),V(q,y,B));
    for(let u=0;u<=1;u+=.2)pts.push(V(-q,h-.44*u,B*u),V(q,h-.44*u,B*u));g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),net))}}

/* ---------- Игроки: фишка, из которой в 3D вырастает фигурка ---------- */
const INK=['#ff4a48','#a9c8ff'],SIDE=['#a52a31','#5d7fc4'];
const lathe=(a,n)=>new THREE.LatheGeometry(a.map(p=>new THREE.Vector2(...p)),n);
const B={disc:lathe([[0,0],[1,0],[1,.2],[.93,.29],[.85,.3]],40),face:new THREE.CircleGeometry(.93,40).rotateX(-Math.PI/2),
  // плечи шире груди, чтобы читался игрок, а не шахматная пешка
  body:lathe([[0,0],[.17,0],[.13,.35],[.17,.8],[.20,1.05],[.30,1.38],[.29,1.47],[.20,1.54],[.07,1.57],[0,1.58]],32),head:new THREE.SphereGeometry(.155,24,18)};
const glow=t=>new THREE.ShaderMaterial({uniforms:{c:{value:new THREE.Color(INK[t])}},vertexShader:'varying vec3 n,v;varying float y;void main(){vec4 q=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-q.xyz);y=(modelMatrix*vec4(position,1.)).y;gl_Position=projectionMatrix*q;}',
  fragmentShader:'uniform vec3 c;varying vec3 n,v;varying float y;void main(){float f=pow(1.-max(dot(normalize(n),v),0.),1.8);gl_FragColor=vec4(c*(.38+.35*smoothstep(0.,4.,y))+c*f*.5+vec3(1.)*pow(f,2.5)*.8,1.);\n#include <colorspace_fragment>\n}'});
const mats=[0,1].map(t=>({glow:glow(t),side:basic(SIDE[t])}));
const face=p=>tex(256,256,(c,w)=>{c.fillStyle='#0b1530';c.fillRect(0,0,w,w);c.lineWidth=22;c.strokeStyle=INK[p.t];c.beginPath();c.arc(w/2,w/2,w/2-14,0,7);c.stroke();c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';c.font='800 128px Onest,Inter,Arial,sans-serif';c.fillText(p.n,w/2,w/2+8)});
function build(){for(const p of P){const m=mats[p.t],g=p.g=new THREE.Group();scene.add(g);
  p.disc=new THREE.Group();g.add(p.disc);add(B.disc,m.side,0,0,0,p.disc);add(B.face,basic('#fff',{map:face(p)}),0,.31,0,p.disc);
  p.fig=new THREE.Group();g.add(p.fig);const b=add(B.body,m.glow,0,0,0,p.fig);b.scale.z=.72;add(B.head,m.glow,0,1.76,0,p.fig);
  const e=p.tag=document.createElement('span'),n=document.createElement('b');e.className='tag'+(p.t?' opp':'');n.textContent=p.n;e.append(n,p.name);$('tags').append(e)}}
const ball=add(new THREE.SphereGeometry(1,24,16),basic('#ffe27a'),0,0,0);

/* ---------- Стрелки: пас сплошной, рывок пунктиром ---------- */
const arrows=add(new THREE.BufferGeometry(),basic('#ffd860',{side:THREE.DoubleSide}),0,.05,0);arrows.frustumCulled=false;
function drawArrows(){const v=[],w=.24,quad=(a,b,n)=>{const x=n[0]*w,z=n[1]*w;v.push(a[0]+x,0,a[1]+z,b[0]+x,0,b[1]+z,a[0]-x,0,a[1]-z,b[0]+x,0,b[1]+z,b[0]-x,0,b[1]-z,a[0]-x,0,a[1]-z)};
  const line=(a,b,s0,s1,dash)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<s0+s1+2.5)return;const d=[(b[0]-a[0])/L,(b[1]-a[1])/L],n=[-d[1],d[0]],at=t=>[a[0]+d[0]*t,a[1]+d[1]*t],E=L-s1,e=at(E);
    if(dash)for(let t=s0;t<E-1.6;t+=2.2)quad(at(t),at(Math.min(t+1.35,E-1.4)),n);else quad(at(s0),at(E-1.4),n);
    const h=at(E-1.9);v.push(e[0],0,e[1],h[0]+n[0]*.95,0,h[1]+n[1]*.95,h[0]-n[0]*.95,0,h[1]-n[1]*.95)};
  const c=p=>[p.x,p.z],f=p=>[p.x+p.d[0],p.z+p.d[1]],s=by(2);
  line(c(passer),c(link),2.6,2.6);line(c(link),f(runner),2.6,.4);line(c(runner),f(runner),2.6,1.2,1);line(c(s),f(s),2.6,0,1);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.computeVertexNormals();arrows.geometry.dispose();arrows.geometry=g}

/* ---------- Состояние ---------- */
let mode='top',k3=0,ep=0,epAnim=null,fly=null,zoneTo=1,dirty=true;
const lerp=(a,b,t)=>a+(b-a)*t,ease=t=>t<.5?4*t*t*t:1-(-2*t+2)**3/2,pos=p=>[p.x+p.d[0]*ep,p.z+p.d[1]*ep];
const size=()=>[stage.clientWidth||1,stage.clientHeight||1],tall=()=>{const[w,h]=size();return w<h*1.1},figK=()=>FIG*(tall()?1.35:1);
function ballAt(){const a=pos(passer),b=pos(link),c=pos(runner),near=(q,s)=>[q[0]+s*1.5,q[1]-1.5];
  const A=near(a,1),L=near(b,1),C=near(c,-1),seg=(p,q,u)=>[lerp(p[0],q[0],u),lerp(p[1],q[1],u)];
  return ep<.08?A:ep<.34?seg(A,L,(ep-.08)/.26):ep<.46?L:ep<.9?seg(L,C,(ep-.46)/.44):C}
function place(){const b=ballAt(),run=!!epAnim&&ep>0&&ep<1,F=figK();
  P.forEach((p,i)=>{const[x,z]=pos(p);U.pl.value[i].set(x,z,p.t);p.g.position.set(x,0,z);
    const r=lerp(2.25,1.05*F/FIG*1.15,k3);p.disc.scale.set(r,lerp(1.3,.35,k3),r);
    p.fig.visible=k3>.02;const up=k3<1?k3*(1+.6*Math.sin(k3*Math.PI)*(1-k3)):1,w=F*lerp(.7,1,k3);p.fig.scale.set(w,F*Math.max(.01,up),w);
    p.fig.rotation.set(run&&Math.hypot(...p.d)>4?.16:0,Math.atan2(b[0]-x,b[1]-z),0,'YXZ')});
  const br=lerp(.85,.5,k3);ball.scale.setScalar(br);ball.position.set(b[0],br,b[1]);arrows.visible=!run;dirty=true}

/* ---------- Камера ---------- */
const orbit=new OrbitControls(cam,null);Object.assign(orbit,{enabled:false,enableDamping:!calm,dampingFactor:.1,minDistance:14,maxDistance:460,maxPolarAngle:1.5,minPolarAngle:.05});orbit.addEventListener('change',()=>dirty=true);
const tmp=new THREE.Vector3(),probe=new THREE.PerspectiveCamera();
const dirOf=(az,el)=>new THREE.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));
// Подбирает расстояние и центр так, чтобы поле целиком встало между кнопками
function fit(o,pad){const pts=[[-35,-55],[35,-55],[35,55],[-35,55]],[w,h]=size(),d=dirOf(o.az,o.el),t=new THREE.Vector3();
  probe.fov=o.fov;probe.aspect=w/h;probe.updateProjectionMatrix();let D=200;
  for(let n=0;n<20;n++){probe.position.copy(t).addScaledVector(d,D);probe.lookAt(t);probe.updateMatrixWorld();let a=1e9,b=-1e9,c=1e9,e=-1e9;
    for(const p of pts){tmp.set(p[0],0,p[1]).project(probe);const x=(tmp.x+1)*w/2,y=(1-tmp.y)*h/2;a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);e=Math.max(e,y)}
    const W=w-pad[1]-pad[3],H=h-pad[0]-pad[2],k=Math.max((b-a)/W,(e-c)/H),px=2*D*Math.tan(o.fov*Math.PI/360)/h;
    const dx=((a+b)/2-(pad[3]+W/2))*px,dy=((c+e)/2-(pad[0]+H/2))*px;
    t.addScaledVector(new THREE.Vector3(Math.cos(o.az),0,-Math.sin(o.az)),dx).addScaledVector(new THREE.Vector3(-Math.sin(o.az),0,-Math.cos(o.az)),-dy/Math.max(.25,Math.sin(o.el)));D*=1+(k-1)*.8}
  return{...o,D,t}}
function preset(){const T=tall();if(mode==='top')return fit({az:0,el:1.2,fov:26},T?[80,10,84,10]:[22,90,22,10]);
  return T?fit({az:-.2,el:.82,fov:30},[110,8,90,8]):fit({az:-.42,el:.56,fov:30},[70,40,24,40])}
function camNow(){const d=cam.position.clone().sub(orbit.target),D=d.length();return{az:Math.atan2(d.x,d.z),el:Math.asin(d.y/D),fov:cam.fov,D,t:orbit.target.clone()}}
function setCam(c){cam.position.copy(c.t).addScaledVector(dirOf(c.az,c.el),c.D);orbit.target.copy(c.t);if(cam.fov!==c.fov){cam.fov=c.fov;cam.updateProjectionMatrix()}cam.lookAt(c.t);dirty=true}
function go(ms){const to=preset(),k=mode==='3d'?1:0;if(calm||!ms){fly=null;setCam(to);k3=k;orbit.enabled=!!k;place()}else{orbit.enabled=false;fly={s:performance.now(),ms,a:camNow(),b:to,k0:k3,k}}}

/* ---------- Управление ---------- */
const press=(e,on)=>e.setAttribute('aria-pressed',on);
function ui(){press($('v-top'),mode==='top');press($('v-3d'),mode==='3d');press($('zones'),!!zoneTo);$('play').textContent=epAnim?'Идёт эпизод':ep?'В начало':'Показать эпизод'}
function setMode(m){if(m===mode)return;mode=m;ui();go(1300);try{history.replaceState(null,'',m==='3d'?'#3d':location.pathname+location.search)}catch{}}
const route=()=>{mode=/3d$/.test(location.hash)?'3d':'top';ui();go(0)};
$('v-top').onclick=()=>setMode('top');$('v-3d').onclick=()=>setMode('3d');
$('zones').onclick=()=>{zoneTo=1-zoneTo;if(calm)U.zone.value=zoneTo;dirty=true;ui()};
$('play').onclick=()=>{if(epAnim)return;if(ep||calm){ep=ep?0:1;place();ui();return}epAnim={s:performance.now()};ui()};
$('reset').onclick=()=>{epAnim=null;ep=0;for(const p of P)[p.x,p.z]=p.home;drawArrows();place();ui()};
{ const el=R.domElement,ray=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),0),m=new THREE.Vector2(),at=new THREE.Vector3();let drag=null;
  const find=e=>{const[w,h]=size(),x=e.clientX,y=e.clientY;let best=null,bd=1e9;for(const p of P){const[a,b]=pos(p),px=h/(2*Math.tan(cam.fov*Math.PI/360)*cam.position.distanceTo(tmp.set(a,0,b)));
      tmp.set(a,figK()*k3,b).project(cam);const d=Math.hypot((tmp.x+1)*w/2-x,((1-tmp.y)*h/2-y)*lerp(1,.6,k3));if(d<Math.max(14,px*2.3)&&d<bd){bd=d;best=p}}return best};
  const ground=e=>{const[w,h]=size();m.set(e.clientX/w*2-1,1-e.clientY/h*2);ray.setFromCamera(m,cam);return ray.ray.intersectPlane(plane,at)};
  el.addEventListener('pointerdown',e=>{if(!e.isPrimary||fly||epAnim)return;const p=find(e),g=p&&ground(e);if(!g)return;e.stopImmediatePropagation();const[a,b]=pos(p);drag={p,ox:a-g.x,oz:b-g.z};el.setPointerCapture(e.pointerId);el.style.cursor='grabbing'});
  el.addEventListener('pointermove',e=>{if(drag){e.stopImmediatePropagation();const g=ground(e);if(!g)return;const p=drag.p,c=(n,l)=>Math.max(-l,Math.min(l,n));p.x=c(g.x+drag.ox,34)-p.d[0]*ep;p.z=c(g.z+drag.oz,52.5)-p.d[1]*ep;drawArrows();place()}
    else if(e.pointerType==='mouse'&&!e.buttons)el.style.cursor=find(e)?'grab':mode==='3d'?'move':'default'});
  for(const n of['pointerup','pointercancel'])el.addEventListener(n,()=>{drag=null;el.style.cursor=''});
  orbit.connect(el)} // после своих обработчиков, чтобы фишка перехватывала нажатие раньше камеры

/* ---------- Кадр ---------- */
function tags(){const[w,h]=size(),put=[],three=k3>.5,narrow=w<600; // на телефоне подписываем только своих
 $('tags').classList.toggle('three',three);
  const a=P.map(p=>{const e=p.tag,[x,z]=pos(p);if(three)tmp.set(x,figK()*1.95+.6,z);else tmp.set(x,0,z+2.7);tmp.project(cam);
    const on=(three&&!narrow||!p.t)&&tmp.z<1;e.style.display=on?'':'none';return on&&{e,x:(tmp.x+1)*w/2,y:(1-tmp.y)*h/2+(three?0:3),w:p.name.length*8.6+(three?29:0)}}).filter(Boolean).sort((a,b)=>b.y-a.y);
  for(const i of a){if(three)for(let n=0;n<5;n++){const c=put.find(o=>Math.abs(o.x-i.x)<(o.w+i.w)/2&&Math.abs(o.y-i.y)<21);if(!c)break;i.y=c.y-21.5}put.push(i);
    i.e.style.transform=`translate(${i.x.toFixed(1)}px,${i.y.toFixed(1)}px) translate(-50%,${three?-100:0}%)`}}
function frame(now){
  if(fly){const{a,b}=fly,u=Math.min(1,Math.max(0,(now-fly.s)/fly.ms)),e=ease(u);k3=lerp(fly.k0,fly.k,e);
    setCam({az:lerp(a.az,b.az,e),el:lerp(a.el,b.el,e),fov:lerp(a.fov,b.fov,e),D:lerp(a.D,b.D,e),t:a.t.clone().lerp(b.t,e)});place();if(u>=1){fly=null;orbit.enabled=mode==='3d'}}
  else if(orbit.enabled)orbit.update();
  if(epAnim){const u=Math.min(1,Math.max(0,(now-epAnim.s)/4600));ep=u;if(u>=1)epAnim=null;place();if(!epAnim)ui()}
  const z=U.zone;if(z.value!==zoneTo){z.value=Math.abs(zoneTo-z.value)<.02?zoneTo:lerp(z.value,zoneTo,.16);dirty=true}
  if(!dirty)return;dirty=false;const az=Math.atan2(cam.position.x-orbit.target.x,cam.position.z-orbit.target.z);for(const p of P)p.disc.rotation.y=az;
  cam.updateMatrixWorld();R.render(scene,cam);tags()}
async function start(){try{await Promise.race([Promise.all([document.fonts.load('800 20px Onest'),document.fonts.load('700 14px Onest','Я')]),new Promise(r=>setTimeout(r,2500))])}catch{}
  build();drawArrows();ui();const ro=new ResizeObserver(()=>{const[w,h]=size();R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();go(0)});
  route();ro.observe(stage);addEventListener('hashchange',route);R.setAnimationLoop(frame);window.sceneReady=true;document.body.classList.add('ready')}
start().catch(e=>{console.error(e);$('msg').textContent='3D не запустилось. Обнови страницу.'});
