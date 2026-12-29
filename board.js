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

const LOOK={
 maket:{name:'Макет на столе',idea:'Кусок газона на столе. Трава скошена по пяти коридорам: полуфланги видно сразу.',bg:'#c3cfc6',exp:1.05,
   cam:{az:.62,el:.5,fov:24},fig:1.95,goal:1.45,box:[[-39,-58],[39,-58],[39,58],[-39,58]]},
 match:{name:'Вечерний матч',idea:'Стадион под прожекторами. Длинные тени, полосы меняют тон, когда крутишь камеру.',bg:'#070d0b',exp:1.1,
   cam:{az:1.05,el:.4,fov:34},fig:1.5,goal:1.2,box:[[-32,-50],[32,-50],[32,10],[-32,10]]},
 night:{name:'Ночной экран',idea:'Цвет показывает, чьё пространство: кто ближе к точке. Подвинь игрока, и граница сдвинется.',bg:'#081022',exp:1,
   cam:{az:-.42,el:.52,fov:30},fig:1.7,goal:1.3,box:[[-34,-52],[34,-52],[34,30],[-34,30]]}};

/* ---------- Сцена ---------- */
const $=i=>document.getElementById(i),stage=$('stage');
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,small=Math.min(innerWidth,innerHeight)<600;
let R;try{R=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})}catch(e){$('msg').textContent='В этом браузере не работает 3D. Открой страницу в Chrome или Safari.';throw e}
R.setPixelRatio(Math.min(devicePixelRatio,2));R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;R.shadowMap.autoUpdate=false;
R.toneMapping=THREE.ACESFilmicToneMapping;stage.append(R.domElement);
const scene=new THREE.Scene();
const G3={maket:new THREE.Group(),match:new THREE.Group(),night:new THREE.Group()};Object.values(G3).forEach(g=>scene.add(g));
const std=(color,o={})=>new THREE.MeshStandardMaterial({color,roughness:.8,...o});
const add=(g,m,x,y,z,to)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);to.add(o);return o};
const tex=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};
let seed=11;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;

/* Разметка задана расстоянием до ближайшей линии: резкая на любом приближении и умеет светиться */
const LIB=`
varying vec3 vW,vN;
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
float inside(vec2 p){return step(abs(p.x),34.)*step(abs(p.y),52.5);}
float lane(float x){x=abs(x);return x<9.16?0.:x<20.16?1.:x<34.?2.:3.;}
float row(float y){y=abs(y);return y<18.?0.:y<36.?1.:y<52.5?2.:3.;}
`;
function painted(key,code,uniforms={},decl=''){const m=std('#fff',{roughness:1});
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,uniforms);
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW,vN;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vN=normal;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+LIB+decl).replace('#include <color_fragment>','vec2 p=vW.xz;vec3 emi=vec3(0.),col=vec3(1.);\n'+code+'\ndiffuseColor.rgb=col;').replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=emi;')};
 m.customProgramCacheKey=()=>key;return m}
const flat=(w,h)=>new THREE.PlaneGeometry(w,h).rotateX(-Math.PI/2);
// То же расстояние для JS: травинки не растут на линиях
function marks(x,z){const q=Math.abs(x),r=Math.abs(z),b=(px,pz,hx,hz)=>{const a=Math.abs(px)-hx,c=Math.abs(pz)-hz;return Math.abs(Math.hypot(Math.max(a,0),Math.max(c,0))+Math.min(Math.max(a,c),0))};
 let d=Math.min(b(x,z,34,52.5),q<34?r:9,Math.abs(Math.hypot(x,z)-9.15),b(q,r-44.25,20.16,8.25),b(q,r-49.75,9.16,2.75),Math.hypot(q,r-41.5));
 if(r<36)d=Math.min(d,Math.abs(Math.hypot(q,r-41.5)-9.15));return d}
const lane=x=>{x=Math.abs(x);return x<9.16?0:x<20.16?1:x<34?2:3},row=z=>{z=Math.abs(z);return z<18?0:z<36?1:z<52.5?2:3};

/* ---------- 1. Макет ---------- */
const MW=39,MH=58,TH=6;
{ const g=G3.maket;
  g.add(new THREE.HemisphereLight('#ffffff','#a9b8a4',1.7));
  const s=new THREE.DirectionalLight('#fff3dc',3.1);s.position.set(-70,95,-35);s.castShadow=true;s.shadow.mapSize.setScalar(small?2048:4096);
  Object.assign(s.shadow.camera,{left:-95,right:95,top:95,bottom:-95,near:10,far:280});s.shadow.normalBias=.06;s.shadow.radius=5;g.add(s);
  const table=add(flat(900,900),new THREE.ShadowMaterial({opacity:.3}),0,-TH,0,g);table.receiveShadow=true;
  const r=3,sh=new THREE.Shape();sh.moveTo(-MW+r,-MH);sh.lineTo(MW-r,-MH);sh.quadraticCurveTo(MW,-MH,MW,-MH+r);sh.lineTo(MW,MH-r);sh.quadraticCurveTo(MW,MH,MW-r,MH);sh.lineTo(-MW+r,MH);sh.quadraticCurveTo(-MW,MH,-MW,MH-r);sh.lineTo(-MW,-MH+r);sh.quadraticCurveTo(-MW,-MH,-MW+r,-MH);
  const slab=new THREE.ExtrudeGeometry(sh,{depth:TH,bevelEnabled:false,curveSegments:10}).rotateX(Math.PI/2);
  const top=painted('turf',`float par=mod(lane(p.x)+row(p.y),2.);float inn=inside(p);
    vec3 a=S(vec3(.36,.60,.24)),b=S(vec3(.25,.48,.19));col=mix(a,b,par);if(inn<.5)col=S(vec3(.30,.53,.21));
    col*=.8+.3*ns(p*1.3)+.12*ns(p*6.);col=mix(col,vec3(.93),ln(marks(p),.17)*.96);`);
  const cut=painted('cut',`float u=abs(vN.x)>.5?vW.z:vW.x;float y=-vW.y;float w=ns(vec2(u*.35,3.))*.7+ns(vec2(u*2.,9.))*.35;
    vec3 soil=S(vec3(.33,.23,.16))*(.72+.5*ns(vec2(u*1.4,y*1.7))+.25*ns(vec2(u*6.,y*6.)));
    float st=smoothstep(.80,.84,ns(vec2(u*.9+20.,y*1.5)));soil=mix(soil,S(vec3(.62,.55,.46)),st);
    vec3 ply=S(vec3(.83,.70,.52))*(.9+.14*step(.5,fract(y*2.2))+.06*ns(vec2(u*.4,y*14.)));
    col=y<.55+w?S(vec3(.27,.47,.19))*(.75+.5*ns(vec2(u*7.,y))):y<4.5?soil:ply;`);
  const o=new THREE.Mesh(slab,[top,cut]);o.castShadow=o.receiveShadow=true;g.add(o);
  // Травинки, как флок на настоящих макетах
  const N=small?45000:130000,bl=new THREE.BufferGeometry();
  bl.setAttribute('position',new THREE.Float32BufferAttribute([-.08,0,0,.08,0,0,.03,.5,.1,.08,0,0,-.08,0,0,.03,.5,.1],3));bl.setAttribute('normal',new THREE.Float32BufferAttribute(Array(6).fill([0,1,0]).flat(),3));
  const im=new THREE.InstancedMesh(bl,new THREE.MeshLambertMaterial(),N),M=new THREE.Matrix4(),q=new THREE.Quaternion(),v=new THREE.Vector3(),sc=new THREE.Vector3(),c=new THREE.Color(),Y=new THREE.Vector3(0,1,0);
  let i=0;while(i<N){const edge=rnd()<.1;let x=(rnd()*2-1)*(MW-.15),z=(rnd()*2-1)*(MH-.15);if(edge)rnd()<.6?x=Math.sign(x)*(MW-.1-rnd()*.5):z=Math.sign(z)*(MH-.1-rnd()*.5);
    if(Math.abs(x)>MW-1&&Math.abs(z)>MH-1||marks(x,z)<.3)continue;
    const inn=Math.abs(x)<34&&Math.abs(z)<52.5,par=(lane(x)+row(z))%2;
    q.setFromAxisAngle(Y,(inn?(par?0:Math.PI):rnd()*6)+(rnd()-.5)*2);const k=(edge?1.5:inn?.75:1.15)*(.7+rnd()*.6);
    im.setMatrixAt(i,M.compose(v.set(x,0,z),q,sc.set(1,k,1)));
    c.setHSL(.285+rnd()*.03,.42,(inn?(par?.27:.37):.31)*(.88+rnd()*.24),THREE.SRGBColorSpace);im.setColorAt(i++,c)}
  im.receiveShadow=true;g.add(im)}

/* ---------- 2. Вечерний матч ---------- */
const stands=[];
{ const g=G3.match;
  g.add(new THREE.HemisphereLight('#bcd2ff','#20351c',.3));
  for(const[sx,sz]of[[-1,-1],[1,-1],[-1,1],[1,1]]){const l=new THREE.SpotLight('#fff8e8',sx<0?3.2:1.5,0,.8,.8,0);l.position.set(sx*62,34,sz*74);l.target.position.set(sx*4,0,sz*8);
    l.castShadow=!small||sx*sz>0;l.shadow.mapSize.setScalar(small?1024:2048);l.shadow.camera.near=20;l.shadow.camera.far=230;l.shadow.normalBias=.04;l.shadow.radius=3;g.add(l,l.target)}
  const grass=painted('live',`float inn=inside(p);float k=floor((p.y+52.5)/5.25),s=mod(k,2.)*2.-1.,k2=floor((p.x+34.)/6.8),s2=mod(k2,2.)*2.-1.;
    vec3 V3=normalize(cameraPosition-vW);float view=V3.z*s*.30+V3.x*s2*.16+s*.05;
    float det=1./(1.+fwidth(p.x)*9.);float n=ns(p*.22)*.16+ns(p*1.7)*.10+(ns(p*vec2(14.,9.))-.5)*.5*det+(ns(p*vec2(38.,24.))-.5)*.5*det*det;
    col=S(vec3(.20,.42,.17))*(1.+view)*(.86+n);col=mix(col,col*vec3(1.2,1.06,.8),ns(p*.09+4.)*.3);
    float wear=smoothstep(7.,0.,length(vec2(p.x*.75,abs(p.y)-50.)))*ns(p*2.4);col=mix(col,S(vec3(.42,.40,.22)),wear*.4);
    col=mix(col,vec3(.9),ln(marks(p),.09)*(.82+.18*ns(p*7.)));
    if(abs(p.x)>39.||abs(p.y)>58.)col=S(vec3(.10,.13,.12))*smoothstep(75.,40.,length(max(abs(p)-vec2(0.,20.),0.)));`);
  add(flat(300,340),grass,0,0,0,g).receiveShadow=true;
  add(flat(700,700),new THREE.MeshBasicMaterial({color:'#070d0b'}),0,-.5,0,g);
  const crowd=tex(2048,512,(c,w,h)=>{c.fillStyle='#10171b';c.fillRect(0,0,w,h);const cl=['#c43a3a','#8f2a2c','#e9e6df','#20262b','#394650','#c9b9a0','#5d1d20','#171b1f'];
    for(let r=0;r<34;r++)for(let i=0;i<340;i++){if(rnd()<.07||i%57<2)continue;const x=i*6+rnd()*2,y=r*15+2;c.fillStyle=cl[rnd()*cl.length|0];c.fillRect(x,y+5,5,8);c.fillStyle=['#d9ad8c','#b98662','#7a5138'][rnd()*3|0];c.fillRect(x+1,y,3,5)}});crowd.wrapS=THREE.RepeatWrapping;
  const stand=(len,x,z,ry)=>{const a=new THREE.Group();stands.push(a);a.position.set(x,0,z);a.rotation.y=ry;g.add(a);const t=crowd.clone();t.repeat.set(len/75,1);
    const D=34,H=20,s=add(new THREE.PlaneGeometry(len,Math.hypot(D,H)),new THREE.MeshBasicMaterial({map:t,color:'#41474d'}),0,1.5+H/2,-D/2,a);s.rotation.x=-Math.PI/2+Math.atan2(H,D);
    add(new THREE.PlaneGeometry(len,1.4),new THREE.MeshBasicMaterial({color:'#7e1f23'}),0,.7,.02,a);add(new THREE.PlaneGeometry(len,16),new THREE.MeshBasicMaterial({color:'#0a1113'}),0,29,-D,a);
    const lamp=new THREE.MeshBasicMaterial({color:'#fffdf0',toneMapped:false});add(new THREE.PlaneGeometry(len*.94,.5),lamp,0,34,-D+.2,a)};
  stand(146,-46,0,Math.PI/2);stand(146,46,0,-Math.PI/2);stand(92,0,-65,0);stand(92,0,65,Math.PI);
  const glow=tex(256,256,(c,w)=>{const f=c.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);f.addColorStop(0,'#fff');f.addColorStop(.08,'#fff9e6dd');f.addColorStop(.25,'#dfeaff33');f.addColorStop(1,'#dfeaff00');c.fillStyle=f;c.fillRect(0,0,w,w)});
  for(const x of[-1,1])for(const z of[-1,1]){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}));s.position.set(x*76,46,z*94);s.scale.setScalar(46);g.add(s);stands.push(s)}}

/* ---------- 3. Ночной экран ---------- */
const U={pl:{value:P.map(()=>new THREE.Vector3())}};
{ const g=G3.night;
  add(flat(70,107),painted('dark',`float a=1e3,b=1e3;for(int i=0;i<22;i++){float d=distance(p,pl[i].xy);if(pl[i].z<.5)a=min(a,d);else b=min(b,d);}
    float inn=1.-smoothstep(0.,.05,max(abs(p.x)-34.,abs(p.y)-52.5)),e=a-b,near=min(a,b);
    vec3 red=S(vec3(.88,.22,.24)),ice=S(vec3(.45,.66,.98)),t=e<0.?red:ice;
    float edge=exp(-abs(e)*.55);
    emi=S(vec3(.045,.085,.18));emi+=t*inn*(.05+.17*exp(-near*.11)+.20*edge);
    vec2 cell=abs(fract(p/2.)-.5)*2.;float dotg=1.-smoothstep(.12,.2,length(cell-1.)); // сетка точек через 2 м
    emi+=t*dotg*inn*.22;emi+=vec3(1.)*inn*(1.-smoothstep(.0,fwidth(e)*1.6+.1,abs(e)))*.5;
    float d=marks(p);emi=mix(emi,S(vec3(.80,.88,1.)),ln(d,.09));emi+=S(vec3(.45,.6,.95))*exp(-d*1.8)*.22;col=vec3(0.);`,U,'uniform vec3 pl[22];'),0,0,0,g)}

/* ---------- Ворота ---------- */
for(const k in G3){const L=LOOK[k],K=L.goal,col=k==='night'?new THREE.MeshBasicMaterial({color:'#dfe9ff'}):std('#fff',{roughness:.35}),net=new THREE.LineBasicMaterial({color:k==='night'?'#8fb0ff':'#fff',transparent:true,opacity:k==='maket'?.75:.4});
  for(const s of[-1,1]){const g=new THREE.Group();g.position.z=s*52.5;g.scale.set(K,K,K*s);G3[k].add(g);const V=(x,y,z)=>new THREE.Vector3(x,y,z),q=3.66,h=2.44,B=2,r=k==='maket'?.12:.07;
    const rod=(a,b,w)=>{const o=add(new THREE.CylinderGeometry(w,w,a.distanceTo(b),10),col,0,0,0,g);o.position.copy(a).lerp(b,.5);o.quaternion.setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize());o.castShadow=true};
    rod(V(-q,0,0),V(-q,h,0),r);rod(V(q,0,0),V(q,h,0),r);rod(V(-q-r,h,0),V(q+r,h,0),r);for(const x of[-q,q]){rod(V(x,h,0),V(x,2,B),r*.4);rod(V(x,2,B),V(x,0,B),r*.4)}
    const pts=[],n=.33;for(let x=-q;x<=q+.01;x+=n)pts.push(V(x,h,0),V(x,2,B),V(x,2,B),V(x,0,B));for(let y=0;y<=2;y+=n)pts.push(V(-q,y,B),V(q,y,B),V(-q,y,0),V(-q,y,B),V(q,y,0),V(q,y,B));
    for(let u=0;u<=1;u+=.2)pts.push(V(-q,h-.44*u,B*u),V(q,h-.44*u,B*u));g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),net))}}

/* ---------- Игроки ---------- */
const KIT=[{sh:'#d5322f',so:'#b32523',sk:'#d5322f',num:'#fff',disc:'#d5322f',rim:'#fff'},{sh:'#f4f4f1',so:'#20252b',sk:'#f4f4f1',num:'#14181c',disc:'#f4f4f1',rim:'#20252b'}];
const GK=[{sh:'#f0b81e',so:'#d9a312',sk:'#f0b81e',num:'#14181c',disc:'#f0b81e',rim:'#fff'},{sh:'#2f9d6a',so:'#23784f',sk:'#2f9d6a',num:'#fff',disc:'#2f9d6a',rim:'#fff'}];
const Cap=(r,l)=>new THREE.CapsuleGeometry(r,l,4,10);
const B={thigh:Cap(.082,.3),short:new THREE.CylinderGeometry(.105,.125,.27,12),shin:Cap(.06,.34),foot:Cap(.05,.16),up:Cap(.055,.2),fore:Cap(.042,.22),head:new THREE.SphereGeometry(.115,18,14),hair:new THREE.SphereGeometry(.126,18,10,0,6.283,0,1.57),neck:new THREE.CylinderGeometry(.05,.06,.12,8),hip:new THREE.SphereGeometry(.17,14,10),
 torso:new THREE.LatheGeometry([[.168,.88],[.17,1],[.182,1.15],[.205,1.32],[.2,1.42],[.13,1.49],[.06,1.52]].map(a=>new THREE.Vector2(...a)),24),
 disc:new THREE.LatheGeometry([[0,0],[1,0],[1,.2],[.93,.29],[.85,.3]].map(a=>new THREE.Vector2(...a)),40),face:new THREE.CircleGeometry(.93,40).rotateX(-Math.PI/2),
 pawn:new THREE.LatheGeometry([[0,0],[.3,0],[.3,.05],[.13,.3],[.12,.6],[.24,1.2],[.22,1.36],[.06,1.46],[.05,1.5],[.13,1.56],[.17,1.68],[.13,1.8],[0,1.85]].map(a=>new THREE.Vector2(...a)),28)};
const HAIR=['#2b1d14','#17110d','#7a5226','#2b1d14'],SKIN=['#e0ac88','#d99f7b','#8a5b3d','#5f3f2b'];
const mats={};const mat=(c,gloss)=>mats[c+'|'+gloss]??=std(c,{roughness:gloss?.32:.85});
function figure(p,k,gloss){
  const tx=tex(512,256,(c,w,h)=>{c.fillStyle=k.sh;c.fillRect(0,0,w,h);c.fillStyle=k.num;c.textAlign='center';c.textBaseline='middle';c.font='800 128px Onest,Inter,Arial,sans-serif';for(const x of[w/2,0,w])c.fillText(p.n,x,h*.45)});
  const sk=mat(SKIN[(p.n*7+p.t*3)%4],gloss),hair=mat(HAIR[p.n%4],gloss),so=mat(k.so,gloss),so2=mat(k.sk,gloss),sl=mat(k.sh,gloss),boot=mat(gloss?'#1b1d1c':'#e8ef7a',gloss);
  const f=new THREE.Group(),body=new THREE.Group(),upper=new THREE.Group();f.add(body);upper.position.y=.92;body.add(upper);
  add(B.torso,std('#fff',{map:tx,roughness:gloss?.32:.85}),0,-.92,0,upper).scale.z=.7;add(B.neck,sk,0,.62,0,upper);
  const head=new THREE.Group();head.position.y=.78;upper.add(head);if(gloss)head.scale.setScalar(1.25);add(B.head,sk,0,0,0,head).scale.y=1.15;const hr=add(B.hair,hair,0,.02,-.014,head);hr.scale.y=1.15;hr.rotation.x=-.3;
  add(B.hip,so,0,.93,0,body).scale.set(1,.75,.75);
  const leg=s=>{const h=new THREE.Group();h.position.set(s*.095,.9,0);body.add(h);add(B.thigh,sk,0,-.22,0,h);add(B.short,so,0,-.13,0,h);const n=new THREE.Group();n.position.y=-.44;h.add(n);add(B.shin,so2,0,-.19,0,n);add(B.foot,boot,0,-.41,.06,n).rotation.x=Math.PI/2;return[h,n]};
  const arm=s=>{const h=new THREE.Group();h.position.set(s*.215,.49,0);upper.add(h);add(B.up,sl,0,-.12,0,h);const n=new THREE.Group();n.position.y=-.27;h.add(n);add(B.fore,sk,0,-.12,0,n);return[h,n]};
  f.userData={body,upper,L:leg(1),R:leg(-1),AL:arm(1),AR:arm(-1)};f.traverse(o=>{if(o.isMesh)o.castShadow=true});return f}
function pose(f,run,ph){const u=f.userData;if(!u.body)return;const s=Math.sin(ph),c=Math.cos(ph),a=run?.85:.16;
  u.body.position.y=run?-.04:0;u.upper.rotation.x=run?.22:.06;u.L[0].rotation.set(-a*s,0,.05);u.R[0].rotation.set(a*s,0,-.05);u.L[1].rotation.x=.1+a*Math.max(0,c);u.R[1].rotation.x=.1+a*Math.max(0,-c);
  u.AL[0].rotation.set(a*s,0,.16);u.AR[0].rotation.set(-a*s,0,-.16);u.AL[1].rotation.x=u.AR[1].rotation.x=run?-1.4:-.4}
const beam=t=>new THREE.ShaderMaterial({uniforms:{c:{value:new THREE.Color(t?'#a9c8ff':'#ff4a48')}},vertexShader:'varying vec3 n,v;varying float y;void main(){vec4 q=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-q.xyz);y=position.y;gl_Position=projectionMatrix*q;}',
  fragmentShader:'uniform vec3 c;varying vec3 n,v;varying float y;void main(){float f=pow(1.-max(dot(normalize(n),v),0.),1.6);gl_FragColor=vec4(c*(.30+.25*y/1.85)+c*f*.5+vec3(1.)*pow(f,3.)*.7,1.);\n#include <colorspace_fragment>\n}'});
const beams=[beam(0),beam(1)];
const face=(p,k,night)=>tex(256,256,(c,w)=>{c.fillStyle=night?'#0b1530':k.disc;c.fillRect(0,0,w,w);c.lineWidth=night?22:12;c.strokeStyle=night?(p.t?'#a9c8ff':'#ff4a48'):k.rim;c.beginPath();c.arc(w/2,w/2,w/2-(night?14:16),0,7);c.stroke();c.fillStyle=night?'#fff':k.num;c.textAlign='center';c.textBaseline='middle';c.font='800 128px Onest,Inter,Arial,sans-serif';c.fillText(p.n,w/2,w/2+8)});
const FACES=[];
function build(){for(const p of P){const k=(p.gk?GK:KIT)[p.t];p.look={};
  for(const s in G3){const g=new THREE.Group();G3[s].add(g);const night=s==='night';
    const disc=new THREE.Group();g.add(disc);const d=add(B.disc,night?new THREE.MeshBasicMaterial({color:p.t?'#5d7fc4':'#a52a31'}):mat(k.disc,s==='maket'),0,0,0,disc);d.castShadow=true;
    const f=add(B.face,night?new THREE.MeshBasicMaterial({map:face(p,k,1)}):std('#fff',{map:face(p,k),roughness:.5}),0,.31,0,disc);
    const fig=night?new THREE.Mesh(B.pawn,beams[p.t]):figure(p,k,s==='maket');g.add(fig);p.look[s]={g,disc,face:f,fig}}
  p.tags={};for(const s in G3){const e=p.tags[s]=document.createElement('span'),b=document.createElement('b');e.className='tag';b.textContent=p.n;e.append(b,p.name);V[s].tags.append(e)}}}
const balls={};for(const s in G3)balls[s]=add(new THREE.SphereGeometry(1,24,16),s==='night'?new THREE.MeshBasicMaterial({color:'#ffe27a'}):std(s==='match'?'#fff':'#f7f5ec',{roughness:.4}),0,0,0,G3[s]),balls[s].castShadow=true;

/* ---------- Стрелки: пас сплошной, рывок пунктиром ---------- */
const inks={maket:std('#ffd23e',{roughness:.6,side:THREE.DoubleSide}),match:new THREE.MeshBasicMaterial({color:'#ffd23e',side:THREE.DoubleSide,transparent:true,opacity:.9}),night:new THREE.MeshBasicMaterial({color:'#ffd860',side:THREE.DoubleSide})};
const arrows={};for(const s in G3){const m=arrows[s]=new THREE.Mesh(new THREE.BufferGeometry(),inks[s]);m.position.y=s==='maket'?.55:.05;m.castShadow=s==='maket';m.frustumCulled=false;G3[s].add(m)}
function drawArrows(){const v=[],w=.24,quad=(a,b,n)=>{const x=n[0]*w,z=n[1]*w;v.push(a[0]+x,0,a[1]+z,b[0]+x,0,b[1]+z,a[0]-x,0,a[1]-z,b[0]+x,0,b[1]+z,b[0]-x,0,b[1]-z,a[0]-x,0,a[1]-z)};
  const line=(a,b,s0,s1,dash)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<s0+s1+2.5)return;const d=[(b[0]-a[0])/L,(b[1]-a[1])/L],n=[-d[1],d[0]],at=t=>[a[0]+d[0]*t,a[1]+d[1]*t],E=L-s1,e=at(E);
    if(dash)for(let t=s0;t<E-1.6;t+=2.2)quad(at(t),at(Math.min(t+1.35,E-1.4)),n);else quad(at(s0),at(E-1.4),n);
    const h=at(E-1.9);v.push(e[0],0,e[1],h[0]+n[0]*.95,0,h[1]+n[1]*.95,h[0]-n[0]*.95,0,h[1]-n[1]*.95)};
  const c=p=>[p.x,p.z],f=p=>[p.x+p.d[0],p.z+p.d[1]],s=by(2);
  line(c(passer),c(link),2.6,2.6);line(c(link),f(runner),2.6,.4);line(c(runner),f(runner),2.6,1.2,1);line(c(s),f(s),2.6,0,1);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.computeVertexNormals();for(const k in arrows){arrows[k].geometry=g}}

/* ---------- Панели ----------
   У каждого поля своя камера, но расстановка одна: сдвинул фишку в одном, она сдвинулась во всех */
const V={},orbitOpts={enabled:false,enableDamping:!calm,dampingFactor:.1,minDistance:14,maxDistance:460,maxPolarAngle:1.5,minPolarAngle:.05};
for(const s in LOOK){const el=document.createElement('section');el.className='panel';el.dataset.look=s;
  el.innerHTML='<div class="hit"></div><div class="tags"></div><div class="cap"><div><h2></h2><p></p></div><button>Открыть</button></div>';
  el.querySelector('h2').textContent=LOOK[s].name;el.querySelector('p').textContent=LOOK[s].idea;const b=el.querySelector('button');b.id='open-'+s;b.setAttribute('aria-label','Открыть: '+LOOK[s].name);b.onclick=()=>open(s);
  $('panels').append(el);const cam=new THREE.PerspectiveCamera(28,1,1,1200),hit=el.querySelector('.hit'),orbit=new OrbitControls(cam,null);
  Object.assign(orbit,orbitOpts);
  V[s]={s,el,hit,cam,orbit,tags:el.querySelector('.tags'),bg:new THREE.Color(LOOK[s].bg),dirty:true,fly:null};orbit.addEventListener('change',()=>V[s].dirty=true)}

/* ---------- Состояние ---------- */
let solo=null,mode='top',k3=0,ep=0,epAnim=null,kAnim=null;
const lerp=(a,b,t)=>a+(b-a)*t,ease=t=>t<.5?4*t*t*t:1-(-2*t+2)**3/2,pos=p=>[p.x+p.d[0]*ep,p.z+p.d[1]*ep];
const live=()=>Object.values(V).filter(v=>!solo||v.s===solo),size=v=>[v.el.clientWidth||1,v.el.clientHeight||1];
const tall=v=>{const[w,h]=size(v);return w<h*1.1},figK=v=>LOOK[v.s].fig*(tall(v)?1.45:1); // в узкой колонке фигурки крупнее
function ballAt(){const a=pos(passer),b=pos(link),c=pos(runner),near=(q,s)=>[q[0]+s*1.5,q[1]-1.5];
  const A=near(a,1),L=near(b,1),C=near(c,-1),seg=(p,q,u)=>[lerp(p[0],q[0],u),lerp(p[1],q[1],u)];
  return ep<.08?A:ep<.34?seg(A,L,(ep-.08)/.26):ep<.46?L:ep<.9?seg(L,C,(ep-.46)/.44):C}
function place(){const b=ballAt(),run=!!epAnim&&ep>0&&ep<1;
  P.forEach((p,i)=>U.pl.value[i].set(...pos(p),p.t));
  for(const v of live()){const s=v.s,F=figK(v),big=F/LOOK[s].fig,mk=s==='maket',wide=mk?1.12:1;
    for(const p of P){const[x,z]=pos(p),q=p.look[s];q.g.position.set(x,0,z);
      const r=lerp(2.25,(mk?1.3:1.05)*big,k3);q.disc.scale.set(r,mk?lerp(1.7,1.9,k3):lerp(1.3,.35,k3),r);
      q.fig.visible=k3>.02;const up=k3<1?k3*(1+.6*Math.sin(k3*Math.PI)*(1-k3)):1,w=F*lerp(.7,1,k3)*wide;q.fig.scale.set(w,F*Math.max(.01,up),w);q.fig.position.y=mk?.55*k3:0;
      const go=run&&Math.hypot(...p.d)>4;q.fig.rotation.y=go?Math.atan2(p.d[0],p.d[1]):Math.atan2(b[0]-x,b[1]-z);pose(q.fig,go,go?ep*Math.hypot(...p.d)*.62+p.n:p.n)}
    const br=lerp(.85,mk?.6:s==='match'?.34:.45,k3);balls[s].scale.setScalar(br);balls[s].position.set(b[0],br+(mk?.25:0),b[1]);
    arrows[s].visible=!run;v.shadow=v.dirty=true}
}

/* ---------- Камера ---------- */
const tmp=new THREE.Vector3(),probe=new THREE.PerspectiveCamera();
const dirOf=(az,el)=>new THREE.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));
// Подбирает расстояние и центр так, чтобы нужный кусок поля встал в рамку панели
function fit(v,o,pts,pad){const[w,h]=size(v),d=dirOf(o.az,o.el),t=new THREE.Vector3();for(const p of pts)t.add(new THREE.Vector3(p[0],0,p[1]));t.divideScalar(pts.length);
  probe.fov=o.fov;probe.aspect=w/h;probe.updateProjectionMatrix();let D=200;
  for(let n=0;n<16;n++){probe.position.copy(t).addScaledVector(d,D);probe.lookAt(t);probe.updateMatrixWorld();let a=1e9,b=-1e9,c=1e9,e=-1e9;
    for(const p of pts){tmp.set(p[0],0,p[1]).project(probe);const x=(tmp.x+1)*w/2,y=(1-tmp.y)*h/2;a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);e=Math.max(e,y)}
    const W=w-pad[1]-pad[3],H=h-pad[0]-pad[2],k=Math.max((b-a)/W,(e-c)/H),px=2*D*Math.tan(o.fov*Math.PI/360)/h;
    const dx=((a+b)/2-(pad[3]+W/2))*px,dy=((c+e)/2-(pad[0]+H/2))*px;
    t.addScaledVector(new THREE.Vector3(Math.cos(o.az),0,-Math.sin(o.az)),dx).addScaledVector(new THREE.Vector3(-Math.sin(o.az),0,-Math.cos(o.az)),-dy/Math.max(.25,Math.sin(o.el)));D*=1+(k-1)*.8}
  return{...o,D,t}}
const SLAB=[[-39,-58],[39,-58],[39,58],[-39,58]];
function preset(v){const T=tall(v),L=LOOK[v.s];
  if(mode==='top')return fit(v,{az:0,el:1.2,fov:26},SLAB,T?[104,14,26,14]:[20,20,20,20]);
  const c={...L.cam};if(T){c.az*=v.s==='match'?.36:.55;c.el=.78}return fit(v,c,T?SLAB:L.box,T?[110,-6,30,-6]:v.s==='maket'?[50,40,50,40]:[110,30,60,30])}
function camNow(v){const d=v.cam.position.clone().sub(v.orbit.target),D=d.length();return{az:Math.atan2(d.x,d.z),el:Math.asin(d.y/D),fov:v.cam.fov,D,t:v.orbit.target.clone()}}
function setCam(v,c){v.cam.position.copy(c.t).addScaledVector(dirOf(c.az,c.el),c.D);v.orbit.target.copy(c.t);if(v.cam.fov!==c.fov){v.cam.fov=c.fov;v.cam.updateProjectionMatrix()}v.cam.lookAt(c.t);v.dirty=true}
// На телефоне в общем списке палец листает, а не крутит поле
const touchList=()=>!solo&&matchMedia('(max-width:860px)').matches;
const orbits=()=>{for(const v of Object.values(V))v.orbit.enabled=mode==='3d'&&!kAnim&&!touchList()&&(!solo||v.s===solo)};
function go(ms){const k=mode==='3d'?1:0;for(const v of live()){const[w,h]=size(v);v.cam.aspect=w/h;v.cam.updateProjectionMatrix();const to=preset(v);if(calm||!ms){v.fly=null;setCam(v,to)}else v.fly={a:camNow(v),b:to}}
  if(calm||!ms){k3=k;kAnim=null;place()}else kAnim={s:performance.now(),ms,a:k3,b:k};orbits()}

/* ---------- Управление ---------- */
const press=(e,on)=>e.setAttribute('aria-pressed',on);
function ui(){document.body.classList.toggle('solo',!!solo);for(const v of Object.values(V))v.el.classList.toggle('off',!!solo&&v.s!==solo);
  $('title').hidden=!!solo;$('back').hidden=!solo;press($('v-top'),mode==='top');press($('v-3d'),mode==='3d');$('play').textContent=epAnim?'Идёт эпизод':ep?'В начало':'Показать эпизод'}
const save=()=>{try{history.replaceState(null,'','#'+(solo||'all')+(mode==='3d'?'-3d':''))}catch{}};
function open(s){solo=s;ui();go(0);save()}
function setMode(m){if(m===mode)return;mode=m;ui();go(1300);save()}
function route(){const m=/^#(all|maket|match|night)(-3d)?$/.exec(location.hash);solo=m&&m[1]!=='all'?m[1]:null;mode=m?.[2]?'3d':'top';ui();go(0)}
$('back').onclick=()=>open(null);$('v-top').onclick=()=>setMode('top');$('v-3d').onclick=()=>setMode('3d');
$('play').onclick=()=>{if(epAnim)return;if(ep||calm){ep=ep?0:1;place();ui();return}epAnim={s:performance.now()};ui()};
$('reset').onclick=()=>{epAnim=null;ep=0;for(const p of P)[p.x,p.z]=p.home;drawArrows();place();ui()};
for(const v of Object.values(V)){const el=v.hit,ray=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),0),m=new THREE.Vector2(),at=new THREE.Vector3();let drag=null;
  const xy=e=>{const r=el.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
  const find=e=>{const[w,h]=size(v),[x,y]=xy(e);let best=null,bd=1e9;for(const p of P){const[a,b]=pos(p);const px=h/(2*Math.tan(v.cam.fov*Math.PI/360)*v.cam.position.distanceTo(tmp.set(a,0,b)));
      tmp.set(a,figK(v)*k3,b).project(v.cam);const d=Math.hypot((tmp.x+1)*w/2-x,((1-tmp.y)*h/2-y)*lerp(1,.6,k3));if(d<Math.max(14,px*2.3)&&d<bd){bd=d;best=p}}return best};
  const ground=e=>{const[w,h]=size(v),[x,y]=xy(e);m.set(x/w*2-1,1-y/h*2);ray.setFromCamera(m,v.cam);return ray.ray.intersectPlane(plane,at)};
  el.addEventListener('pointerdown',e=>{if(!e.isPrimary||kAnim||epAnim||touchList())return;const p=find(e),g=p&&ground(e);if(!g)return;e.stopImmediatePropagation();const[a,b]=pos(p);drag={p,ox:a-g.x,oz:b-g.z};el.setPointerCapture(e.pointerId);el.style.cursor='grabbing'});
  el.addEventListener('pointermove',e=>{if(drag){e.stopImmediatePropagation();const g=ground(e);if(!g)return;const p=drag.p,c=(n,l)=>Math.max(-l,Math.min(l,n));p.x=c(g.x+drag.ox,36)-p.d[0]*ep;p.z=c(g.z+drag.oz,55)-p.d[1]*ep;drawArrows();place()}
    else if(e.pointerType==='mouse'&&!e.buttons)el.style.cursor=find(e)?'grab':mode==='3d'?'move':'default'});
  for(const n of['pointerup','pointercancel'])el.addEventListener(n,()=>{drag=null;el.style.cursor=''});
  v.orbit.connect(el);el.style.touchAction=''} // после своих обработчиков, чтобы фишка перехватывала нажатие раньше камеры

/* ---------- Кадр ---------- */
function tags(v){const[w,h]=size(v),put=[],three=k3>.5,nums=v.s==='night'&&three;
  const a=P.map(p=>{const e=p.tags[v.s],[x,z]=pos(p);e.style.display=p.t===0||nums?'':'none';if(p.t&&!nums)return null;e.firstChild.style.display=nums?'':'none';
    if(three)tmp.set(x,figK(v)*2.02+.6,z);else tmp.set(x,0,z+2.7);tmp.project(v.cam);if(tmp.z>1){e.style.display='none';return null}return{e,x:(tmp.x+1)*w/2,y:(1-tmp.y)*h/2+(three?0:3),w:(p.name.length+(nums?2:0))*8}}).filter(Boolean).sort((a,b)=>b.y-a.y);
  for(const i of a){if(three)for(let n=0;n<5;n++){const c=put.find(o=>Math.abs(o.x-i.x)<(o.w+i.w)/2&&Math.abs(o.y-i.y)<15);if(!c)break;i.y=c.y-15.5}put.push(i);
    i.e.style.transform=`translate(${i.x.toFixed(1)}px,${i.y.toFixed(1)}px) translate(-50%,${three?-100:0}%)`}}
let full=true;
function draw(v,H){const r=v.el.getBoundingClientRect();if(r.bottom<0||r.top>H||!r.width)return;
  for(const s in G3)G3[s].visible=s===v.s;scene.background=v.bg;R.toneMappingExposure=LOOK[v.s].exp;if(v.shadow){v.shadow=false;R.shadowMap.needsUpdate=true}
  const az=Math.atan2(v.cam.position.x-v.orbit.target.x,v.cam.position.z-v.orbit.target.z);
  // Трибуна со стороны камеры не должна закрывать поле
  for(const a of stands){const q=a.position;a.visible=k3>.3&&(q.x*Math.sin(az)+q.z*Math.cos(az))/Math.hypot(q.x,q.z)<.3}
 for(const p of P)p.look[v.s].disc.rotation.y=az;
  R.setViewport(r.left,H-r.bottom,r.width,r.height);R.setScissor(r.left,H-r.bottom,r.width,r.height);v.cam.updateMatrixWorld();R.render(scene,v.cam);tags(v)}
function frame(now){
  if(kAnim){const c=kAnim,u=Math.min(1,Math.max(0,(now-c.s)/c.ms)),e=ease(u);k3=lerp(c.a,c.b,e);
    for(const v of live())if(v.fly){const{a,b}=v.fly;setCam(v,{az:lerp(a.az,b.az,e),el:lerp(a.el,b.el,e),fov:lerp(a.fov,b.fov,e),D:lerp(a.D,b.D,e),t:a.t.clone().lerp(b.t,e)})}
    place();if(u>=1){kAnim=null;orbits()}}
  else for(const v of live())if(v.orbit.enabled)v.orbit.update();
  if(epAnim){const u=Math.min(1,Math.max(0,(now-epAnim.s)/4600));ep=u;if(u>=1)epAnim=null;place();if(!epAnim)ui()}
  const list=live(),H=innerHeight;
  if(full){R.setScissorTest(false);R.setClearColor('#f7faf5');R.clear();R.setScissorTest(true)}
  for(const v of list)if(full||v.dirty){v.dirty=false;draw(v,H)}
  full=false}
async function start(){try{await Promise.race([Promise.all([document.fonts.load('800 20px Onest'),document.fonts.load('700 14px Onest','Я')]),new Promise(r=>setTimeout(r,2500))])}catch{}
  build();drawArrows();const fitAll=()=>{R.setSize(innerWidth,innerHeight,false);full=true;go(0)};
  route();fitAll();const ro=new ResizeObserver(fitAll);ro.observe($('panels'));$('panels').addEventListener('scroll',()=>full=true,{passive:true});
  addEventListener('hashchange',route);R.setAnimationLoop(frame);window.sceneReady=true;document.body.classList.add('ready')}
start().catch(e=>{console.error(e);$('msg').textContent='3D не запустилось. Обнови страницу.'});
