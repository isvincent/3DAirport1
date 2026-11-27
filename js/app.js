/* =====================================================================
 * app.js — 福爾摩沙國際機場 3D 互動場景（主程式）
 * 相依：three.js r128、OrbitControls、Tone.js、tts.js（window.Speech）
 * 段落：場景與燈光 → 跑道 → 飛機 → 航廈 → 車輛 → 人物
 *       → v2 互動物件 → v3 入境／捷運／貨運 → v4 塔台無線電等
 *       → HUD／音效／工具列 → v5 遠端機位、除冰、無人機、氣象站、
 *         太陽能車棚、觀景公園、LED 地球儀、語音導覽
 *       → v6 機場旅館、停車場柵欄、計程車、ILS、油庫、ASR 雷達、
 *         跑道清掃車、特技飛行表演
 *       → v7 駕駛體驗、X 光挑戰、拍照、雪與霧、風力發電、消防演練、星空、煙火
 *       → v8 天空廣場：美食街（8 攤、點餐叫號、集點）＋遊樂區（夾娃娃、投籃、打地鼠、木馬、碰碰車、鋼琴、小火車）
 *       → v9 航空科學館、飛行體驗、塔式吊車、探空氣球、黃金小飛機尋寶、雨後彩虹 → 主迴圈
 * ===================================================================== */
{
const $=s=>document.querySelector(s);
const rnd=(a,b)=>a+Math.random()*(b-a), pickR=a=>a[Math.floor(Math.random()*a.length)];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
if(typeof THREE==='undefined'){ $('#load').textContent='3D 引擎載入失敗，請檢查網路後重新整理。'; throw new Error('no three'); }
$('#load').textContent='準備就緒';

/* ---------- renderer / scene ---------- */
const canvas=$('#c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.setSize(innerWidth,innerHeight,false);
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();
const DAY={bg:0x9fd0ee,fog:0xb9dcef}, NIGHT={bg:0x08111f,fog:0x0b1628};
scene.background=new THREE.Color(DAY.bg); scene.fog=new THREE.Fog(DAY.fog,600,1900);
const camera=new THREE.PerspectiveCamera(50,innerWidth/innerHeight,0.3,5000);
camera.position.set(230,170,-330);
const controls=new THREE.OrbitControls(camera,canvas);
controls.target.set(0,0,-20); controls.enableDamping=true; controls.dampingFactor=0.08;
controls.maxPolarAngle=Math.PI*0.495; controls.minDistance=4; controls.maxDistance=1100;
controls.touches={ONE:THREE.TOUCH.ROTATE,TWO:THREE.TOUCH.DOLLY_PAN};
controls.update();

const hemi=new THREE.HemisphereLight(0xe2f2ff,0x5d6b4c,0.8); scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff0d8,1.15); sun.position.set(-220,320,-160);
sun.castShadow=true; sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-240,right:240,top:240,bottom:-240,near:20,far:900}); sun.shadow.bias=-0.0006;
scene.add(sun);
/* 畫質：自動／高／中／省電（RWD：手機自動降低像素比與陰影解析度） */
const isTouch=matchMedia('(pointer:coarse)').matches;
const QUALS=['auto','high','medium','low'],QN={auto:'自動',high:'高',medium:'中',low:'省電'};
let qual='auto';try{qual=localStorage.getItem('airport3d.qual')||'auto';}catch(e){}
function applyQual(){const q=qual==='auto'?((isTouch||Math.min(innerWidth,innerHeight)<700)?'medium':'high'):qual;
 renderer.setPixelRatio(q==='high'?Math.min(devicePixelRatio,2):q==='medium'?Math.min(devicePixelRatio,1.5):1);
 renderer.setSize(innerWidth,innerHeight,false);
 const ms=q==='high'?2048:1024;if(sun.shadow.mapSize.x!==ms){sun.shadow.mapSize.set(ms,ms);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}}
 sun.castShadow=q!=='low';const b=document.getElementById('bQual');if(b)b.textContent='畫質：'+QN[qual];}
applyQual();
const nightLights=[];
[[-40,30,40],[40,30,40],[0,40,-20],[-55,25,-10],[55,25,-10]].forEach(p=>{const l=new THREE.PointLight(0xffe2b0,0,160,1.6);l.position.set(...p);scene.add(l);nightLights.push(l);});

/* ---------- helpers ---------- */
const matCache={};
function M(c,o={}){const k=c+JSON.stringify(o); if(!o.unique&&matCache[k])return matCache[k]; const p=Object.assign({color:c,roughness:.75,metalness:.08},o); delete p.unique; const m=new THREE.MeshStandardMaterial(p); if(!o.unique)matCache[k]=m; return m;}
function B(c){return new THREE.MeshBasicMaterial({color:c});}
function add(geo,mat,x,y,z,parent=scene,shadow=true){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=shadow;m.receiveShadow=true;parent.add(m);return m;}
function box(w,h,d,mat,x,y,z,p,s){return add(new THREE.BoxGeometry(w,h,d),mat,x,y,z,p,s);}
function cyl(rt,rb,h,mat,x,y,z,p,seg=16,s){return add(new THREE.CylinderGeometry(rt,rb,h,seg),mat,x,y,z,p,s);}
function canvasTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');const t=new THREE.CanvasTexture(c);t.anisotropy=4;const o={c,x,t,redraw(){draw(x,w,h);t.needsUpdate=true;}};o.redraw();return o;}
function screen(tex,w,h,x,y,z,ry,parent=scene){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex.t,toneMapped:false}));m.position.set(x,y,z);m.rotation.y=ry||0;parent.add(m);return m;}
const pickables=[];
function pick(obj,info){obj.userData.info=info;pickables.push(obj);return obj;}
const FONT='"Noto Sans TC","Microsoft JhengHei","PingFang TC","Heiti TC",sans-serif';
const hitMat=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false});

/* ---------- ground, runway, taxiway, apron ---------- */
const ground=add(new THREE.PlaneGeometry(4000,4000),M(0x6f9258),0,0,0,scene,false); ground.rotation.x=-Math.PI/2;
const apron=add(new THREE.PlaneGeometry(400,100),M(0x9ea3a8),0,0.03,-28,scene,false); apron.rotation.x=-Math.PI/2;
const asphalt=M(0x2b2e33,{roughness:.9});
const rwy=add(new THREE.PlaneGeometry(470,32),asphalt,0,0.05,-120,scene,false); rwy.rotation.x=-Math.PI/2;
const twy=add(new THREE.PlaneGeometry(420,14),M(0x3a3d42),-10,0.045,-85,scene,false); twy.rotation.x=-Math.PI/2;
[[150,-100,14,32],[-205,-100,14,32],[-60,-75,14,22],[60,-75,14,22]].forEach(([x,z,w,d])=>{const m=add(new THREE.PlaneGeometry(w,d),M(0x3a3d42),x,0.046,z,scene,false);m.rotation.x=-Math.PI/2;});
const white=B(0xf2f2f2), yellow=B(0xf2c400);
const markG=new THREE.BoxGeometry(1,0.02,1);
function mark(mat,x,z,w,d){const m=new THREE.Mesh(markG,mat);m.scale.set(w,1,d);m.position.set(x,0.07,z);scene.add(m);return m;}
for(let x=-200;x<=200;x+=14)mark(white,x,-120,7,0.7);
for(let i=0;i<8;i++){const z=-133+i*3.7+(i>3?3.6:0);mark(white,-226,z,12,1.3);mark(white,226,z,12,1.3);}
mark(white,0,-104.6,470,0.5);mark(white,0,-135.4,470,0.5);
for(let x=-200;x<=200;x+=6)mark(yellow,x,-85,3.5,0.3);
[-55,0,55].forEach(x=>{mark(yellow,x,-14,0.35,52);mark(yellow,x,-58,0.35,32);});
mark(yellow,0,-42,330,0.35);
function rwyNum(txt,x,rz){const t=canvasTex(256,180,(c,w,h)=>{c.clearRect(0,0,w,h);c.fillStyle='#f2f2f2';c.font='900 150px '+FONT;c.textAlign='center';c.textBaseline='middle';c.fillText(txt,w/2,h/2+8);});const m=new THREE.Mesh(new THREE.PlaneGeometry(14,10),new THREE.MeshBasicMaterial({map:t.t,transparent:true}));m.rotation.set(-Math.PI/2,0,rz);m.position.set(x,0.08,-120);scene.add(m);}
rwyNum('09',-205,-Math.PI/2); rwyNum('27',205,Math.PI/2);

/* runway, taxiway & approach lights */
const lightGeo=new THREE.SphereGeometry(0.45,8,6);
const edgeMat=new THREE.MeshBasicMaterial({color:0xdddddd}), blueMat=new THREE.MeshBasicMaterial({color:0x3d7bff}), greenMat=new THREE.MeshBasicMaterial({color:0x33ff88}), redMat=new THREE.MeshBasicMaterial({color:0xff3b30});
for(let x=-232;x<=232;x+=16){[ -136, -104].forEach(z=>{const l=new THREE.Mesh(lightGeo,edgeMat);l.position.set(x,0.4,z);scene.add(l);});}
for(let z=-135;z<=-105;z+=3){const a=new THREE.Mesh(lightGeo,greenMat);a.position.set(-236,0.4,z);scene.add(a);const b=new THREE.Mesh(lightGeo,redMat);b.position.set(236,0.4,z);scene.add(b);}
for(let x=-210;x<=200;x+=12){[-92.5,-77.5].forEach(z=>{const l=new THREE.Mesh(lightGeo,blueMat);l.position.set(x,0.4,z);scene.add(l);});}
const approach=[];
for(let i=0;i<12;i++){const m=new THREE.MeshBasicMaterial({color:0x666666});const l=new THREE.Mesh(new THREE.SphereGeometry(0.8,8,6),m);l.position.set(-250-i*12,1.2,-120);scene.add(l);cyl(0.15,0.15,1.2,M(0x777777),-250-i*12,0.6,-120,scene,6,false);approach.push(m);}
const papi=[];for(let i=0;i<4;i++){const m=new THREE.MeshBasicMaterial({color:i<2?0xffffff:0xff3030});const l=new THREE.Mesh(new THREE.BoxGeometry(1.2,0.8,1.2),m);l.position.set(-180,0.5,-142-i*2.4);scene.add(l);papi.push(m);}

/* ---------- windsock ---------- */
const sock=new THREE.Group(); sock.position.set(-170,0,-150); scene.add(sock);
cyl(0.2,0.25,9,M(0xdddddd),0,4.5,0,sock,8);
const sockPivot=new THREE.Group(); sockPivot.position.y=8.6; sock.add(sockPivot);
const sockCone=new THREE.Mesh(new THREE.CylinderGeometry(0.7,0.35,4.5,14,1,true),M(0xff6a1a,{side:THREE.DoubleSide}));
sockCone.rotation.z=-Math.PI/2; sockCone.position.x=2.25; sockPivot.add(sockCone);
pick(sock,{kind:'sock'});
add(new THREE.BoxGeometry(2,10,2),hitMat,0,5,0,sock,false);

/* ---------- airplanes ---------- */
const spinners=[], strobes=[];
function makePlane(stripe,tail,scale=1,name=''){
 const g=new THREE.Group(); g.rotation.order='YXZ';
 const wht=M(0xf6f8fa,{metalness:.25,roughness:.38});
 const L=36;
 const fus=cyl(2.2,2.2,L,wht,0,4.6,0,g,22); fus.rotation.z=Math.PI/2;
 const nose=add(new THREE.SphereGeometry(2.2,22,14),wht,L/2,4.6,0,g); nose.scale.set(1.7,1,1);
 const cock=box(1.6,0.7,3.3,M(0x1a2633,{metalness:.6,roughness:.2}),L/2+1.8,5.6,0,g); cock.rotation.z=-0.35;g.userData.nose=nose;g.userData.cock=cock;
 const tc=cyl(2.2,0.5,9,wht,-L/2-4.4,5.2,0,g,22); tc.rotation.z=-Math.PI/2+0.08;
 box(L,0.55,4.5,M(stripe),0,3.9,0,g);
 box(L-8,0.42,4.47,M(0x1c2a38),1,5.35,0,g);
 const wingM=M(0xdfe3e8,{metalness:.3,roughness:.45});
 [[1,-0.42],[-1,0.42]].forEach(([s,r])=>{const w=box(6.5,0.5,17,wingM,0,3.5,s*9.5,g);w.rotation.y=r;
   const tip=box(1.6,2.2,0.3,M(tail),-3.6,4.4,s*18,g);tip.rotation.z=0.3;
   const eng=cyl(1.15,1.0,4.8,M(0xe9edf1,{metalness:.4,roughness:.35}),3.2,2.4,s*7,g,18);eng.rotation.z=Math.PI/2;
   box(1.6,1.1,0.4,wingM,3.2,3.2,s*7,g);
   const sp=new THREE.Group();sp.position.set(5.65,2.4,s*7);g.add(sp);
   const disc=add(new THREE.CylinderGeometry(0.98,0.98,0.1,18),M(0x2a2f36,{metalness:.7}),0,0,0,sp,false);disc.rotation.z=Math.PI/2;
   for(let i=0;i<6;i++){const bl=box(0.12,1.8,0.25,M(0x9aa3ad,{metalness:.8}),0.05,0,0,sp,false);bl.rotation.x=i*Math.PI/6;}
   spinners.push(sp);
   const nl=add(new THREE.SphereGeometry(0.3,8,6),B(s>0?0x22ff66:0xff2222),-4,3.7,s*18.3,g,false);
 });
 const fin=box(7,8,0.45,M(tail),-L/2-3,9.6,0,g); fin.rotation.z=0.5;
 box(4.6,0.35,13,wingM,-L/2-4.5,5.6,0,g);
 const st=add(new THREE.SphereGeometry(0.35,8,6),new THREE.MeshBasicMaterial({color:0xffffff}),-L/2-8.4,5.4,0,g,false); strobes.push(st);
 const gear=new THREE.Group(); g.add(gear);
 const wM=M(0x222222);
 [[13,0],[-1,2.6],[-1,-2.6]].forEach(([x,z])=>{cyl(0.15,0.15,2.6,M(0xaaaaaa),x,1.9,z,gear,6);const wh=cyl(0.8,0.8,0.7,wM,x,0.8,z,gear,14);wh.rotation.x=Math.PI/2;});
 g.userData.gear=gear;
 const hit=box(L+16,10,36,hitMat,0,5,0,g,false);
 g.scale.setScalar(scale); scene.add(g); return g;
}
const planeA=makePlane(0x0a7d6b,0x0a7d6b); planeA.position.set(-55,0,-10); planeA.rotation.y=-Math.PI/2;
const planeB=makePlane(0x1e4fd8,0x1e4fd8); planeB.position.set(55,0,-10); planeB.rotation.y=-Math.PI/2;
const mover=makePlane(0x0a7d6b,0xd94a2b);
const holder=makePlane(0x1e4fd8,0x1e4fd8,0.9);
const flightA={no:'FA 101',to:'東京 成田',type:'A330-300',gate:'A1',board:42,fuel:78};
const flightB={no:'BL 330',to:'新加坡',type:'A321neo',gate:'A3',board:12,fuel:55};
pick(planeA,{kind:'parked',f:flightA}); pick(planeB,{kind:'parked',f:flightB});
pick(mover,{kind:'mover'}); pick(holder,{kind:'holder'});

/* ---------- terminal ---------- */
const term=new THREE.Group(); scene.add(term);
const concrete=M(0xcfd3d7), stone=M(0xe0dcd3,{roughness:.6}), dark=M(0x2c3e50), steel=M(0x8e99a4,{metalness:.6,roughness:.35});
const glass=new THREE.MeshStandardMaterial({color:0x9fd6ff,transparent:true,opacity:.22,metalness:.7,roughness:.08,depthWrite:false,side:THREE.DoubleSide});
box(172,0.4,46,stone,0,0.2,40,term);
box(172,14,0.3,glass,0,7.4,18,term,false);
box(172,14,0.3,glass,0,7.4,62,term,false);
box(1,14,44,concrete,-85.5,7.4,40,term); box(1,14,44,concrete,85.5,7.4,40,term);
for(let x=-84;x<=84;x+=8){box(0.35,14,0.5,steel,x,7.4,18,term);box(0.35,14,0.5,steel,x,7.4,62,term);}
box(172,0.4,0.6,steel,0,7.4,18,term); box(172,0.6,0.8,steel,0,14.3,18,term); box(172,0.6,0.8,steel,0,14.3,62,term);
const roof=new THREE.Group(); term.add(roof);
{const rs=new THREE.Shape(),D=25,N=24,R=5;
 for(let i=0;i<=N;i++){const u=-D+i*2*D/N,y=R*Math.cos(u/D*Math.PI/2);i?rs.lineTo(u,y):rs.moveTo(u,y);}
 for(let i=N;i>=0;i--){const u=-D+i*2*D/N;rs.lineTo(u,R*Math.cos(u/D*Math.PI/2)+0.9);}
 const geo=new THREE.ExtrudeGeometry(rs,{depth:180,bevelEnabled:false}); geo.translate(0,0,-90); geo.rotateY(Math.PI/2);
 add(geo,M(0xf0f2f4,{side:THREE.DoubleSide,roughness:.5}),0,14.6,40,roof);
 for(let x=-80;x<=80;x+=16){const s=box(0.5,0.5,44,steel,x,14.5,40,roof,false);}
}
const ceilStrip=new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xfff3d6,emissiveIntensity:.4});
for(let z=24;z<=56;z+=8)box(150,0.25,0.6,ceilStrip,0,13.2,z,roof,false);
const signT=canvasTex(1024,128,(c,w,h)=>{c.fillStyle='#14324a';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 64px '+FONT;c.textBaseline='middle';c.fillText('福爾摩沙國際機場',30,h/2);c.fillStyle='#ffd24a';c.font='700 40px '+FONT;c.textAlign='right';c.fillText('FORMOSA INTERNATIONAL AIRPORT',w-30,h/2+2);});
screen(signT,64,8,0,17.6,17.4,Math.PI,roof);
const signT2=canvasTex(512,128,(c,w,h)=>{c.fillStyle='#14324a';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 60px '+FONT;c.textBaseline='middle';c.fillText('出境 Departures',30,h/2);});
screen(signT2,24,6,-30,16.5,62.6,0);
const signT3=canvasTex(512,128,(c,w,h)=>{c.fillStyle='#14324a';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 60px '+FONT;c.textBaseline='middle';c.fillText('入境 Arrivals',30,h/2);});
screen(signT3,24,6,40,16.5,62.6,0);
pick(term,{kind:'term'});
const FL=0.4; // floor top

/* FIDS data */
const flights=[
 {no:'FA 101',to:'東京 成田',t:'17:05',g:'A1',s:2},{no:'BL 330',to:'新加坡',t:'17:20',g:'A3',s:1},
 {no:'FA 215',to:'香港',t:'17:45',g:'A2',s:1},{no:'FA 087',to:'洛杉磯',t:'18:10',g:'B5',s:5},
 {no:'BL 502',to:'首爾 仁川',t:'18:25',g:'B2',s:0},{no:'FA 019',to:'阿姆斯特丹',t:'18:40',g:'C1',s:0},
 {no:'BL 618',to:'曼谷',t:'19:05',g:'C3',s:0},{no:'FA 733',to:'雪梨',t:'19:30',g:'B1',s:1},{no:'BL 168',to:'沖繩 那霸',t:'19:50',g:'R1',s:2}];
const ST=['報到中','準時','登機中','最後登機','已起飛','延誤'];
const STC=['#cfd8e0','#3ddc84','#5fd3ff','#ffd24a','#7f8a94','#ff6f59'];
function nowStr(sec){const d=new Date();const p=n=>String(n).padStart(2,'0');return p(d.getHours())+':'+p(d.getMinutes())+(sec?':'+p(d.getSeconds()):'');}
function drawFids(c,w,h){c.fillStyle='#07090c';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 44px '+FONT;c.textBaseline='middle';c.fillText('出境 DEPARTURES',24,38);c.textAlign='right';c.fillText(nowStr(true),w-24,38);c.textAlign='left';
 c.fillStyle='#8b96a0';c.font='500 22px '+FONT;['航班','目的地','時間','登機門','狀態'].forEach((s,i)=>c.fillText(s,[24,200,560,690,820][i],86));
 flights.forEach((f,i)=>{const y=122+i*44;c.fillStyle=i%2?'#0d1116':'#12171d';c.fillRect(12,y-20,w-24,40);c.font='700 30px '+FONT;c.fillStyle='#ffd24a';c.fillText(f.no,24,y);c.fillStyle='#f4f6f8';c.fillText(f.to,200,y);c.fillText(f.t,560,y);c.fillText(f.g,700,y);c.fillStyle=STC[f.s];c.fillText(ST[f.s],820,y);});}
const fidsTex=canvasTex(1024,520,drawFids);
const fids=new THREE.Group(); fids.position.set(0,0,46); term.add(fids);
box(17,8,0.6,dark,0,8,0,fids); screen(fidsTex,16,7.6,0,8,-0.32,Math.PI,fids); screen(fidsTex,16,7.6,0,8,0.32,0,fids);
cyl(0.25,0.25,4,steel,-6,2.2,0,fids,8); cyl(0.25,0.25,4,steel,6,2.2,0,fids,8);
pick(fids,{kind:'fids'});

/* check-in counters */
const counters=[];
for(let i=0;i<6;i++){
 const x=-72+i*11, g=new THREE.Group(); g.position.set(x,FL,55); term.add(g);
 box(6.5,1.15,1.6,M(0x2f4858),0,0.58,0,g); box(6.7,0.1,1.8,M(0xe9e4da),0,1.2,0,g);
 box(2.4,0.6,1.2,M(0x404a52),3.8,0.3,0,g); // scale
 const air=i<3?['福爾摩沙航空','#0a7d6b','FA']:['藍鵲航空','#1e4fd8','BL'];
 const ct=canvasTex(256,128,(c,w,h)=>{c.fillStyle=air[1];c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 34px '+FONT;c.textBaseline='middle';c.fillText(air[0],14,42);c.font='700 26px '+FONT;c.fillStyle='#ffd24a';c.fillText('櫃台 '+(i+1)+'  '+air[2]+' 經濟艙',14,94);});
 cyl(0.1,0.1,2.4,steel,0,2.4,0.3,g,6); screen(ct,3.2,1.6,0,3.9,-0.15,Math.PI,g);
 for(let k=-1;k<=1;k+=2){cyl(0.06,0.06,1.0,steel,k*2,0.5,-3,g,6);}
 box(4,0.08,0.05,M(0xd63b3b),0,0.9,-3,g,false);
 pick(g,{kind:'counter',i,air});counters.push(g);
}
const beltTex=canvasTex(64,64,(c,w,h)=>{c.fillStyle='#22272d';c.fillRect(0,0,w,h);c.fillStyle='#3b434c';for(let i=0;i<4;i++)c.fillRect(0,i*16,w,6);});
beltTex.t.wrapS=beltTex.t.wrapT=THREE.RepeatWrapping;
const beltMat=new THREE.MeshStandardMaterial({map:beltTex.t,roughness:.8});
const bagBelt=box(68,0.3,1.2,beltMat,-44.5,FL+0.7,58.4,term); beltTex.t.repeat.set(1,1);
const belt2Tex=beltTex.t.clone(); belt2Tex.needsUpdate=true; belt2Tex.repeat.set(1,6);
const beltMat2=new THREE.MeshStandardMaterial({map:belt2Tex,roughness:.8});

/* security */
const secLanes=[], secBags=[], arches=[];
let beltsOn=true, bagsDone=1284;
const bagColors=[0xd64541,0x2e86de,0x10ac84,0xfeca57,0x8854d0,0x222f3e,0xff9f43,0xc8d6e5];
const bagGeo=new THREE.BoxGeometry(0.9,0.5,0.6);
[16,30].forEach((lx,li)=>{
 const g=new THREE.Group(); g.position.set(lx,FL,43); term.add(g);
 box(1.4,0.9,12,M(0x5a6570),0,0.45,0,g); const b=box(1.2,0.08,12,beltMat2,0,0.94,0,g,false);
 const xr=box(2.2,2.0,3.4,M(0xdfe6ec),0,1.0,0,g); box(1.3,1.0,3.5,M(0x1a1f25),0,1.2,0,g,false);
 const lt=add(new THREE.SphereGeometry(0.18,8,6),B(0x33ff66),1.05,2.15,-1.4,g,false);
 const mon=canvasTex(256,192,(c,w,h)=>{c.fillStyle='#03151a';c.fillRect(0,0,w,h);});
 const ms=screen(mon,1.6,1.2,-1.6,2.0,-3.5,Math.PI,g); cyl(0.05,0.05,1.4,steel,-1.6,0.7,-3.5,g,6);
 const arch=new THREE.Group(); arch.position.set(3.2,0,0); g.add(arch);
 box(0.35,2.6,0.6,M(0xbfc8d0),-0.75,1.3,0,arch); box(0.35,2.6,0.6,M(0xbfc8d0),0.75,1.3,0,arch); box(1.85,0.35,0.6,M(0xbfc8d0),0,2.75,0,arch);
 const am=new THREE.MeshBasicMaterial({color:0x444444}); const al=add(new THREE.BoxGeometry(1.2,0.12,0.62),am,0,2.97,0,arch,false);
 arches.push({x:lx+3.2,z:43,mat:am,t:0,lane:li});
 for(let k=0;k<5;k++){const m=add(bagGeo,M(pickR(bagColors)),0,1.25,6-k*2.6,g);secBags.push({m,lane:li});}
 for(let k=-1;k<=1;k+=2)box(0.6,0.12,0.4,M(0x9aa5b0),k*0.35,1.1,-7.5,g,false);
 secLanes.push({g,mon,lt}); pick(g,{kind:'security'});
});
box(0.2,1,10,M(0x555f69),24,FL+0.5,43,term);

/* gates & seating */
const gateTex=[];
[-55,0,55].forEach((gx,gi)=>{
 const g=new THREE.Group(); g.position.set(gx,FL,23); term.add(g);
 box(3.4,1.1,1.2,M(0x34495e),0,0.55,0,g); box(3.6,0.1,1.4,M(0xe9e4da),0,1.15,0,g);
 const gt=canvasTex(512,256,(c,w,h)=>{});
 gateTex.push(gt); cyl(0.08,0.08,2.5,steel,0,2.4,0.6,g,6); screen(gt,3.6,1.8,0,4.2,0.75,0,g);
 for(let r=0;r<2;r++)for(let s=-3;s<=3;s++){if(s===0)continue;const sx=s*3.2,sz=3.2+r*2.2;box(2.6,0.12,0.9,M(0x41505e),sx,0.55,sz,g);box(2.6,0.8,0.12,M(0x41505e),sx,0.95,sz+0.45,g,false);cyl(0.05,0.05,0.55,steel,sx,0.27,sz,g,5,false);}
 pick(g,{kind:'gate',gi});
});
/* cafe */
{const g=new THREE.Group(); g.position.set(-40,FL,36); term.add(g);
 box(6,1.15,2,M(0x6d4c41),0,0.58,0,g); box(6.4,0.12,2.4,M(0xf5efe6),0,1.2,0,g);
 box(7,0.3,4,M(0xc0392b),0,4,0.5,g); cyl(0.12,0.12,3.4,steel,-3.2,2.1,1.8,g,6); cyl(0.12,0.12,3.4,steel,3.2,2.1,1.8,g,6);
 const mt=canvasTex(512,256,(c,w,h)=>{c.fillStyle='#2b1d16';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 52px '+FONT;c.fillText('雲端咖啡',24,70);c.fillStyle='#f5efe6';c.font='500 30px '+FONT;['美式咖啡 90','拿鐵 120','鳳梨酥 60','珍珠奶茶 85'].forEach((s,i)=>c.fillText(s,24+(i%2)*250,140+Math.floor(i/2)*60));});
 screen(mt,4,2,0,3,-1.05,Math.PI,g);
 box(1.2,1.6,1,M(0x95a5a6,{metalness:.5}),-2,2.0,0.4,g,false);
 for(let k=0;k<4;k++){const tx=-6+k*4,tz=-4.5;cyl(0.8,0.8,0.08,M(0xf5efe6),tx,1.0,tz,g,16);cyl(0.08,0.08,1,steel,tx,0.5,tz,g,6,false);}
 pick(g,{kind:'cafe'});}
/* shops */
{const g=new THREE.Group(); g.position.set(70,FL,36); term.add(g);
 box(12,5,8,M(0xf7f1e3),0,2.5,0,g); box(10,3,0.2,glass,0,2,-4.05,g,false);
 const st=canvasTex(512,128,(c,w,h)=>{c.fillStyle='#8e2b4f';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 56px '+FONT;c.textBaseline='middle';c.fillText('免稅店 DUTY FREE',22,h/2);});
 screen(st,10,2.5,0,6.3,-4.1,Math.PI,g);
 for(let k=0;k<4;k++)box(1.6,1.6,1,M(pickR([0xe74c3c,0x3498db,0xf1c40f,0x9b59b6])),-4.5+k*3,0.8,-2.5,g);
 pick(g,{kind:'shop'});}
/* plants */
for(let x=-78;x<=78;x+=26){[[x,30],[x+13,49]].forEach(([px,pz])=>{cyl(0.7,0.5,1,M(0xb5651d),px,FL+0.5,pz,term,10);add(new THREE.SphereGeometry(1.3,10,8),M(0x2f7d32),px,FL+2,pz,term);});}

/* baggage carousel */
let carouselOn=true;
const carousel=new THREE.Group(); carousel.position.set(55,FL,48); term.add(carousel);
cyl(7.2,7.4,0.8,M(0x6c7a86,{metalness:.5}),0,0.4,0,carousel,32);
cyl(4.8,4.8,1.4,M(0xa7b1ba,{metalness:.5}),0,0.7,0,carousel,32);
const ring=new THREE.Group(); ring.position.y=0.85; carousel.add(ring);
for(let i=0;i<30;i++){const a=i/30*Math.PI*2;const s=box(1.6,0.12,1.3,M(0x2b3138),Math.cos(a)*6,0,Math.sin(a)*6,ring,false);s.rotation.y=-a;}
for(let i=0;i<9;i++){const a=i/9*Math.PI*2+rnd(0,.3);const m=add(new THREE.BoxGeometry(1.1,0.7,0.5),M(pickR(bagColors)),Math.cos(a)*6,0.42,Math.sin(a)*6,ring);m.rotation.y=-a+rnd(-.3,.3);}
const carT=canvasTex(512,256,(c,w,h)=>{c.fillStyle='#07090c';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 46px '+FONT;c.fillText('行李轉盤 3',22,64);c.fillStyle='#f4f6f8';c.font='700 36px '+FONT;c.fillText('FA 102 自 東京',22,130);c.fillStyle='#3ddc84';c.fillText('行李提領中',22,190);});
cyl(0.12,0.12,4,steel,0,2,-8,carousel,6); screen(carT,4,2,0,4.6,-8.05,Math.PI,carousel);
pick(carousel,{kind:'carousel'});

/* ---------- jet bridges & docking displays ---------- */
const bridgeM=M(0xb7bfc6,{metalness:.4,roughness:.5});
function jetBridge(x,len){const g=new THREE.Group();g.position.set(x,0,17.8);scene.add(g);
 const tg=new THREE.BoxGeometry(3.2,3,1);tg.translate(0,0,-0.5);const tun=add(tg,bridgeM,0,5,0,g);tun.scale.z=len;
 const wg=new THREE.BoxGeometry(3.25,0.6,1);wg.translate(0,0,-0.5);const win=add(wg,M(0x22313f,{metalness:.6,roughness:.2}),0,5.6,0,g,false);win.scale.z=len;
 const end=new THREE.Group();end.position.z=-len;g.add(end);
 box(4.4,3.6,3,bridgeM,0,5,-1.4,end); box(0.8,4,0.8,M(0x55606a),0,2,1.5,end);
 [-0.8,0.8].forEach(k=>{const w=cyl(0.5,0.5,0.4,M(0x222222),k,0.5,1.5,end,12);w.rotation.z=Math.PI/2;});
 return {g,tun,win,end,len};}
const bridges=[jetBridge(-50.6,14.2),jetBridge(4,10),jetBridge(59.4,14.2)];
let bridgeMove=true;
pick(bridges[1].g,{kind:'bridge'}); pick(bridges[0].g,{kind:'bridgeFixed',f:flightA}); pick(bridges[2].g,{kind:'bridgeFixed',f:flightB});
const vdgs=[-55,0,55].map((x,i)=>{const t=canvasTex(256,128,()=>{});screen(t,4,2,x,11.5,17.5,Math.PI);return t;});

/* ---------- control tower ---------- */
const tower=new THREE.Group(); tower.position.set(130,0,-20); scene.add(tower);
cyl(4,5.5,44,concrete,0,22,0,tower,20); cyl(6.5,4,3,concrete,0,45,0,tower,20);
cyl(8,7,5.5,new THREE.MeshStandardMaterial({color:0x5ec2ff,transparent:true,opacity:.35,metalness:.8,roughness:.05,depthWrite:false}),0,49.3,0,tower,20,false);
cyl(8.6,8.6,0.8,M(0x34495e),0,52.4,0,tower,20); cyl(3,3,2,concrete,0,53.6,0,tower,14);
const dish=new THREE.Group(); dish.position.y=55; tower.add(dish);
cyl(0.3,0.3,1.6,steel,0,0.4,0,dish,8); box(6,1.6,0.3,M(0xeeeeee,{metalness:.4}),0,1.6,0.4,dish);
const beacon=new THREE.MeshBasicMaterial({color:0xff2222}); add(new THREE.SphereGeometry(0.45,10,8),beacon,0,57.2,0,tower,false);
box(10,0.6,1.2,dark,0,47.4,5.5,tower,false);
const radarCanvas=$('#radar');
const radarTex=new THREE.CanvasTexture(radarCanvas); 
const twrScr=new THREE.Mesh(new THREE.PlaneGeometry(2.4,2.4),new THREE.MeshBasicMaterial({map:radarTex,toneMapped:false}));
twrScr.position.set(0,48.6,6.1); tower.add(twrScr);
const twrScr2=twrScr.clone(); twrScr2.position.set(0,48.6,-6.1); twrScr2.rotation.y=Math.PI; tower.add(twrScr2);
let radarOn=true;
pick(tower,{kind:'tower'});

/* ---------- hangar ---------- */
const hangar=new THREE.Group(); hangar.position.set(-150,0,-20); scene.add(hangar);
box(60,20,1,M(0xb9c1c9),0,10,22,hangar); box(1,20,44,M(0xb9c1c9),-30,10,0,hangar); box(1,20,44,M(0xb9c1c9),30,10,0,hangar);
{const rg=new THREE.CylinderGeometry(22,22,61,24,1,true,0,Math.PI);rg.rotateZ(Math.PI/2);rg.rotateX(Math.PI/2);const r=add(rg,M(0x95a3b0,{side:THREE.DoubleSide,metalness:.4}),0,20,0,hangar);r.scale.y=0.35;}
box(60,0.3,44,M(0x8d949b),0,0.15,0,hangar,false);
const doorL=box(30,19,0.8,M(0xd6dde3,{metalness:.3}),-15,9.5,-22,hangar), doorR=box(30,19,0.8,M(0xd6dde3,{metalness:.3}),15,9.5,-22,hangar);
let hangarOpen=true, doorK=1;
const bizjet=makePlane(0xc9a227,0x333333,0.55); hangar.add(bizjet); bizjet.position.set(0,0,0); bizjet.rotation.y=-Math.PI/2;
pick(hangar,{kind:'hangar'});

/* ---------- apron light masts ---------- */
[[-110,-45],[-25,-45],[25,-45],[110,-45]].forEach(([x,z])=>{cyl(0.4,0.6,26,steel,x,13,z,scene,8);box(4,1,2,dark,x,26.5,z);add(new THREE.BoxGeometry(3.6,0.2,1.6),ceilStrip,x,25.9,z,scene,false);});

/* ---------- vehicles ---------- */
function makeCar(color,len=4.4,h=1.5,wid=1.9,opts={}){const g=new THREE.Group();
 box(len,h*0.55,wid,M(color,{metalness:.4,roughness:.35}),0,0.35+h*0.27,0,g);
 if(!opts.flat)box(len*0.55,h*0.45,wid*0.92,M(0x1f2a35,{metalness:.6,roughness:.15}),-len*0.05,0.35+h*0.77,0,g);
 [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([a,b])=>{const w=cyl(0.36,0.36,0.3,M(0x1a1a1a),a*len*0.32,0.36,b*wid*0.5,g,10,false);w.rotation.x=Math.PI/2;});
 scene.add(g);return g;}
/* baggage tug train */
const tug=makeCar(0xf39c12,3,1.6,1.8); const beaconT=add(new THREE.SphereGeometry(0.22,8,6),new THREE.MeshBasicMaterial({color:0xffaa00}),0,1.9,0,tug,false);
const carts=[];for(let i=0;i<3;i++){const c=new THREE.Group();scene.add(c);box(2.6,0.25,1.6,M(0x7f8c8d),0,0.6,0,c);box(2.6,1.4,0.08,M(0x95a5a6),0,1.3,0.78,c,false);box(0.08,1.4,1.6,M(0x95a5a6),1.28,1.3,0,c,false);
 for(let k=0;k<3;k++)add(new THREE.BoxGeometry(0.7,0.5,1),M(pickR(bagColors)),-0.8+k*0.8,1.0,0,c);
 [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([a,b])=>{const w=cyl(0.3,0.3,0.2,M(0x1a1a1a),a*0.9,0.3,b*0.75,c,8,false);w.rotation.x=Math.PI/2;});carts.push(c);}
pick(tug,{kind:'tug'});
/* fuel truck */
const fuel=makeCar(0xe8e8e8,8,2.4,2.5,{flat:true}); fuel.position.set(66,0,-14); fuel.rotation.y=Math.PI/2;
{const t=cyl(1.2,1.2,5.5,M(0xd0d5da,{metalness:.6,roughness:.3}),-1,2.6,0,fuel,18);t.rotation.z=Math.PI/2;box(2,2,2.3,M(0xc0392b),3,1.8,0,fuel);
 const hose=cyl(0.12,0.12,6,M(0x222222),-2,2.6,-2.5,fuel,6);hose.rotation.x=1.1;}
const fuelLight=new THREE.MeshBasicMaterial({color:0x33ff66}); add(new THREE.SphereGeometry(0.25,8,6),fuelLight,1.8,3.0,1.2,fuel,false);
pick(fuel,{kind:'fuel',f:flightB});
/* catering truck */
const cater=makeCar(0xffffff,6,1.8,2.4,{flat:true}); cater.position.set(48,0,-22); cater.rotation.y=0;
const cbox=new THREE.Group(); cater.add(cbox); box(4.5,2.6,2.5,M(0xf5f6fa),0,1.3,0,cbox); box(4.55,0.5,2.55,M(0x1e4fd8),0,2.3,0,cbox,false);
const scissor=[];for(let i=0;i<2;i++){const s=box(0.15,3,0.15,steel,0,0,i?0.9:-0.9,cater,false);scissor.push(s);}
let caterOn=true;
pick(cater,{kind:'cater'});
/* pushback tug */
const push=makeCar(0x34495e,4,1.2,2.4,{flat:true}); push.position.set(55,0,17); push.rotation.y=Math.PI/2;
pick(push,{kind:'push'});
/* follow-me car */
const follow=makeCar(0xf1c40f,4.2,1.5,1.9); const fmSign=box(2,0.8,0.1,B(0x111111),0,2.2,0,follow,false);
const fmLight=new THREE.MeshBasicMaterial({color:0xffaa00}); add(new THREE.SphereGeometry(0.25,8,6),fmLight,0,2.8,0,follow,false);
pick(follow,{kind:'followme'});
/* landside road */
const road=add(new THREE.PlaneGeometry(500,14),M(0x34373c),0,0.04,80,scene,false);road.rotation.x=-Math.PI/2;
const walk=add(new THREE.PlaneGeometry(500,6),M(0xbdb7ab),0,0.05,69,scene,false);walk.rotation.x=-Math.PI/2;
for(let x=-240;x<=240;x+=10)mark(white,x,80,5,0.3);
box(170,0.6,8,concrete,0,9,67,scene); for(let x=-80;x<=80;x+=20)cyl(0.4,0.4,9,concrete,x,4.5,70.5,scene,8);
const lot=add(new THREE.PlaneGeometry(320,40),M(0x55595e),0,0.04,112,scene,false);lot.rotation.x=-Math.PI/2;
{const N=150,bodyI=new THREE.InstancedMesh(new THREE.BoxGeometry(4.2,1,1.9),new THREE.MeshStandardMaterial({color:0xffffff,metalness:.4,roughness:.4}),N),topI=new THREE.InstancedMesh(new THREE.BoxGeometry(2.3,0.7,1.75),M(0x1f2a35,{metalness:.6,roughness:.2}),N);
 const d=new THREE.Object3D(),col=new THREE.Color();let n=0;const cc=[0xffffff,0x222222,0xc0392b,0x7f8c8d,0x2e86de,0xbdc3c7,0x1e3799];
 for(let r=0;r<4;r++)for(let k=0;k<52&&n<N;k++){if(Math.random()<.25)continue;const x=-150+k*5.8,z=97+r*10;d.position.set(x,0.85,z);d.rotation.y=Math.PI/2;d.updateMatrix();bodyI.setMatrixAt(n,d.matrix);bodyI.setColorAt(n,col.setHex(pickR(cc)));d.position.y=1.7;d.updateMatrix();topI.setMatrixAt(n,d.matrix);n++;}
 bodyI.count=topI.count=n;bodyI.castShadow=true;scene.add(bodyI,topI);}
const traffic=[];
for(let i=0;i<8;i++){const dir=i%2?1:-1;const isBus=i===3;const c=isBus?makeCar(0x16a085,12,3.4,2.6):makeCar(pickR([0xffffff,0xc0392b,0x2e86de,0x222222,0xf1c40f,0x95a5a6]));
 c.position.set(rnd(-240,240),0,dir>0?77:83);c.rotation.y=dir>0?0:Math.PI;traffic.push({c,dir,v:isBus?9:rnd(11,17),bus:isBus,taxi:false});pick(c,{kind:isBus?'bus':'car'});}
traffic[5].c.children[0].material=M(0xf1c40f,{metalness:.4,roughness:.35});traffic[5].taxi=true;

/* ---------- trees ---------- */
{const N=140,tr=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.4,0.5,3,6),M(0x6b4a2b),N),cr=new THREE.InstancedMesh(new THREE.ConeGeometry(3,8,7),M(0x2f6b3a),N);
 const d=new THREE.Object3D();for(let i=0;i<N;i++){let x,z;do{x=rnd(-700,700);z=rnd(-520,420);}while((Math.abs(x)<300&&z>-180&&z<150)||(Math.abs(x)<170&&z>=150&&z<252)||(x>232&&x<348&&z>28&&z<256));const s=rnd(.8,1.6);d.scale.setScalar(s);d.position.set(x,1.5*s,z);d.updateMatrix();tr.setMatrixAt(i,d.matrix);d.position.y=7*s;d.updateMatrix();cr.setMatrixAt(i,d.matrix);}
 tr.castShadow=cr.castShadow=true;scene.add(tr,cr);}

/* ---------- people ---------- */
const skins=[0xf1c27d,0xe0ac69,0xc68642,0x8d5524,0xffdbac];
const PG={leg:new THREE.CylinderGeometry(0.08,0.07,0.85,6),torso:new THREE.CylinderGeometry(0.2,0.17,0.66,8),head:new THREE.SphereGeometry(0.13,10,8),arm:new THREE.CylinderGeometry(0.055,0.05,0.6,6),bag:new THREE.BoxGeometry(0.36,0.5,0.22),cap:new THREE.CylinderGeometry(0.14,0.15,0.08,10),hit:new THREE.BoxGeometry(0.9,2.1,0.9)};
function limb(geo,mat,x,y,parent){const p=new THREE.Group();p.position.set(x,y,0);parent.add(p);const m=new THREE.Mesh(geo,mat);m.position.y=-geo.parameters.height/2;m.castShadow=true;p.add(m);return p;}
function makePerson(o){const g=new THREE.Group();const sk=M(pickR(skins)),sh=M(o.shirt),pa=M(o.pants||0x2c3e50);
 const legL=limb(PG.leg,pa,0.09,0.86,g),legR=limb(PG.leg,pa,-0.09,0.86,g);
 const t=new THREE.Mesh(PG.torso,sh);t.position.y=1.2;t.castShadow=true;g.add(t);
 const h=new THREE.Mesh(PG.head,sk);h.position.y=1.66;h.castShadow=true;g.add(h);
 if(o.cap){const c=new THREE.Mesh(PG.cap,M(o.cap));c.position.y=1.78;g.add(c);}
 const armL=limb(PG.arm,sh,0.26,1.48,g),armR=limb(PG.arm,sh,-0.26,1.48,g);
 if(o.vest){const v=new THREE.Mesh(new THREE.CylinderGeometry(0.21,0.18,0.4,8),M(0xd7ff2a,{emissive:0x334400}));v.position.y=1.25;g.add(v);}
 let bag=null;if(o.bag){bag=new THREE.Mesh(PG.bag,M(pickR(bagColors)));bag.position.set(0.32,0.28,-0.3);bag.castShadow=true;g.add(bag);}
 if(o.wands){[armL,armR].forEach(a=>{const w=new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,0.45,6),new THREE.MeshBasicMaterial({color:0xff5500}));w.position.y=-0.75;a.add(w);});}
 const hit=new THREE.Mesh(PG.hit,hitMat);hit.position.y=1.05;g.add(hit);
 g.scale.setScalar(1.35);return {g,legL,legR,armL,armR};}
const NAMES=['林怡君','陳志明','王小美','張家豪','Emily Carter','佐藤健','김민준','李承恩','Maria Santos','黃俊傑','吳佩珊','Lucas Martin','劉子晴','蔡明哲','Aarav Shah','周雅婷','鄭宇翔','Sophie Weber','許庭瑋','謝欣妤','Noah Kim','楊凱文','高詩涵','Olivia Brown','郭建宏','曾美玲','Ahmed Ali','邱柏宇','何佳穎','Chen Yu'];
let nameI=0;const nextName=()=>NAMES[(nameI++)%NAMES.length];
const QUOTES={
 '旅客':['第一次自己出國，有點緊張！','登機證在手機裡，應該沒問題吧？','先去買杯咖啡再登機。','行李超重 2 公斤……要重新整理了。','要去東京看楓葉！','轉機時間只有 50 分鐘，好刺激。','窗邊座位已經選好了。'],
 '機師':['今天東風 10 節，正好逆風起飛。','起飛前檢查單完成，準備推出。','雲高 3000 呎，能見度良好。'],
 '空服員':['歡迎登機，請出示您的登機證。','準備好迎接旅客了！'],
 '清潔員':['地板剛擦過，小心滑倒喔。','整潔的航廈是旅程的第一印象。'],
 '報到人員':['請出示護照，託運行李請放上磅秤。','您好，今天要飛往哪裡呢？','靠走道還是靠窗呢？'],
 '安檢員':['請將筆電與液體取出放入籃中。','請通過金屬探測門，謝謝。','隨身行李檢查完成。'],
 '登機門人員':['商務艙與需協助旅客優先登機。','本班機即將開始登機。'],
 '地勤':['行李裝載完成，準備關艙門。','輪擋已就位！','注意引擎吸入區，保持距離。'],
 '引導員':['左轉……保持……停！','雙手交叉就是「停」的意思喔。'],
 '咖啡師':['今天的拿鐵特別順口。','手沖咖啡請稍候三分鐘。'],
 '接送旅客':['我在等家人從東京回來！','計程車招呼站在哪裡呢？']};
const agents=[];
function addAgent(o){const p=makePerson(o);p.g.position.set(o.x,o.y||0,o.z);if(o.ry!==undefined)p.g.rotation.y=o.ry;scene.add(p.g);
 const a=Object.assign({},o,p,{name:o.name||nextName(),path:[],speed:rnd(1.2,1.8),wait:rnd(0,4),phase:rnd(0,6),wave:0,flight:pickR(flights),voice:o.voice||(Math.random()<.5?'male':'female')});
 pick(p.g,{kind:'person',a});agents.push(a);return a;}
const shirtC=[0xe74c3c,0x3498db,0x2ecc71,0x9b59b6,0xf39c12,0x1abc9c,0xecf0f1,0x34495e,0xe67e22,0xff6b81,0x70a1ff,0x7bed9f];
const v2=(x,z)=>({x,z});
const POI_IN=[()=>v2(rnd(-72,-18),rnd(50,52)),()=>v2(rnd(-7,7),rnd(41,44)),()=>v2(rnd(-75,75),rnd(20.5,22)),()=>v2(rnd(-44,-36),rnd(31,33)),()=>{const a=rnd(0,6.28);return v2(55+Math.cos(a)*8.6,48+Math.sin(a)*8.6);},()=>v2(rnd(62,78),rnd(29,31)),()=>v2(rnd(-80,80),rnd(28,30))];
function securityPath(a){const L=pickR(arches);a.path=[v2(L.x,50),v2(L.x,45),v2(L.x,40),v2(L.x+rnd(-4,4),33)];}
for(let i=0;i<34;i++){const p=POI_IN[i%POI_IN.length]();addAgent({role:'旅客',zone:'in',x:p.x,y:FL,z:p.z,shirt:pickR(shirtC),pants:pickR([0x2c3e50,0x34495e,0x7f8c8d,0x1e272e,0x3c6382]),bag:Math.random()<.6});}
for(let i=0;i<4;i++)addAgent({role:i<2?'機師':'空服員',zone:'in',x:rnd(-60,60),y:FL,z:30,shirt:i<2?0xf5f6fa:0x0a7d6b,pants:0x1b2838,cap:0x1b2838,bag:true});
for(let i=0;i<2;i++)addAgent({role:'清潔員',zone:'in',x:rnd(-60,60),y:FL,z:40,shirt:0x6c5ce7,pants:0x2d3436});
counters.forEach((c,i)=>addAgent({role:'報到人員',static:true,x:c.position.x+(i%2?1:-1),y:FL,z:56.7,ry:Math.PI,shirt:i<3?0x0a7d6b:0x1e4fd8,pants:0x1b2838}));
[[14.4,46.8],[28.4,46.8],[19.4,41],[33.4,41]].forEach(([x,z])=>addAgent({role:'安檢員',static:true,x,y:FL,z,ry:-Math.PI/2,shirt:0x1f3a5f,pants:0x1b2838,cap:0x1b2838}));
[-55,0,55].forEach(x=>addAgent({role:'登機門人員',static:true,x,y:FL,z:21.8,ry:0,shirt:0x0a7d6b,pants:0x1b2838}));
addAgent({role:'咖啡師',static:true,x:-40,y:FL,z:37.4,ry:Math.PI,shirt:0x6d4c41,pants:0x2d3436});
const POI_AP=[()=>v2(rnd(-72,-38),rnd(-28,6)),()=>v2(rnd(38,72),rnd(-28,6))];
for(let i=0;i<5;i++){const p=POI_AP[i%2]();addAgent({role:'地勤',zone:'ap',x:p.x,z:p.z,shirt:0xff7a1a,pants:0x1b2838,vest:true});}
const marshal=addAgent({role:'引導員',static:true,x:0,z:-20,ry:Math.PI,shirt:0xff7a1a,pants:0x1b2838,vest:true,wands:true,marshal:true});
for(let i=0;i<8;i++)addAgent({role:'接送旅客',zone:'land',x:rnd(-100,100),z:rnd(67,71),shirt:pickR(shirtC),bag:Math.random()<.5});
function nextTarget(a){
 if(a.zone==='in'){if(a.role==='旅客'&&Math.random()<.25){securityPath(a);return a.path.shift();}if(a.role==='旅客'&&Math.random()<.2){egatePath(a);return a.path.shift();}const p=pickR(POI_IN)();return p;}
 if(a.zone==='ap')return pickR(POI_AP)();
 if(a.zone==='cargo')return v2(rnd(-250,-196),rnd(-8,12));
 if(a.zone==='museum')return v2(rnd(266,314),rnd(76,108));
 if(a.zone==='plaza'){const r=Math.random();return r<.45?v2(rnd(-118,-16),rnd(176,214)):r<.65?v2(rnd(-5,5),rnd(156,234)):v2(rnd(12,112),rnd(208,218));}
 return v2(rnd(-120,120),rnd(66.5,71.5));}

/* ========== v2：更多物件與互動 ========== */
const sm=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const ROLE_EN={'旅客':'Passenger','機師':'Pilot','空服員':'Flight Attendant','清潔員':'Cleaner','報到人員':'Check-in Agent','安檢員':'Security Officer','登機門人員':'Gate Agent','地勤':'Ground Crew','引導員':'Marshaller','咖啡師':'Barista','接送旅客':'Greeter'};
const stripeTex=(a,b)=>{const t=canvasTex(64,64,(c,w,h)=>{c.fillStyle=a;c.fillRect(0,0,w,h);c.fillStyle=b;for(let i=0;i<4;i++)c.fillRect(i*16,0,5,h);});t.t.wrapS=t.t.wrapT=THREE.RepeatWrapping;return t;};

/* 電動步道 moving walkway */
const wtex=stripeTex('#2b3138','#55606b');wtex.t.repeat.set(36,1);
const walkway=new THREE.Group();walkway.position.set(8,FL,31.2);term.add(walkway);
box(75,0.26,2.1,M(0x7f8c8d,{metalness:.5}),0,0.13,0,walkway);
box(73,0.05,1.5,new THREE.MeshStandardMaterial({map:wtex.t,roughness:.8}),0,0.29,0,walkway,false);
[-1,1].forEach(k=>{box(73,0.85,0.06,glass,0,0.72,k*0.92,walkway,false);box(73,0.1,0.2,M(0x1c1c1c),0,1.17,k*0.92,walkway,false);});
[-37,37].forEach(x=>box(1.2,1.2,2.1,M(0x95a5a6,{metalness:.5}),x,0.6,0,walkway));
let walkOn=true;const riders=[];
for(let i=0;i<5;i++)riders.push(addAgent({role:'旅客',zone:'in',static:true,x:-27+i*14,y:FL+0.3,z:31.2,ry:Math.PI/2,shirt:pickR(shirtC),pants:0x2c3e50,bag:Math.random()<.7}));
pick(walkway,{kind:'walkway'});

/* 自助報到機 kiosks */
const kiosks=[];let printed=214;
function drawKiosk(c,w,h,p){c.fillStyle=p?'#0b3d2e':'#0d1b24';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 30px '+FONT;c.fillText('自助報到',16,44);c.fillStyle='#cfe8ff';c.font='500 20px '+FONT;c.fillText('Self Check-in',16,74);c.fillStyle=p?'#3ddc84':'#f4f6f8';c.font='700 24px '+FONT;c.fillText(p?'登機證列印中…':'請掃描護照',16,130);c.font='500 18px '+FONT;c.fillStyle='#a9b4bf';c.fillText(p?'Printing boarding pass':'Scan your passport',16,164);}
[3,6.5,10].forEach(x=>{const g=new THREE.Group();g.position.set(x,FL,55);term.add(g);
 box(1.3,1.1,0.8,M(0x0a7d6b),0,0.55,0,g);box(1.3,1.5,0.35,M(0x0a7d6b),0,1.85,0.1,g);
 const kt=canvasTex(256,192,(c,w,h)=>drawKiosk(c,w,h,false));
 screen(kt,1.05,0.8,0,1.95,-0.09,Math.PI,g);
 const paper=box(0.45,0.02,0.6,M(0xffffff),0,1.12,-0.45,g,false);paper.visible=false;
 add(new THREE.BoxGeometry(1.6,2.8,1.4),hitMat,0,1.3,0,g,false);
 const k={g,kt,paper,t:0};kiosks.push(k);pick(g,{kind:'kiosk',k});});
function printPass(k){k.t=3;k.paper.visible=true;k.paper.scale.z=0.05;drawKiosk(k.kt.x,256,192,true);k.kt.t.needsUpdate=true;printed++;beepS(true);}

/* 世界時鐘 world clock */
const clockG=new THREE.Group();clockG.position.set(-8,10.5,61.3);clockG.rotation.y=Math.PI;term.add(clockG);
{const f=cyl(2.6,2.6,0.3,M(0xfafafa),0,0,0,clockG,40);f.rotation.x=Math.PI/2;add(new THREE.TorusGeometry(2.6,0.18,8,40),M(0x2c3e50,{metalness:.6}),0,0,0.1,clockG);
 for(let i=0;i<12;i++){const a=i/12*Math.PI*2;const t=box(i%3?0.12:0.22,i%3?0.4:0.6,0.05,M(0x222222),Math.sin(a)*2.15,Math.cos(a)*2.15,0.17,clockG,false);t.rotation.z=-a;}
 box(0.2,2.5,0.2,steel,0,3.8,0,clockG,false);}
function hand(len,w,col,z){const p=new THREE.Group();p.position.z=z;clockG.add(p);const g=new THREE.BoxGeometry(w,len,0.05);g.translate(0,len/2-0.25,0);p.add(new THREE.Mesh(g,M(col)));return p;}
const hH=hand(1.4,0.16,0x222222,0.22),hM=hand(2.0,0.1,0x222222,0.26),hS=hand(2.2,0.04,0xd63031,0.3);
add(new THREE.BoxGeometry(5.8,5.8,0.8),hitMat,0,0,0,clockG,false);
pick(clockG,{kind:'clock'});

/* 清潔機器人 robots */
const robots=[];
box(1.6,0.5,1.2,M(0x636e72),-82,FL+0.25,44,term);
for(let i=0;i<2;i++){const g=new THREE.Group();g.position.set(rnd(-60,0),FL,rnd(34,46));term.add(g);
 cyl(0.5,0.5,0.22,M(0x2d3436),0,0.13,0,g,20);cyl(0.22,0.22,0.08,M(0x74b9ff),0,0.28,0,g,12);
 const ledM=new THREE.MeshBasicMaterial({color:0x00ff88});add(new THREE.SphereGeometry(0.08,6,6),ledM,0.36,0.27,0,g,false);
 add(new THREE.BoxGeometry(1.8,1.2,1.8),hitMat,0,0.5,0,g,false);
 const r={g,dir:rnd(0,6.28),bat:rnd(45,95),home:false,ledM,id:i+1};robots.push(r);pick(g,{kind:'robot',r});}

/* 玻璃電梯與觀景台 elevator */
const elev=new THREE.Group();elev.position.set(80,FL,50);term.add(elev);
box(3.4,12.4,3.4,glass,0,6.2,0,elev,false);[[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a,b])=>box(0.2,12.4,0.2,steel,a*1.7,6.2,b*1.7,elev,false));
const cab=new THREE.Group();elev.add(cab);box(3,0.25,3,M(0x95a5a6,{metalness:.6}),0,0.12,0,cab);box(3,0.15,3,M(0xdfe6e9),0,2.6,0,cab,false);
add(new THREE.BoxGeometry(1.2,0.05,1.2),new THREE.MeshBasicMaterial({color:0xfff3c4}),0,2.5,0,cab,false);
{const cr=makePerson({shirt:pickR(shirtC),pants:0x2c3e50});cr.g.position.set(0.5,0.25,0.3);cr.g.scale.setScalar(1.25);cab.add(cr.g);}
add(new THREE.BoxGeometry(4,13,4),hitMat,0,6.5,0,elev,false);
box(9,0.35,9,stone,80.5,FL+9,56.4,term);box(9,1.1,0.08,glass,80.5,FL+9.7,52,term,false);box(0.08,1.1,9,glass,76,FL+9.7,56.4,term,false);
let elevOn=true,elevT=0;pick(elev,{kind:'elevator'});
for(let i=0;i<2;i++)addAgent({role:'旅客',zone:'deck',static:true,x:78+i*2.5,y:FL+9.18,z:54,ry:Math.PI,shirt:pickR(shirtC)});

/* 旗幟 flags */
const flagTex=['#0a7d6b','#ffd24a','#1e4fd8'].map(col=>canvasTex(256,160,(c,w,h)=>{c.fillStyle=col;c.fillRect(0,0,w,h);const ink=col==='#ffd24a'?'#14324a':'#ffffff';c.fillStyle=ink;c.beginPath();c.arc(70,80,42,0,7);c.fill();c.fillStyle=col;c.beginPath();c.moveTo(42,92);c.lineTo(98,64);c.lineTo(88,82);c.closePath();c.fill();c.fillStyle=ink;c.font='900 44px '+FONT;c.textAlign='center';c.textBaseline='middle';c.fillText('FIA',184,82);}));
const flags=[];
[-28,-14,0,14,28].forEach((x,i)=>{cyl(0.12,0.16,13,steel,x,6.5,74,scene,8);add(new THREE.SphereGeometry(0.25,8,6),M(0xd4af37,{metalness:.8}),x,13.1,74,scene,false);
 const geo=new THREE.PlaneGeometry(4.2,2.7,14,6);geo.translate(2.1,0,0);
 const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:flagTex[i%3].t,side:THREE.DoubleSide,roughness:.8}));m.position.set(x,11.4,74);m.castShadow=true;scene.add(m);
 flags.push({m,geo,base:Float32Array.from(geo.attributes.position.array),ph:rnd(0,6)});pick(m,{kind:'flag'});});

/* 行李輸送車 belt loader at FA 101 */
const loader=new THREE.Group();loader.position.set(-66,0,-2);scene.add(loader);
box(6,0.9,2.2,M(0xf1c40f),0,0.85,0,loader);box(1.6,1.4,2,M(0x2d3436),-2.2,1.9,0,loader);
[[2,1],[2,-1],[-2,1],[-2,-1]].forEach(([a,b])=>{const w=cyl(0.42,0.42,0.3,M(0x1a1a1a),a,0.42,b*1.1,loader,10,false);w.rotation.x=Math.PI/2;});
const ramp=new THREE.Group();ramp.position.set(-1.5,1.5,0);ramp.rotation.z=0.27;loader.add(ramp);
const ltex=stripeTex('#22272d','#4b545e');ltex.t.repeat.set(12,1);
const rampLen=10.4;{const rb=new THREE.BoxGeometry(rampLen,0.25,1.3);rb.translate(rampLen/2,0,0);add(rb,new THREE.MeshStandardMaterial({map:ltex.t}),0,0,0,ramp);
 [-0.7,0.7].forEach(z=>{const rg=new THREE.BoxGeometry(rampLen,0.35,0.08);rg.translate(rampLen/2,0.25,0);add(rg,M(0x7f8c8d),0,0,z,ramp,false);});}
const lBags=[];for(let i=0;i<4;i++)lBags.push(add(new THREE.BoxGeometry(0.8,0.45,0.55),M(pickR(bagColors)),i*2.6,0.35,0,ramp));
box(0.15,1.5,1.8,M(0x2d3436),-57.25,3.7,-2,scene,false);
let loaderOn=true,loaded=36;pick(loader,{kind:'loader'});

/* 消防隊與消防車 ARFF */
const station=new THREE.Group();station.position.set(182,0,-48);scene.add(station);
box(26,9,14,M(0xecf0f1),0,4.5,0,station);box(26,1.2,14.4,M(0xc0392b),0,9.2,0,station);
const fsDoors=[-5,5].map(x=>{box(7.4,6.4,0.2,M(0x151515),x,3.2,-7.05,station,false);return box(7,6,0.3,M(0xb03a2e,{metalness:.3}),x,3,-7.25,station);});
{const st=canvasTex(1024,96,(c,w,h)=>{c.fillStyle='#c0392b';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 60px '+FONT;c.textAlign='center';c.textBaseline='middle';c.fillText('機場消防救援隊  ARFF',w/2,h/2+3);});screen(st,22,1.1,0,9.2,-7.45,Math.PI,station);}
pick(station,{kind:'firestation'});
function makeFireTruck(){const g=new THREE.Group();scene.add(g);const red=M(0xd62d20,{metalness:.3,roughness:.4});
 box(9,2.6,2.8,red,-0.5,2.1,0,g);box(2.4,2.2,2.8,red,4.8,1.9,0,g);box(1.0,1.0,2.6,M(0x1c2a38,{metalness:.6,roughness:.15}),5.6,2.5,0,g);
 box(9,0.3,2.82,M(0xffffff),-0.5,1.6,0,g,false);
 [[4,1],[4,-1],[0,1],[0,-1],[-3.4,1],[-3.4,-1]].forEach(([a,b])=>{const w=cyl(0.6,0.6,0.45,M(0x1a1a1a),a,0.6,b*1.3,g,12,false);w.rotation.x=Math.PI/2;});
 const lr=new THREE.MeshBasicMaterial({color:0x550000}),lb=new THREE.MeshBasicMaterial({color:0x000a33});
 box(0.4,0.25,1.1,lr,4.8,3.12,0.6,g,false);box(0.4,0.25,1.1,lb,4.8,3.12,-0.6,g,false);
 const cb=cyl(0.25,0.18,2.2,M(0xbdc3c7,{metalness:.7}),3.4,3.8,0,g,10);cb.rotation.z=-1.2;
 add(new THREE.BoxGeometry(12,4,4),hitMat,0,2,0,g,false);g.userData={lr,lb};return g;}
const FP=[[182,-48],[182,-74],[-100,-74]],fSeg=[];let fTot=0;for(let i=0;i<FP.length-1;i++){const l=Math.hypot(FP[i+1][0]-FP[i][0],FP[i+1][1]-FP[i][1]);fSeg.push(l);fTot+=l;}
function fireAt(d){let i=0;while(i<fSeg.length-1&&d>fSeg[i]){d-=fSeg[i];i++;}const a=FP[i],b=FP[i+1],f=clamp(d/fSeg[i],0,1);return {x:a[0]+(b[0]-a[0])*f,z:a[1]+(b[1]-a[1])*f,dx:b[0]-a[0],dz:b[1]-a[1]};}
const fire={state:'home',d:0,st:0,hd:Math.PI/2,truck:makeFireTruck()};fire.truck.position.set(182,0,-48);fire.truck.rotation.y=Math.PI/2;
pick(fire.truck,{kind:'firetruck'});
function startFire(){if(fire.state!=='home')return;fire.state='out';toast('消防車出動演練！ARFF truck dispatched');}
const SPN=600,spG=new THREE.BufferGeometry(),spP=new Float32Array(SPN*3).fill(-100),spV=new Float32Array(SPN*3),spL=new Float32Array(SPN);
spG.setAttribute('position',new THREE.BufferAttribute(spP,3));
const spray=new THREE.Points(spG,new THREE.PointsMaterial({color:0xd6f0ff,size:0.8,transparent:true,opacity:.85,depthWrite:false}));spray.frustumCulled=false;scene.add(spray);let spI=0;const tmpW=V(0,0,0);

/* 直升機與停機坪 helicopter */
const pad=new THREE.Group();pad.position.set(205,0,20);scene.add(pad);
cyl(10,10,0.3,M(0x5d6166),0,0.15,0,pad,32);
{const ht=canvasTex(256,256,(c,w,h)=>{c.clearRect(0,0,w,h);c.strokeStyle='#ffd24a';c.lineWidth=10;c.beginPath();c.arc(128,128,112,0,7);c.stroke();c.fillStyle='#fff';c.font='900 170px '+FONT;c.textAlign='center';c.textBaseline='middle';c.fillText('H',128,138);});
 const hm=new THREE.Mesh(new THREE.PlaneGeometry(18,18),new THREE.MeshBasicMaterial({map:ht.t,transparent:true}));hm.rotation.x=-Math.PI/2;hm.position.y=0.32;pad.add(hm);
 for(let i=0;i<8;i++){const a=i/8*Math.PI*2;add(new THREE.SphereGeometry(0.3,8,6),greenMat,Math.cos(a)*10,0.4,Math.sin(a)*10,pad,false);}}
pick(pad,{kind:'helipad'});
function makeHeli(){const g=new THREE.Group();g.rotation.order='YXZ';scene.add(g);const red=M(0xc0392b,{metalness:.3,roughness:.4});
 const body=add(new THREE.SphereGeometry(1.6,18,14),red,0,2.3,0,g);body.scale.set(1.6,1,1);
 const win=add(new THREE.SphereGeometry(1.25,16,10,0,Math.PI*2,0,Math.PI/2),M(0x1c2a38,{metalness:.7,roughness:.1}),1.3,2.5,0,g,false);win.rotation.z=-1.2;
 const boom=cyl(0.35,0.18,6,red,-4.3,2.6,0,g,10);boom.rotation.z=Math.PI/2+0.05;
 box(1.2,1.6,0.15,M(0xecf0f1),-7.1,3.3,0,g);
 [-1,1].forEach(k=>{box(5,0.15,0.15,M(0x333333),0,0.25,k*1.2,g,false);box(0.12,0.9,0.12,M(0x333333),1,0.7,k*1.1,g,false);box(0.12,0.9,0.12,M(0x333333),-1,0.7,k*1.1,g,false);});
 const rotor=new THREE.Group();rotor.position.set(0,4,0);g.add(rotor);cyl(0.15,0.15,0.6,M(0x333333),0,-0.3,0,rotor,8);
 for(let i=0;i<2;i++){const b=box(11,0.06,0.45,M(0x2d3436),0,0,0,rotor,false);b.rotation.y=i*Math.PI/2;}
 const tr=new THREE.Group();tr.position.set(-7.1,3.4,0.2);g.add(tr);for(let i=0;i<2;i++){const b=box(0.1,2,0.2,M(0x2d3436),0,0,0,tr,false);b.rotation.z=i*Math.PI/2;}
 add(new THREE.BoxGeometry(10,4,4),hitMat,-1.5,2,0,g,false);g.userData={rotor,tr};return g;}
const heli={g:makeHeli(),t:-1,spin:0,hd:0};heli.g.position.set(205,0.3,20);
pick(heli.g,{kind:'heli'});
const HP=V(205,0.3,20),HH=V(205,45,20),HC=V(220,60,0);
function heliAt(t){if(t<5)return HP.clone();if(t<11)return HP.clone().lerp(HH,sm((t-5)/6));if(t<15)return HH.clone().lerp(HC,sm((t-11)/4));
 if(t<45){const a=(t-15)/30*Math.PI*2;return V(Math.cos(a)*220,60,Math.sin(a)*220);}if(t<49)return HC.clone().lerp(HH,sm((t-45)/4));if(t<56)return HH.clone().lerp(HP,sm((t-49)/7));return HP.clone();}
function startHeli(){if(heli.t>=0)return;heli.t=0;toast('直升機啟動旋翼，準備起飛');}

/* 鳥群 birds */
const flock=new THREE.Group();scene.add(flock);const birdsA=[];const birdM=M(0x2d3436);
for(let i=0;i<16;i++){const b=new THREE.Group();flock.add(b);add(new THREE.SphereGeometry(0.25,6,5),birdM,0,0,0,b,false).scale.set(2,1,1);
 const wl=new THREE.Group();b.add(wl);box(0.7,0.05,1.3,birdM,0,0,0.65,wl,false);const wr=new THREE.Group();b.add(wr);box(0.7,0.05,1.3,birdM,0,0,-0.65,wr,false);
 birdsA.push({b,wl,wr,off:V(rnd(-12,12),rnd(-4,4),rnd(-12,12)),ph:rnd(0,6)});}
const flockHit=add(new THREE.SphereGeometry(18,8,6),hitMat,0,0,0,flock,false);
let scatter=0,fa=0,scared=3;pick(flock,{kind:'birds'});
function scareBirds(){scatter=1;scared++;toast('鳥擊防制：鳴炮驅鳥！Bird dispersal');if(audio&&!muted){try{audio.syn.triggerAttackRelease(110,'8n');}catch(e){}}}

/* 雲 clouds */
const cloudMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,transparent:true,opacity:.9});const clouds=[];const cgeo=new THREE.SphereGeometry(1,12,9);
for(let i=0;i<14;i++){const g=new THREE.Group();for(let k=0;k<5;k++){const m=new THREE.Mesh(cgeo,cloudMat);const r=rnd(14,26);m.scale.set(r*1.4,r*0.7,r);m.position.set(rnd(-30,30),rnd(-4,6),rnd(-15,15));g.add(m);}g.position.set(rnd(-1000,1000),rnd(240,320),rnd(-900,600));scene.add(g);clouds.push(g);}

/* 雨 rain */
const RN=3000,rG=new THREE.BufferGeometry(),rP=new Float32Array(RN*6);
for(let i=0;i<RN;i++){const x=rnd(-220,220),y=rnd(0,180),z=rnd(-220,220);rP.set([x,y,z,x-0.3,y-2.2,z],i*6);}
rG.setAttribute('position',new THREE.BufferAttribute(rP,3));
const rain=new THREE.LineSegments(rG,new THREE.LineBasicMaterial({color:0xb8cde0,transparent:true,opacity:.55}));rain.visible=false;rain.frustumCulled=false;scene.add(rain);
let raining=false;
let hour=13,autoTime=false;const _c1=new THREE.Color(),_c2=new THREE.Color();
function applySky(){const r=raining,d=clamp(Math.sin((hour-6)/12*Math.PI),0,1),k=sm(d*3),tw=(hour>4&&hour<20)?clamp(1-d/0.35,0,1)*sm(d*8):0;
 night=d<0.08;
 _c1.setHex(NIGHT.bg).lerp(_c2.setHex(DAY.bg),k).lerp(_c2.setHex(0xf2a46c),tw*0.6);if(r)_c1.lerp(_c2.setHex(0x7b8794).multiplyScalar(0.25+0.75*k),0.65);
 scene.background.copy(_c1);scene.fog.color.copy(_c1).lerp(_c2.setHex(0xffffff),0.08*k);
 scene.fog.near=r?120:600;scene.fog.far=r?900:1900;
 hemi.intensity=(0.2+0.6*k)*(r?0.75:1);
 if(d>0.02){const a=(hour-6)/12*Math.PI;sun.position.set(320*Math.cos(a),Math.max(25,330*Math.sin(a)),-160);sun.color.setHex(0xffa860).lerp(_c2.setHex(0xfff0d8),k);sun.intensity=(0.2+0.95*k)*(r?0.35:1);}
 else{sun.position.set(-150,300,-100);sun.color.setHex(0x8fa8ff);sun.intensity=0.12;}
 nightLights.forEach(l=>l.intensity=night?0.55:0);ceilStrip.emissiveIntensity=night?1.6:(d<0.3?1:.4);edgeMat.color.setHex(night?0xfff4d0:0xdddddd);
 cloudMat.color.setHex(0x2a3442).lerp(_c2.setHex(r?0x8a949e:0xffffff),k).lerp(_c2.setHex(0xffc49a),tw*0.4);
 const b=$('#bNight');if(b)b.textContent=night?'切換白天':'切換夜晚';
 const hh=Math.floor(hour),mm=Math.round((hour-hh)*60)%60;$('#todV').textContent=String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0');
 const ti=$('#tod');if(document.activeElement!==ti)ti.value=hour;applyWeather7();}
function toggleRain(){raining=!raining;rain.visible=raining;applySky();$('#bRain').textContent=raining?'放晴':'下雨';toast(raining?'開始下雨：能見度下降':'雨停了，天氣轉晴');}

/* 推機 pushback */
const pb={t:-1};
function startPush(){if(pb.t>=0)return;pb.t=0;toast('BL 330 準備推出：撤離空橋與作業車輛');}

/* 旅客任務 mission */
const MIS_DEP=[{k:'fids',t:'查看航班資訊看板',en:'Check the departure board',p:V(0,13.5,46)},{k:'kiosk',t:'在自助報到機列印登機證',en:'Print your boarding pass',p:V(6.5,5,55)},{k:'counter',t:'到報到櫃台託運行李',en:'Drop off your baggage',p:V(-50,6,55)},{k:'security',t:'通過安全檢查',en:'Go through security',p:V(23,5,43)},{k:'gate0',t:'前往 A1 登機門',en:'Go to Gate A1',p:V(-55,7,23)},{k:'planeA',t:'登上 FA 101 班機',en:'Board flight FA 101',p:V(-55,15,-10)}];
let MIS=MIS_DEP,misKind='dep',misOn=false,misStep=0,misInit=false;
const arrow=new THREE.Mesh(new THREE.ConeGeometry(1.1,2.6,14),new THREE.MeshBasicMaterial({color:0xffd24a}));arrow.rotation.x=Math.PI;arrow.visible=false;scene.add(arrow);
function renderMis(){$('#misList').innerHTML=MIS.map((m,i)=>'<li class="'+(i<misStep?'done':(i===misStep&&misOn?'now':''))+'"><b>'+esc(m.t)+'</b><span>'+esc(m.en)+'</span></li>').join('');syncMisBtns();$('#bMis').classList.toggle('on',misOn);}
function openTab(t){const b=document.querySelector('.tabs [data-t="'+t+'"]');if(b)b.click();}
function startMission(kind='dep'){if(misOn&&misKind===kind){misOn=false;renderMis();return;}misKind=kind;MIS=kind==='arr'?MIS_ARR:MIS_DEP;misOn=true;misStep=0;renderMis();if(dash.classList.contains('min'))setDashMin(false);openTab('mis');setRoof(false);povAgent=null;riding=null;exitScope();controls.enabled=true;followOn=false;stopTour();flyTo(...(kind==='arr'?VIEWS.arr:VIEWS.term));toast('任務開始：'+MIS[0].t);guideSay((kind==='arr'?'入境':'出境')+'任務開始。第一步，'+MIS[0].t+'。');}
function misHit(k){if(!misOn)return;const s=MIS[misStep];if(k===s.k){misStep++;if(audio&&!muted){const n=Tone.now();try{['C5','E5','G5'].forEach((p,i)=>audio.chime.triggerAttackRelease(p,'8n',n+i*0.12));}catch(e){}}
  if(misStep>=MIS.length){misOn=false;toast(misKind==='arr'?'🎉 任務完成！歡迎來到台灣 Welcome to Taiwan!':'🎉 任務完成！祝您旅途愉快 Have a nice trip!');guideSay(misKind==='arr'?'任務完成！歡迎來到台灣。':'任務完成！祝您旅途愉快。');confetti();}else{toast('✔ '+s.t+'　下一步：'+MIS[misStep].t);guideSay('完成，'+s.t+'。下一步，'+MIS[misStep].t+'。');}renderMis();}
 else if(MIS.some(m=>m.k===k)){toast('下一步請先：'+s.t+'（'+s.en+'）');guideSay('下一步請先'+s.t+'。');}}
function confetti(){const cols=['#ffd24a','#3ddc84','#5fd3ff','#ff6f59','#ffffff'];for(let i=0;i<90;i++){const d=document.createElement('div');d.className='cf';d.style.left=rnd(0,100)+'vw';d.style.background=pickR(cols);d.style.animationDelay=rnd(0,1.2)+'s';d.style.animationDuration=rnd(2.2,3.8)+'s';document.body.appendChild(d);setTimeout(()=>d.remove(),5200);}}
function onPick(d){let k=d.kind;if(k==='gate')k=d.gi===0?'gate0':'gateX';if(k==='parked')k=d.f===flightA?'planeA':'planeB';if(k==='kiosk')printPass(d.k);onPick8(d);onPick9(d);misHit(k);}

/* 旅客視角 passenger POV */
let povAgent=null;
function startPov(){const pool=agents.filter(a=>a.zone==='in'&&!a.static);const a=pickR(pool);povAgent=a;followOn=false;tween=null;controls.enabled=false;showInfo(infoFor({kind:'person',a}));toast('旅客視角：跟著 '+a.name+' 走（再按一次換人）');}

/* 操控面板 control tab */
const CTL=[{l:()=>pb.t>=0?'推出進行中…':'BL 330 推出',f:startPush},{l:()=>fire.state==='home'?'消防車出動':'消防車執勤中…',f:startFire},
 {l:()=>heli.t>=0?'直升機飛行中…':'直升機起飛',f:startHeli},{l:()=>raining?'放晴':'下雨',f:toggleRain},{l:'鳴炮驅鳥',f:scareBirds},
 {l:'清潔機器人回充',f:()=>{robots.forEach(r=>r.home=true);toast('清潔機器人返回充電座');}},{l:()=>elevOn?'停止電梯':'啟動電梯',f:()=>elevOn=!elevOn},{l:()=>walkOn?'停止電動步道':'啟動電動步道',f:()=>walkOn=!walkOn},
 {l:()=>loaderOn?'停止行李輸送車':'啟動行李輸送車',f:()=>loaderOn=!loaderOn},{l:()=>hangarOpen?'關閉機庫門':'開啟機庫門',f:()=>hangarOpen=!hangarOpen}];
const ctlEl=$('#ctl');CTL.forEach(c=>{const b=document.createElement('button');b.className='mini';b.onclick=()=>{c.f();blip(990);syncCtl();};c.b=b;ctlEl.appendChild(b);});
function syncCtl(){CTL.forEach(c=>{const t=typeof c.l==='function'?c.l():c.l;if(c.b.textContent!==t)c.b.textContent=t;});}

/* 每幀更新 */
let accC=0,accS=0;
function update2(dt){
 if(!misInit){misInit=true;renderMis();syncCtl();$('#misBtn').onclick=()=>startMission('dep');$('#misBtn2').onclick=()=>startMission('arr');$('#bMis').onclick=()=>{if(dash.classList.contains('min'))setDashMin(false);openTab('mis');blip(740);};$('#bRain').onclick=()=>{toggleRain();blip(600);};}
 if(walkOn){wtex.t.offset.x-=dt*0.6;riders.forEach(a=>{if(a.wave>0)return;a.g.position.x+=dt*1.3;if(a.g.position.x>42)a.g.position.x=-27;});}
 kiosks.forEach(k=>{if(k.t>0){k.t-=dt;k.paper.scale.z=Math.min(1,k.paper.scale.z+dt*0.8);if(k.t<=0){k.paper.visible=false;drawKiosk(k.kt.x,256,192,false);k.kt.t.needsUpdate=true;}}});
 {const d=new Date(),s=d.getSeconds()+d.getMilliseconds()/1000,m=d.getMinutes()+s/60,h=(d.getHours()%12)+m/60;hS.rotation.z=-s/60*Math.PI*2;hM.rotation.z=-m/60*Math.PI*2;hH.rotation.z=-h/12*Math.PI*2;}
 robots.forEach(r=>{const p=r.g.position;
  if(r.home){const dx=-80.6-p.x,dz=44-p.z,d=Math.hypot(dx,dz);if(d<0.3){r.bat=Math.min(100,r.bat+dt*6);r.ledM.color.setHex(0xffd24a);if(r.bat>=100){r.home=false;r.dir=0;}return;}r.dir=Math.atan2(dz,dx);}
  else{r.bat-=dt*0.7;if(r.bat<15)r.home=true;if(Math.random()<dt*0.4)r.dir+=rnd(-1.5,1.5);r.ledM.color.setHex((simT%1)<.5?0x00ff88:0x004422);}
  const nx=p.x+Math.cos(r.dir)*1.3*dt,nz=p.z+Math.sin(r.dir)*1.3*dt;
  if(!r.home&&(nx<-80||nx>12||nz<33||nz>48)){r.dir+=Math.PI*rnd(.6,1.4);return;}
  p.x=nx;p.z=nz;r.g.rotation.y=-r.dir;});
 if(elevOn)elevT+=dt;{const u=elevT%16;cab.position.y=(u<3?0:u<8?sm((u-3)/5):u<11?1:1-sm((u-11)/5))*9;}
 {const to=(wind.dir+180)*Math.PI/180,fy=Math.atan2(Math.cos(to),Math.sin(to)),amp=0.5+wind.kt/14;
  flags.forEach(f=>{f.m.rotation.y=fy;const a=f.geo.attributes.position,b=f.base;for(let i=0;i<a.count;i++){const x=b[i*3];a.array[i*3+2]=Math.sin(x*1.6-simT*5+f.ph)*x*0.12*amp;}a.needsUpdate=true;f.geo.computeVertexNormals();});}
 if(loaderOn){ltex.t.offset.x-=dt*0.9;lBags.forEach(m=>{m.position.x+=dt*1.6;if(m.position.x>rampLen-0.3){m.position.x=0;loaded++;m.material=M(pickR(bagColors));}});}
 // fire truck
 if(fire.state==='out'){fire.d+=dt*16;if(fire.d>=fTot){fire.d=fTot;fire.state='spray';fire.st=0;toast('消防車抵達演練位置，開始噴水');}}
 else if(fire.state==='spray'){fire.st+=dt;if(fire.st>10)fire.state='back';}
 else if(fire.state==='back'){fire.d-=dt*16;if(fire.d<=0){fire.d=0;fire.state='home';toast('消防車已返隊');}}
 {const fp=fireAt(fire.d),T=fire.truck;T.position.set(fp.x,0,fp.z);let th=fire.hd;if(fire.state==='out')th=Math.atan2(-fp.dz,fp.dx);else if(fire.state==='back')th=Math.atan2(fp.dz,-fp.dx);else if(fire.state==='home')th=Math.PI/2;
  fire.hd+=angDiff(fire.hd,th)*Math.min(1,dt*3);T.rotation.y=fire.hd;const on=fire.state!=='home',fl=(simT%0.5)<0.25;
  T.userData.lr.color.setHex(on&&fl?0xff1a1a:0x550000);T.userData.lb.color.setHex(on&&!fl?0x2255ff:0x000a33);
  const open=on||fire.d>0;fsDoors.forEach(d=>{d.position.y+=((open?8.8:3)-d.position.y)*Math.min(1,dt*2);});
  if(fire.state==='spray'){const n=Math.ceil(dt*420);for(let k=0;k<n;k++){const i=(spI++)%SPN;T.localToWorld(tmpW.set(4.4,4.6,0));spP[i*3]=tmpW.x;spP[i*3+1]=tmpW.y;spP[i*3+2]=tmpW.z;spV[i*3]=rnd(-2.5,2.5);spV[i*3+1]=rnd(9,13);spV[i*3+2]=-rnd(16,22);spL[i]=3;}}
  for(let i=0;i<SPN;i++){if(spL[i]<=0)continue;spL[i]-=dt;spV[i*3+1]-=15*dt;spP[i*3]+=spV[i*3]*dt;spP[i*3+1]+=spV[i*3+1]*dt;spP[i*3+2]+=spV[i*3+2]*dt;if(spP[i*3+1]<0||spL[i]<=0){spL[i]=0;spP[i*3+1]=-100;}}
  spG.attributes.position.needsUpdate=true;}
 // helicopter
 if(heli.t>=0){heli.t+=dt;const t=heli.t;heli.spin=t<5?t/5:t<56?1:Math.max(0,1-(t-56)/6);const p=heliAt(t),q=heliAt(t+0.3);heli.g.position.copy(p);
  const dx=q.x-p.x,dz=q.z-p.z,hz=Math.hypot(dx,dz);if(hz>0.05)heli.hd+=angDiff(heli.hd,Math.atan2(-dz,dx))*Math.min(1,dt*2);
  heli.g.rotation.set(t>15&&t<45?0.22:0,heli.hd,clamp(-hz*0.04,-0.25,0));if(t>62){heli.t=-1;heli.spin=0;toast('直升機已降落停機坪');}}
 heli.g.userData.rotor.rotation.y+=dt*heli.spin*28;heli.g.userData.tr.rotation.z+=dt*heli.spin*40;
 // birds
 fa+=dt*0.22;scatter=Math.max(0,scatter-dt*0.08);{const cx=-120+Math.cos(fa)*90,cz=-170+Math.sin(fa)*60,cy=32+scatter*40,hd=Math.atan2(-Math.cos(fa)*60,-Math.sin(fa)*90);
  flockHit.position.set(cx,cy,cz);birdsA.forEach(o=>{const s=1+scatter*4;o.b.position.set(cx+o.off.x*s+Math.sin(simT+o.ph)*1.5,cy+o.off.y*s+Math.sin(simT*1.3+o.ph),cz+o.off.z*s);o.b.rotation.y=hd+Math.sin(simT*.7+o.ph)*0.2;const f=Math.sin(simT*(10+scatter*8)+o.ph)*0.7;o.wl.rotation.x=f;o.wr.rotation.x=-f;});}
 clouds.forEach(c=>{c.position.x+=dt*5;if(c.position.x>1100)c.position.x=-1100;});
 if(raining){rain.position.set(controls.target.x,0,controls.target.z);for(let i=0;i<RN;i++){let y=rP[i*6+1]-dt*95;if(y<0)y+=180;rP[i*6+1]=y;rP[i*6+4]=y-2.2;}rG.attributes.position.needsUpdate=true;}
 // pushback
 if(pb.t>=0){pb.t+=dt;const T=pb.t,ret=T<4?T/4:T<50?1:T<54?1-(T-50)/4:0,e=T<4?0:T<24?sm((T-4)/20):T<30?1:T<50?1-sm((T-30)/20):0,turn=sm((e-0.45)/0.55);
  const b=bridges[2];b.len=14.2-6*ret;b.tun.scale.z=b.win.scale.z=b.len;b.end.position.z=-b.len;
  fuel.position.x=66+30*ret;cater.position.x=48-26*ret;
  planeB.position.set(55-10*turn,0,-10-34*e);planeB.rotation.y=-Math.PI/2-Math.PI/2*turn;
  const th=planeB.rotation.y;push.position.set(planeB.position.x+Math.cos(th)*24.5,0,planeB.position.z-Math.sin(th)*24.5);push.rotation.y=th;
  if(T>=24&&T-dt<24)toast('BL 330 推出完成，啟動引擎');if(T>=30&&T-dt<30)toast('演示：BL 330 拖回 A3 登機門');
  if(T>=54){pb.t=-1;toast('BL 330 已重新靠橋');}}
 // passenger POV
 if(povAgent){const g=povAgent.g,ry=g.rotation.y,fx=Math.sin(ry),fz=Math.cos(ry);
  camera.position.lerp(tmpW.set(g.position.x-fx*2.6,g.position.y+2.5,g.position.z-fz*2.6),Math.min(1,dt*4));
  controls.target.lerp(V(g.position.x+fx*6,g.position.y+1.7,g.position.z+fz*6),Math.min(1,dt*4));}
 // mission arrow
 arrow.visible=misOn;if(misOn){const p=MIS[misStep].p;arrow.position.set(p.x,p.y+Math.sin(simT*4)*0.6,p.z);arrow.rotation.y+=dt*2;arrow.scale.setScalar(clamp(camera.position.distanceTo(p)/60,1,6));}
 accC+=dt;if(accC>0.3){accC=0;syncCtl();}
 accS+=dt;if(audio&&accS>0.15){accS=0;const att=p=>clamp(120/Math.max(camera.position.distanceTo(p),1),0,1);
  try{audio.sirG.gain.rampTo(!muted&&fire.state!=='home'?0.05*att(fire.truck.position):0,0.2);audio.heliG.gain.rampTo(!muted?0.5*heli.spin*att(heli.g.position):0,0.2);audio.heliL.frequency.rampTo(4+heli.spin*14,0.3);audio.rainG.gain.rampTo(!muted&&raining?0.06:0,0.5);}catch(e){}}
}

/* ========== v3：入境流程、服務台、捷運、貨運區、藝術裝置、時間軸 ========== */
ROLE_EN['海關人員']='Customs Officer';QUOTES['海關人員']=['攜帶應申報物品請走紅線。','歡迎回國，祝您一路平安。'];

/* 自動通關閘門 e-Gates */
const egates=[];
{const sg=canvasTex(512,96,(c,w,h)=>{c.fillStyle='#14324a';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 44px '+FONT;c.textBaseline='middle';c.fillText('自動通關 e-Gate',20,h/2+2);});
 screen(sg,8,1.5,69.5,6,42.6,Math.PI,term);cyl(0.08,0.08,7,steel,66,10.3,42.6,term,6,false);cyl(0.08,0.08,7,steel,73,10.3,42.6,term,6,false);}
[66,69.5,73].forEach(x=>{const g=new THREE.Group();g.position.set(x,FL,44);term.add(g);
 const cabM=M(0xdfe6e9,{metalness:.3});[-0.95,0.95].forEach(cx=>{box(0.5,1.15,2.4,cabM,cx,0.58,0,g);box(0.52,0.06,2.42,M(0x0a7d6b),cx,1.18,0,g,false);});
 const flapM=new THREE.MeshStandardMaterial({color:0xbfe6ff,transparent:true,opacity:.55});
 const fl=box(0.7,0.9,0.05,flapM,-0.35,0.75,0.3,g,false),fr=box(0.7,0.9,0.05,flapM,0.35,0.75,0.3,g,false);
 const lm=new THREE.MeshBasicMaterial({color:0xff3b30});add(new THREE.BoxGeometry(0.3,0.12,0.3),lm,-0.95,1.27,-0.9,g,false);
 const sc=canvasTex(128,96,(c,w,h)=>{c.fillStyle='#0d1b24';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='700 22px '+FONT;c.fillText('請掃描護照',8,40);c.fillStyle='#a9b4bf';c.font='500 16px '+FONT;c.fillText('Scan passport',8,70);});
 screen(sc,0.48,0.36,0.95,1.5,-1.0,Math.PI,g);box(0.5,0.42,0.05,M(0x2d3436),0.95,1.5,-0.97,g,false);
 add(new THREE.BoxGeometry(2.6,2,2.6),hitMat,0,1,0,g,false);
 const e={g,fl,fr,lm,x,open:0,t:0};egates.push(e);pick(g,{kind:'egate',e});});
let egPassed=0;
function openGate(e){if(e.t<=0)egPassed++;e.t=2.6;e.lm.color.setHex(0x33ff66);beepS(true);}
function egatePath(a){const e=pickR(egates);a.path=[v2(e.x,40.5),v2(e.x,43.2),v2(e.x,45.4),v2(e.x+rnd(-3,3),47.5)];}

/* 海關 customs */
const customs=new THREE.Group();customs.position.set(41,FL,56);term.add(customs);
[['應申報 Goods to Declare','#c0392b',-2.2],['免申報 Nothing to Declare','#27ae60',2.2]].forEach(([t,col,x])=>{
 box(0.2,4,0.2,steel,x-1.6,2,0,customs,false);box(0.2,4,0.2,steel,x+1.6,2,0,customs,false);box(3.4,0.25,0.25,steel,x,4,0,customs,false);
 const ct=canvasTex(512,96,(c,w,h)=>{c.fillStyle=col;c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 38px '+FONT;c.textAlign='center';c.textBaseline='middle';c.fillText(t,w/2,h/2+2);});
 screen(ct,3.4,0.64,x,4.55,-0.14,Math.PI,customs);screen(ct,3.4,0.64,x,4.55,0.14,0,customs);
 box(3.2,0.04,4,new THREE.MeshBasicMaterial({color:col}),x,0.03,0,customs,false);});
box(1.4,1,3,M(0x2f4858),-5.2,0.5,0,customs);box(1.6,0.08,3.2,M(0xe9e4da),-5.2,1.04,0,customs,false);
add(new THREE.BoxGeometry(0.8,0.5,0.6),M(0x2e86de),-5.2,1.33,0.6,customs);
add(new THREE.BoxGeometry(12,4.5,3),hitMat,-1,2,0,customs,false);
pick(customs,{kind:'customs'});
addAgent({role:'海關人員',static:true,x:34.4,y:FL,z:56,ry:Math.PI/2,shirt:0x2c3e50,pants:0x1b2838,cap:0x1b2838});

/* 智慧服務台與機器人 info desk */
const desk=new THREE.Group();desk.position.set(-14,FL,40);term.add(desk);
cyl(1.9,2,1.1,M(0xf5f6fa),0,0.55,0,desk,28);cyl(2.05,2.05,0.1,M(0x0a7d6b),0,1.12,0,desk,28);
{const isg=canvasTex(512,128,(c,w,h)=>{c.fillStyle='#0a7d6b';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 50px '+FONT;c.textBaseline='middle';c.fillText('i  服務台 Information',22,h/2+2);});
 cyl(0.08,0.08,3.4,steel,0,9.6,0,desk,6,false);screen(isg,4,1,0,7.6,0.03,0,desk);screen(isg,4,1,0,7.6,-0.03,Math.PI,desk);}
function drawFace(c,w,h,mode){c.fillStyle='#071a22';c.fillRect(0,0,w,h);c.fillStyle='#5fd3ff';c.strokeStyle='#5fd3ff';c.lineWidth=7;
 if(mode==='blink'){c.fillRect(26,40,26,6);c.fillRect(76,40,26,6);}else if(mode==='happy'){c.beginPath();c.arc(39,48,13,Math.PI,0);c.stroke();c.beginPath();c.arc(89,48,13,Math.PI,0);c.stroke();}
 else{c.beginPath();c.ellipse(39,40,10,14,0,0,7);c.fill();c.beginPath();c.ellipse(89,40,10,14,0,0,7);c.fill();}}
const face=canvasTex(128,80,(c,w,h)=>drawFace(c,w,h,'open'));let faceMode='open',botTalk=0;
const bot=new THREE.Group();bot.position.set(2.8,0,-0.8);desk.add(bot);
cyl(0.45,0.55,1.1,M(0xffffff,{roughness:.3}),0,0.55,0,bot,20);cyl(0.47,0.47,0.12,M(0x0a7d6b),0,0.9,0,bot,20);
const botHead=new THREE.Group();botHead.position.y=1.5;bot.add(botHead);
add(new THREE.SphereGeometry(0.45,20,14),M(0xffffff,{roughness:.3}),0,0,0,botHead);
{const fm=new THREE.Mesh(new THREE.PlaneGeometry(0.56,0.35),new THREE.MeshBasicMaterial({map:face.t}));fm.position.set(0,0,0.46);botHead.add(fm);
 cyl(0.02,0.02,0.25,steel,0,0.52,0,botHead,6,false);add(new THREE.SphereGeometry(0.07,8,6),new THREE.MeshBasicMaterial({color:0x5fd3ff}),0,0.66,0,botHead,false);}
const botArms=[-1,1].map(k=>{const p=new THREE.Group();p.position.set(k*0.52,1.0,0);bot.add(p);const m=cyl(0.07,0.07,0.6,M(0xdfe6e9),0,-0.3,0,p,8);return p;});
add(new THREE.BoxGeometry(6.5,3,5),hitMat,1,1.4,0,desk,false);
pick(desk,{kind:'infodesk'});
const QA=[['液體可以帶上飛機嗎？','每個容器不超過 100 毫升，全部裝進一個約 1 公升的透明夾鏈袋。Liquids: 100 ml max each, in one clear 1-liter bag.'],
 ['行李限重多少？','經濟艙託運常見為每件 23 公斤，實際以航空公司規定為準。Economy checked bags are usually 23 kg — check your airline.'],
 ['要提早多久到機場？','國際線建議起飛前 2 到 3 小時抵達機場。Arrive 2–3 hours before an international flight.'],
 ['行動電源可以託運嗎？','不行，行動電源與備用鋰電池必須隨身攜帶。Power banks must go in your carry-on bag.'],
 ['捷運站在哪裡？','走出大廳往陸側，機場捷運站在停車場後方的高架月台。The Airport MRT is on the elevated platform beyond the car park.']];

/* 機場捷運 Airport MRT */
const mrt=new THREE.Group();scene.add(mrt);
box(1000,0.8,4.4,concrete,0,7,140,mrt);for(let x=-480;x<=480;x+=24)cyl(0.8,1,6.6,concrete,x,3.3,140,mrt,10);
box(80,0.6,4.6,stone,0,7.4,135.4,mrt);box(84,0.4,8.6,M(0x0a7d6b),0,14,137,mrt);
for(let x=-40;x<=40;x+=10)cyl(0.2,0.2,6.4,steel,x,10.8,133.4,mrt,8,false);
box(80,2.2,0.08,glass,0,8.8,137.7,mrt,false);box(5,7.6,5,concrete,-42,3.8,132,mrt);box(5,7.6,5,M(0x0a7d6b),-42,3.8,132.1,mrt,false).scale.set(1.01,0.3,1.01);
{const ms=canvasTex(1024,96,(c,w,h)=>{c.fillStyle='#14324a';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 56px '+FONT;c.textBaseline='middle';c.fillText('機場捷運  Airport MRT',24,h/2+3);c.fillStyle='#ffd24a';c.textAlign='right';c.fillText('A13',w-24,h/2+3);});screen(ms,24,2.2,0,12.6,132.7,Math.PI,mrt);}
const train=new THREE.Group();scene.add(train);const trainDoors=[];
{const tw=M(0xf5f6fa,{metalness:.4,roughness:.35});for(let i=0;i<4;i++){const cx=-i*14.6;box(14,3.2,3,tw,cx,9.3,0,train);box(14.02,0.5,3.04,M(0x6c2dc7),cx,8.4,0,train,false);box(12,0.9,3.04,M(0x1c2a38,{metalness:.6,roughness:.15}),cx,10,0,train,false);
  [-3.5,3.5].forEach(dx=>{const d=box(1.3,2.3,0.06,M(0xdfe6e9),cx+dx,9.0,-1.53,train,false);trainDoors.push({d,base:cx+dx,s:dx>0?1:-1});});}
 add(new THREE.BoxGeometry(1.2,2.4,2.8),M(0x6c2dc7),7.4,9.2,0,train);add(new THREE.BoxGeometry(60,4,4),hitMat,-22,9.3,0,train,false);}
train.position.z=140;let trainT=0,trainRiders=1860;
pick(train,{kind:'train'});pick(mrt,{kind:'train'});

/* 貨運區 cargo area */
{const ca=add(new THREE.PlaneGeometry(80,90),M(0x9ea3a8),-222,0.031,-15,scene,false);ca.rotation.x=-Math.PI/2;
 const cn=add(new THREE.PlaneGeometry(14,22),M(0x3a3d42),-222,0.046,-70,scene,false);cn.rotation.x=-Math.PI/2;
 mark(yellow,-222,-30,0.35,60);}
const freighter=makePlane(0xff8c00,0x2d3436,1.15);freighter.position.set(-222,0,-26);freighter.rotation.y=-Math.PI/2;
const nosePiv=new THREE.Group();nosePiv.position.set(17.5,6.9,0);freighter.add(nosePiv);
[freighter.userData.nose,freighter.userData.cock].forEach(m=>{m.position.x-=17.5;m.position.y-=6.9;nosePiv.add(m);});
add(new THREE.CylinderGeometry(2.1,2.1,0.1,20),M(0x111111),18.06,4.6,0,freighter,false).rotation.z=Math.PI/2;
let noseOpen=true,noseK=1,uldDone=58;pick(freighter,{kind:'freighter'});
const wh=new THREE.Group();wh.position.set(-222,0,32);scene.add(wh);
box(64,16,22,M(0xc8ced4),0,8,0,wh);box(64,1.2,22.4,M(0xff8c00),0,16.2,0,wh);box(14,10,0.3,M(0x161616),0,5,-11.05,wh,false);
{const ws=canvasTex(1024,128,(c,w,h)=>{c.fillStyle='#2d3436';c.fillRect(0,0,w,h);c.fillStyle='#ff8c00';c.font='900 64px '+FONT;c.textBaseline='middle';c.fillText('貨運站 CARGO TERMINAL',30,h/2+3);});screen(ws,30,3.75,0,12.6,-11.25,Math.PI,wh);}
pick(wh,{kind:'warehouse'});
const kl=new THREE.Group();kl.position.set(-222,0,3);scene.add(kl);
box(3.4,1,6.4,M(0xf1c40f),0,0.9,0,kl);box(3.2,1.6,1.6,M(0x2d3436),0,2.2,2.6,kl);
[[1,2.3],[-1,2.3],[1,-2.3],[-1,-2.3]].forEach(([a,b])=>{const w=cyl(0.45,0.45,0.35,M(0x1a1a1a),a*1.6,0.45,b,kl,10,false);w.rotation.z=Math.PI/2;});
const klPlat=new THREE.Group();kl.add(klPlat);box(3.2,0.3,4.6,M(0x7f8c8d,{metalness:.5}),0,0,-0.7,klPlat);
const scis=[-1,1].map(k=>box(0.12,1,0.12,steel,k*1.3,0,-0.7,kl,false));
const uld=add(new THREE.BoxGeometry(2.6,2.2,3),M(0xb2bec3,{metalness:.6,roughness:.4}),-222,4,-6,scene);
pick(kl,{kind:'kloader'});let klT=0;
const fk=new THREE.Group();fk.position.set(-240,0,13);scene.add(fk);
box(2.2,1.2,1.5,M(0xe67e22),0,1,0,fk);box(1,1.1,1.3,M(0x2d3436),-0.4,2.15,0,fk);box(0.15,3.2,1.2,steel,1.2,1.9,0,fk);
[[0.7,0.7],[0.7,-0.7],[-0.8,0.7],[-0.8,-0.7]].forEach(([a,b])=>{const w=cyl(0.36,0.36,0.25,M(0x1a1a1a),a,0.36,b,fk,10,false);w.rotation.x=Math.PI/2;});
const forks=new THREE.Group();forks.position.set(1.9,0.3,0);fk.add(forks);box(1.3,0.08,1,steel,0,0,0,forks,false);box(1.2,0.18,1.1,M(0x8d6e63),0,0.14,0,forks);
for(let i=0;i<2;i++)add(new THREE.BoxGeometry(0.55,0.6,1),M(pickR([0xd35400,0x2980b9,0x16a085])),-0.3+i*0.6,0.55,0,forks);
pick(fk,{kind:'forklift'});
for(let i=0;i<3;i++)addAgent({role:'地勤',zone:'cargo',x:rnd(-245,-200),z:rnd(-6,12),shirt:0xff7a1a,pants:0x1b2838,vest:true});

/* 動態藝術裝置 kinetic sculpture */
const sculpt=new THREE.Group();sculpt.position.set(26,0,26);term.add(sculpt);
const balls=[],ballM=M(0xd4af37,{metalness:.9,roughness:.25}),ballG=new THREE.SphereGeometry(0.32,14,10);
for(let i=0;i<9;i++)for(let j=0;j<5;j++){const m=new THREE.Mesh(ballG,ballM);m.position.set((i-4)*1.3,9,(j-2)*1.3);m.castShadow=true;sculpt.add(m);balls.push({m,i,j});}
const cabG=new THREE.BufferGeometry(),cabP=new Float32Array(balls.length*6);cabG.setAttribute('position',new THREE.BufferAttribute(cabP,3));
const cables=new THREE.LineSegments(cabG,new THREE.LineBasicMaterial({color:0x8a8a8a}));cables.frustumCulled=false;sculpt.add(cables);
add(new THREE.BoxGeometry(12,6,7),hitMat,0,9,0,sculpt,false);
let sPat=0;const SPAT=['波浪 Wave','漣漪 Ripple','螺旋 Spiral','雨滴 Rain'];
function nextPattern(){sPat=(sPat+1)%SPAT.length;toast('藝術裝置：'+SPAT[sPat]);if(audio&&!muted){const n=Tone.now();try{['G5','C6','E6'].forEach((p,i)=>audio.chime.triggerAttackRelease(p,'16n',n+i*0.09));}catch(e){}}}
pick(sculpt,{kind:'sculpt'});

/* 時間軸 time of day */
$('#tod').addEventListener('input',e=>{hour=+e.target.value;autoTime=false;$('#todAuto').textContent='時光快轉';applySky();});
$('#todAuto').onclick=()=>{autoTime=!autoTime;$('#todAuto').textContent=autoTime?'暫停':'時光快轉';blip(700);};

/* 操控面板新增 */
[{l:()=>noseOpen?'關閉貨機機鼻':'開啟貨機機鼻',f:()=>noseOpen=!noseOpen},{l:()=>autoTime?'暫停時光快轉':'時光快轉',f:()=>$('#todAuto').click()},
 {l:'藝術裝置換圖案',f:nextPattern},{l:'自動通關開門',f:()=>egates.forEach(openGate)}].forEach(c=>{CTL.push(c);const b=document.createElement('button');b.className='mini';b.onclick=()=>{c.f();blip(990);syncCtl();};c.b=b;ctlEl.appendChild(b);});

/* 入境任務 arrival mission */
const MIS_ARR=[{k:'egate',t:'通過自動通關閘門',en:'Pass through the e-Gate',p:V(69.5,5,44)},{k:'carousel',t:'到行李轉盤提領行李',en:'Pick up your baggage',p:V(55,6,48)},{k:'customs',t:'走綠線通過海關',en:'Go through customs',p:V(43,7.5,56)},{k:'infodesk',t:'向服務台詢問交通方式',en:'Ask the information desk',p:V(-14,5.5,40)},{k:'train',t:'搭乘機場捷運離開',en:'Take the Airport MRT',p:V(0,17,138)}];
function syncMisBtns(){const a=$('#misBtn'),b=$('#misBtn2');a.textContent=misOn&&misKind==='dep'?'放棄出境任務':'出境任務';b.textContent=misOn&&misKind==='arr'?'放棄入境任務':'入境任務';a.classList.toggle('on',misOn&&misKind==='dep');b.classList.toggle('on',misOn&&misKind==='arr');}

/* 每幀更新 */
let v3Init=false,accT=0;
function update3(dt){
 if(!v3Init){v3Init=true;applySky();syncMisBtns();}
 if(autoTime){hour=(hour+dt*0.12)%24;accT+=dt;if(accT>0.2){accT=0;applySky();}}
 // e-gates
 egates.forEach(e=>{if(e.t<=0)for(const a of agents){if(a.zone!=='in'||a.static)continue;const p=a.g.position;if(Math.abs(p.x-e.x)<0.5&&p.z>42.3&&p.z<43.6){openGate(e);break;}}
  if(e.t>0){e.t-=dt;if(e.t<=0)e.lm.color.setHex(0xff3b30);}e.open+=((e.t>0?1:0)-e.open)*Math.min(1,dt*6);e.fl.position.x=-0.35-0.55*e.open;e.fr.position.x=0.35+0.55*e.open;});
 // robot at info desk
 {bot.getWorldPosition(tmpW);bot.rotation.y+=angDiff(bot.rotation.y,Math.atan2(camera.position.x-tmpW.x,camera.position.z-tmpW.z))*Math.min(1,dt*3);
  if(botTalk>0)botTalk-=dt;const mode=botTalk>0?'happy':((simT%4)<0.14?'blink':'open');if(mode!==faceMode){faceMode=mode;drawFace(face.x,128,80,mode);face.t.needsUpdate=true;}
  botHead.position.y=1.5+(botTalk>0?Math.abs(Math.sin(simT*10))*0.06:Math.sin(simT*2)*0.015);botArms[1].rotation.z=botTalk>0?2.4+Math.sin(simT*12)*0.4:0.1;botArms[0].rotation.z=-0.1;}
 // MRT train (42 s cycle)
 {trainT+=dt;const T=trainT%42;let x;if(T<12)x=-480+480*(1-Math.pow(1-T/12,2));else if(T<22)x=0;else if(T<34)x=480*Math.pow((T-22)/12,2);else x=999;
  train.visible=T<34;train.position.set(x+22,0,140);const op=T>13&&T<21?sm(Math.min(T-13,21-T)/1.2):0;trainDoors.forEach(o=>o.d.position.x=o.base+o.s*0.72*op);
  if(T>=12&&T-dt<12){trainRiders+=Math.floor(rnd(20,60));if(audio&&!muted&&camera.position.distanceTo(train.position)<260){const n=Tone.now();try{['E5','G#5','B5'].forEach((p,i)=>audio.chime.triggerAttackRelease(p,'16n',n+i*0.15));}catch(e){}}}}
 // freighter nose & cargo loading
 noseK+=((noseOpen?1:0)-noseK)*Math.min(1,dt*0.9);nosePiv.rotation.z=1.25*noseK;
 if(noseK>0.95){klT+=dt;}{const t=klT%22;let pz=3,ph=1.4,uz=-6,uy=4.6,uv=true;
  if(t<2){ph=1.4+2.4*sm(t/2);}else if(t<5){ph=3.8;uz=-6+9*sm((t-2)/3);}else if(t<7){ph=3.8-2.4*sm((t-5)/2);uz=3;}else if(t<13){pz=3+14*sm((t-7)/6);uz=pz;}else if(t<16){pz=17;uz=17+9*sm((t-13)/3);uv=t<15.6;}else if(t<21){pz=17-14*sm((t-16)/5);uv=false;}else{uv=false;}
  kl.position.z=pz;klPlat.position.y=ph;scis.forEach(s=>{s.scale.y=ph;s.position.y=ph/2+0.3;});
  uld.visible=uv;uld.position.set(-222,(t<2?3.8:ph)+1.25,uz);
  if(t>=16&&t-dt<16){uldDone++;uld.material=M(pickR([0xb2bec3,0x74b9ff,0xa29bfe,0xfab1a0]),{metalness:.6,roughness:.4});}}
 // forklift
 {const p=(simT*0.06)%2,u=p<1?p:2-p;fk.position.x=-248+46*sm(u);forks.position.y=0.3+1.8*clamp(1-Math.min(u,1-u)*10,0,1);}
 // sculpture
 balls.forEach(b=>{const x=b.i-4,z=b.j-2,r=Math.hypot(x,z);let y;
  if(sPat===0)y=Math.sin(simT*1.5+x*0.6);else if(sPat===1)y=Math.sin(simT*2-r*0.9);else if(sPat===2)y=Math.sin(simT*1.5+Math.atan2(z,x)*2+r*0.3);else y=Math.sin(simT*3+((b.i*7+b.j*13)%10));
  const py=8.6+y*1.1,k=(b.i*5+b.j)*6;b.m.position.y=py;cabP[k]=b.m.position.x;cabP[k+1]=13.5;cabP[k+2]=b.m.position.z;cabP[k+3]=b.m.position.x;cabP[k+4]=py+0.3;cabP[k+5]=b.m.position.z;});
 cabG.attributes.position.needsUpdate=true;cables.visible=roofOn;
}

/* ========== v4：塔台無線電、登機排隊、電動車、檢疫犬、公務機試車、打卡點、雷雨、望遠鏡、落地燈 ========== */
ROLE_EN['檢疫人員']='Quarantine Officer';QUOTES['檢疫人員']=['肉製品和新鮮水果不能帶入境喔。','牠叫小黑，是最認真的同事！'];

/* 塔台無線電 ATC radio */
const atcLog=[];let atcSpeak=false;
function windStr(){const d=(Math.round(wind.dir/10)*10)%360||360;return String(d).padStart(3,'0')+' degrees '+Math.round(wind.kt)+' knots';}
function radio(who,en,zh,speak=true){atcLog.unshift({t:nowStr(true),who,en,zh});if(atcLog.length>10)atcLog.pop();renderAtc();
 if(speak&&atcSpeak&&audio&&!muted&&window.speechSynthesis){try{const u=new SpeechSynthesisUtterance(en);u.lang='en-US';u.rate=1.08;u.pitch=/TWR|GND|APP/.test(who)?0.85:1.2;speechSynthesis.speak(u);}catch(e){}}}
function renderAtc(){const el=$('#atcLog');el.innerHTML=atcLog.map(l=>'<li><span class="who'+(/TWR|GND|APP/.test(l.who)?' ctl':'')+'">'+esc(l.who)+'</span><span class="tm">'+esc(l.t)+'</span><div>'+esc(l.en)+'</div><small>'+esc(l.zh)+'</small></li>').join('');}
const ATC={0:[['TWR',()=>'Formosa 288, wind '+windStr()+', runway 09, cleared to land.','福爾摩沙 288，報風向風速，跑道 09 許可落地。'],['FA 288','Cleared to land runway 09, Formosa 288.','複誦：跑道 09 許可落地。']],
 2:[['TWR','Formosa 288, vacate via Bravo, contact Ground 121.9.','由 B 滑行道脫離跑道，聯絡地面管制 121.9。'],['FA 288','Vacate via Bravo, Ground 121.9, Formosa 288.','複誦：由 B 脫離，聯絡地面。']],
 3:[['GND','Formosa 288, taxi to holding point runway 09 via Alpha.','經 A 滑行道滑行到 09 跑道等待點。'],['FA 288','Taxi holding point runway 09 via Alpha, Formosa 288.','複誦滑行指示。']],
 7:[['TWR','Formosa 288, runway 09, line up and wait.','進入 09 跑道對正並等待。'],['FA 288','Line up and wait runway 09, Formosa 288.','複誦：進跑道等待。']],
 9:[['TWR',()=>'Formosa 288, wind '+windStr()+', runway 09, cleared for takeoff.','報風向風速，跑道 09 許可起飛。'],['FA 288','Cleared for takeoff runway 09, Formosa 288.','複誦：許可起飛。']],
 11:[['TWR','Formosa 288, contact Departure 125.1. Good day.','請聯絡離場管制 125.1，再見。'],['FA 288','Departure 125.1, good day, Formosa 288.','複誦：離場台 125.1，再見。']]};
function atcPhase(i){const L=ATC[i];if(!L||!started)return;L.forEach((l,k)=>setTimeout(()=>radio(l[0],typeof l[1]==='function'?l[1]():l[1],l[2]),k*2800));}
function toggleAtcSpeak(){atcSpeak=!atcSpeak;$('#atcSpk').textContent='英語播報：'+(atcSpeak?'開':'關');if(atcSpeak&&(!audio||muted))toast('請先開啟音效，才聽得到英語無線電');else toast(atcSpeak?'已開啟英語無線電播報':'已關閉英語無線電播報');}
$('#atcSpk').onclick=()=>{toggleAtcSpeak();blip(700);};
let atcHoldT=40;

/* A1 登機排隊 boarding */
let boardState='wait',boardT=0;const boarders=[];
for(let i=0;i<8;i++){const x=-64+i*2.4;boarders.push(addAgent({role:'旅客',zone:'in',static:true,x,y:FL,z:25,ry:Math.PI,shirt:pickR(shirtC),bag:Math.random()<.7,home:{x,z:25}}));}
boarders.forEach(a=>a.flight=flights[0]);
function startBoarding(){if(boardState!=='wait')return;boardState='go';annI=0;announce();boarders.forEach((a,i)=>{a.static=false;a.wait=1.5+i*1.6;a.path=[v2(-53.5,21.2),v2(-50.6,21.2),v2(-50.6,19.7)];a.target=null;a.speed=1.3;});toast('FA 101 開始登機，旅客依序通過登機門');}

/* 電動接駁車 buggy */
const buggy=new THREE.Group();buggy.position.set(-76,FL,34.2);term.add(buggy);
box(3,0.6,1.5,M(0xffffff),0,0.6,0,buggy);box(3.1,0.12,1.6,M(0x0a7d6b),0,0.95,0,buggy,false);
box(0.5,0.55,1.3,M(0x2d3436),0.6,1.25,0,buggy,false);box(0.5,0.55,1.3,M(0x2d3436),-0.6,1.25,0,buggy,false);
box(3.2,0.08,1.6,M(0x0a7d6b),0,2.55,0,buggy);[[1.4,0.7],[1.4,-0.7],[-1.4,0.7],[-1.4,-0.7]].forEach(([a,b])=>cyl(0.04,0.04,1.6,steel,a,1.75,b,buggy,6,false));
[[1,0.75],[1,-0.75],[-1,0.75],[-1,-0.75]].forEach(([a,b])=>{const w=cyl(0.28,0.28,0.2,M(0x1a1a1a),a,0.28,b,buggy,10,false);w.rotation.x=Math.PI/2;});
const bugLight=new THREE.MeshBasicMaterial({color:0xffaa00});add(new THREE.SphereGeometry(0.16,8,6),bugLight,0,2.7,0,buggy,false);
[[0.75,0,0x0a7d6b],[-0.45,0.35,0xe74c3c],[-0.45,-0.35,0x3498db]].forEach(([x,z,c])=>{const p=makePerson({shirt:c});p.g.position.set(x,0.35,z);p.g.rotation.y=Math.PI/2;p.g.scale.setScalar(1.1);p.legL.rotation.x=p.legR.rotation.x=-1.4;buggy.add(p.g);});
add(new THREE.BoxGeometry(3.6,3,2.2),hitMat,0,1.4,0,buggy,false);
const bug={dir:1,pause:0,hd:0};let riding=null;pick(buggy,{kind:'buggy'});
function startRide(){exitScope();riding=true;povAgent=null;followOn=false;tween=null;controls.enabled=false;setRoof(true);toast('搭乘電動接駁車（按任一視角按鈕下車）');}
function stopRide(){riding=null;controls.enabled=true;}

/* 檢疫犬 detector dog */
const dog=new THREE.Group();dog.scale.setScalar(1.6);term.add(dog);
const dBrown=M(0x9c5a2b),dWhite=M(0xf3efe6),dBlack=M(0x2b1d14);
const dBody=new THREE.Group();dog.add(dBody);
box(0.9,0.38,0.38,dBrown,0,0.55,0,dBody);box(0.5,0.1,0.4,dBlack,-0.05,0.75,0,dBody,false);box(0.8,0.12,0.34,dWhite,0,0.38,0,dBody,false);
box(0.06,0.1,0.42,M(0xd63031),0.4,0.72,0,dBody,false);
const dHead=new THREE.Group();dHead.position.set(0.5,0.78,0);dBody.add(dHead);
box(0.32,0.28,0.28,dBrown,0.05,0,0,dHead);box(0.2,0.14,0.18,dWhite,0.24,-0.06,0,dHead,false);box(0.06,0.06,0.08,dBlack,0.35,-0.02,0,dHead,false);
[-1,1].forEach(k=>{const e=box(0.12,0.26,0.05,dBlack,0,-0.08,k*0.16,dHead,false);e.rotation.x=k*0.15;});
const dTail=new THREE.Group();dTail.position.set(-0.45,0.68,0);dBody.add(dTail);{const t=box(0.07,0.32,0.07,dBrown,0,0.16,0,dTail,false);dTail.rotation.z=0.5;box(0.075,0.09,0.075,dWhite,0,0.33,0,dTail,false);}
const dLegs=[[0.3,0.13],[0.3,-0.13],[-0.3,0.13],[-0.3,-0.13]].map(([x,z])=>{const p=new THREE.Group();p.position.set(x,0.42,z);dBody.add(p);const m=new THREE.Mesh(new THREE.CylinderGeometry(0.055,0.045,0.42,6),dBrown);m.position.y=-0.21;m.castShadow=true;p.add(m);return p;});
add(new THREE.BoxGeometry(1.4,1.2,0.9),hitMat,0,0.6,0,dog,false);
const dogS={a:0,sniff:0,pat:0,finds:3,next:6};pick(dog,{kind:'dog'});
const handler=addAgent({role:'檢疫人員',static:true,x:55,y:FL,z:58,shirt:0x2d6a4f,pants:0x1b2838,cap:0x1b2838});
const leashG=new THREE.BufferGeometry();leashG.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3));
const leash=new THREE.Line(leashG,new THREE.LineBasicMaterial({color:0xd63031}));leash.frustumCulled=false;scene.add(leash);
function patDog(){dogS.pat=2.5;toast('小黑：汪汪！🐶');if(audio&&!muted){const n=Tone.now();try{audio.syn.triggerAttackRelease(330,'32n',n);audio.syn.triggerAttackRelease(392,'32n',n+0.18);}catch(e){}}}

/* 公務機拖出試車 tow bizjet */
const towTug=new THREE.Group();hangar.add(towTug);box(3,1,2,M(0xf1c40f),0,0.8,0,towTug);box(1.2,0.9,1.6,M(0x2d3436),0.6,1.6,0,towTug,false);
[[1,0.9],[1,-0.9],[-1,0.9],[-1,-0.9]].forEach(([a,b])=>{const w=cyl(0.35,0.35,0.25,M(0x1a1a1a),a,0.35,b,towTug,10,false);w.rotation.x=Math.PI/2;});
towTug.rotation.y=Math.PI/2;towTug.position.set(0,0,14.5);
const tow={t:-1};
function startTow(){if(tow.t>=0)return;if(!hangarOpen)hangarOpen=true;tow.t=0;toast('拖車把公務機拖出機庫，準備試車');}

/* 打卡點 TAIWAN letters */
const FONT5={T:['#####','..#..','..#..','..#..','..#..'],A:['.###.','#...#','#####','#...#','#...#'],I:['#####','..#..','..#..','..#..','#####'],W:['#...#','#...#','#.#.#','##.##','#...#'],N:['#...#','##..#','#.#.#','#..##','#...#']};
const photoG=new THREE.Group();scene.add(photoG);
{const word='TAIWAN',cols=[0xff6f59,0xffd24a,0x3ddc84,0x5fd3ff,0xa29bfe,0xff9ff3],cells=[];
 [...word].forEach((ch,li)=>FONT5[ch].forEach((row,r)=>[...row].forEach((c,ci)=>{if(c==='#')cells.push([li,r,ci]);})));
 const im=new THREE.InstancedMesh(new THREE.BoxGeometry(0.86,0.86,0.86),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.5}),cells.length);
 const d=new THREE.Object3D(),col=new THREE.Color();cells.forEach(([li,r,ci],i)=>{d.position.set(124-(li*6+ci)*0.9,(4-r)*0.9+1.05,65.2);d.updateMatrix();im.setMatrixAt(i,d.matrix);im.setColorAt(i,col.setHex(cols[li]));});
 im.castShadow=true;photoG.add(im);box(34,0.6,1.6,M(0x2d3436),108.2,0.3,65.2,photoG);}
const posers=[addAgent({role:'旅客',static:true,x:110,z:67.4,ry:0,shirt:0xff6f59,bag:true}),addAgent({role:'旅客',static:true,x:106.5,z:67.4,ry:0,shirt:0x5fd3ff})];
const photographer=addAgent({role:'旅客',static:true,x:108.2,z:70.6,ry:Math.PI,shirt:0x2d3436});
const camFlash=new THREE.MeshBasicMaterial({color:0xffffff});const camFlashM=add(new THREE.SphereGeometry(0.25,8,6),camFlash,108.2,2.4,70,scene,false);camFlashM.visible=false;
let flashT=0,autoSnap=7,photos=128;pick(photoG,{kind:'photo'});
function snapPhoto(){const p=V(108,3,66);if(camera.position.distanceTo(p)>90)flyTo([108,7,86],[108,3,66],1.2);setTimeout(()=>{const f=$('#flash');f.style.transition='none';f.style.opacity='.85';void f.offsetWidth;f.style.transition='opacity .5s';f.style.opacity='0';
 photos++;posers.forEach(a=>{a.wave=2.5;});camFlashM.visible=true;flashT=0.15;if(audio&&!muted){try{audio.beep.triggerAttackRelease(2400,'64n');}catch(e){}}toast('喀嚓！已拍下「TAIWAN」紀念照 📸');},camera.position.distanceTo(p)>90?1300:50);}

/* 雷雨 lightning */
const boltG=new THREE.BufferGeometry();boltG.setAttribute('position',new THREE.BufferAttribute(new Float32Array(30),3));
const bolt=new THREE.Line(boltG,new THREE.LineBasicMaterial({color:0xeef4ff}));bolt.visible=false;bolt.frustumCulled=false;scene.add(bolt);
let nextBolt=6,boltT=0;
function strike(){const a=boltG.attributes.position.array,x0=rnd(-700,700),z0=rnd(-800,-350);for(let i=0;i<10;i++){a[i*3]=x0+rnd(-25,25)*i/3;a[i*3+1]=320-i*35.5;a[i*3+2]=z0+rnd(-15,15);}boltG.attributes.position.needsUpdate=true;
 bolt.visible=true;boltT=0.2;hemi.intensity+=2.2;scene.background.setHex(0xc9d6ef);
 setTimeout(()=>{if(audio&&!muted&&audio.thunder){try{audio.thunder.triggerAttackRelease('1n');}catch(e){}}},rnd(500,1800));}

/* 觀景台望遠鏡 telescope */
const scopeG=new THREE.Group();scopeG.position.set(84,FL+9.175,53.2);term.add(scopeG);
cyl(0.08,0.12,1.2,steel,0,0.6,0,scopeG,8);{const tb=cyl(0.18,0.24,1.1,M(0x2e86de,{metalness:.5}),0,1.35,-0.2,scopeG,12);tb.rotation.x=Math.PI/2-0.15;}
add(new THREE.BoxGeometry(1.5,2,1.5),hitMat,0,1,0,scopeG,false);pick(scopeG,{kind:'telescope'});
let scopeOn=false;
function startScope(){riding=null;povAgent=null;followOn=false;tween=null;scopeOn=true;controls.enabled=false;setRoof(false);$('#scope').style.display='block';toast('望遠鏡模式：自動追蹤 FA 288（按任一視角按鈕離開）');}
function exitScope(){if(!scopeOn)return;scopeOn=false;camera.fov=50;camera.updateProjectionMatrix();$('#scope').style.display='none';controls.enabled=true;}

/* 夜間落地燈 landing lights */
const llMat=new THREE.MeshBasicMaterial({color:0xfff3c8,transparent:true,opacity:.1,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
const llGeo=new THREE.ConeGeometry(7,70,20,1,true);llGeo.rotateZ(Math.PI/2);llGeo.translate(57,3.5,0);
const ll=new THREE.Mesh(llGeo,llMat);ll.visible=false;mover.add(ll);
const llDot=add(new THREE.SphereGeometry(0.5,8,6),new THREE.MeshBasicMaterial({color:0xffffff}),20.6,3.6,0,mover,false);llDot.visible=false;

/* 操控面板新增 */
[{l:()=>boardState==='wait'?'A1 開始登機':'登機進行中…',f:startBoarding},{l:()=>tow.t>=0?'公務機試車中…':'拖出公務機試車',f:startTow},
 {l:()=>riding?'下車':'搭乘電動車',f:()=>riding?stopRide():startRide()},{l:()=>scopeOn?'離開望遠鏡':'觀景台望遠鏡',f:()=>scopeOn?exitScope():startScope()},
 {l:()=>atcSpeak?'英語無線電：開':'英語無線電：關',f:toggleAtcSpeak},{l:'拍 TAIWAN 紀念照',f:snapPhoto},{l:'摸摸檢疫犬',f:()=>{const p=dog.position;if(camera.position.distanceTo(p)>60)flyTo([p.x+6,8,p.z-8],[p.x,1,p.z],1.2);patDog();}}]
 .forEach(c=>{CTL.push(c);const b=document.createElement('button');b.className='mini';b.onclick=()=>{c.f();blip(990);syncCtl();};c.b=b;ctlEl.appendChild(b);});

function extraActs(d,r){const k=d.kind;
 if(k==='tower')r.acts=(r.acts||[]).concat([{l:()=>atcSpeak?'關閉英語無線電':'收聽英語無線電',f:()=>{toggleAtcSpeak();openTab('radar');}}]);
 if(k==='gate'&&d.gi===0)r.acts=(r.acts||[]).concat([{l:()=>boardState==='wait'?'開始登機':'登機進行中…',f:startBoarding}]);
 if(k==='hangar')r.acts=(r.acts||[]).concat([{l:()=>tow.t>=0?'試車中…':'拖出公務機試車',f:startTow}]);}

/* 每幀更新 */
let v4Init=false;
function update4(dt){
 if(!v4Init){v4Init=true;radio('TWR','Formosa Tower: runway 09 in use, QNH 1013.','塔台廣播：使用跑道 09，修正海壓 1013。',false);}
 if(started){atcHoldT-=dt;if(atcHoldT<=0){atcHoldT=60;radio('APP','Blue Bird 777, continue holding, expect approach in 10 minutes.','藍鵲 777，繼續等待，預計 10 分鐘後進場。');setTimeout(()=>radio('BL 777','Continue holding, Blue Bird 777.','複誦：繼續等待。'),2800);}}
 // boarding
 if(boardState==='go'){boarders.forEach(a=>{if(a.g.visible&&!a.static&&!a.path.length&&!a.target&&Math.hypot(a.g.position.x+50.6,a.g.position.z-19.7)<0.6){a.g.visible=false;a.static=true;a.g.position.y=-50;flightA.board=Math.min(99,flightA.board+8);}});
  if(boarders.every(a=>!a.g.visible)){boardState='done';boardT=0;toast('FA 101 旅客登機完成，準備關艙門');}}
 else if(boardState==='done'){boardT+=dt;if(boardT>25){boarders.forEach(a=>{a.g.visible=true;a.g.position.set(a.home.x,FL,a.home.z);a.g.rotation.y=Math.PI;});boardState='wait';flightA.board=15;}}
 // buggy
 {const p=buggy.position;if(bug.pause>0){bug.pause-=dt;}else{p.x+=bug.dir*3.2*dt;if(p.x>60||p.x<-76){p.x=clamp(p.x,-76,60);bug.dir*=-1;bug.pause=2.5;if(audio&&!muted&&camera.position.distanceTo(p)<60){try{audio.beep.triggerAttackRelease(880,'16n');}catch(e){}}}}
  bug.hd+=angDiff(bug.hd,bug.dir>0?0:Math.PI)*Math.min(1,dt*1.6);buggy.rotation.y=bug.hd;bugLight.color.setHex((simT%0.6)<0.3?0xffaa00:0x442200);
  if(riding){const fx=Math.cos(bug.hd),fz=-Math.sin(bug.hd);camera.position.lerp(tmpW.set(p.x-fx*5.5,p.y+3.4,p.z-fz*5.5),Math.min(1,dt*4));controls.target.lerp(V(p.x+fx*8,p.y+1.6,p.z+fz*8),Math.min(1,dt*4));}}
 // dog & handler
 {const walking=dogS.sniff<=0&&dogS.pat<=0;dogS.next-=dt;if(walking&&dogS.next<=0){dogS.sniff=3;dogS.next=rnd(7,14);if(Math.random()<.25){dogS.finds++;toast('檢疫犬小黑坐下示警：發現可疑肉製品！');}}
  if(dogS.sniff>0)dogS.sniff-=dt;if(dogS.pat>0)dogS.pat-=dt;if(walking)dogS.a+=dt*0.16;
  const a=dogS.a,r=9.8,x=55+Math.cos(a)*r,z=48+Math.sin(a)*r;dog.position.set(x,FL,z);dog.rotation.y=Math.atan2(-Math.cos(a),-Math.sin(a));
  const ph=simT*9;dLegs.forEach((l,i)=>l.rotation.z=walking?Math.sin(ph+(i%2?Math.PI:0)+(i>1?Math.PI/2:0))*0.5:0);
  dHead.rotation.z=dogS.sniff>0?-0.45+Math.sin(simT*14)*0.05:0;dTail.rotation.x=Math.sin(simT*(dogS.pat>0?28:dogS.sniff>0?18:8))*0.5;
  dBody.position.y=dogS.pat>0?Math.abs(Math.sin(simT*9))*0.18:0;dBody.rotation.z=dogS.sniff>0&&dogS.finds%2?0:0;
  const ha=a-0.17,hx=55+Math.cos(ha)*10.6,hz=48+Math.sin(ha)*10.6;handler.g.position.set(hx,FL,hz);handler.g.rotation.y=Math.atan2(-Math.sin(ha),Math.cos(ha));
  handler.legL.rotation.x=walking?Math.sin(simT*5)*0.45:0;handler.legR.rotation.x=-handler.legL.rotation.x;
  const la=leashG.attributes.position.array;la[0]=hx;la[1]=FL+1.6;la[2]=hz;la[3]=x+Math.cos(dog.rotation.y)*0.6;la[4]=FL+1.15;la[5]=z-Math.sin(dog.rotation.y)*0.6;leashG.attributes.position.needsUpdate=true;}
 // tow bizjet
 if(tow.t>=0){tow.t+=dt;const t=tow.t,e=t<16?sm(t/16):t<28?1:t<44?1-sm((t-28)/16):0;bizjet.position.z=-44*e;towTug.position.z=bizjet.position.z+14.5;
  if(t>=16&&t-dt<16)toast('公務機引擎試車中');if(t>=28&&t-dt<28)toast('試車完成，拖回機庫');if(t>=44){tow.t=-1;}}
 // photo spot
 autoSnap-=dt;if(autoSnap<=0){autoSnap=rnd(6,10);camFlashM.visible=true;flashT=0.12;posers[Math.floor(rnd(0,2))].wave=1.6;}
 if(flashT>0){flashT-=dt;if(flashT<=0)camFlashM.visible=false;}
 // lightning
 if(raining){nextBolt-=dt;if(nextBolt<=0){nextBolt=rnd(7,15);strike();}}
 if(boltT>0){boltT-=dt;if(boltT<=0){bolt.visible=false;applySky();}}
 // telescope
 if(scopeOn){camera.position.set(80,FL+11.3,16.4);const tp=mover.visible?mover.position:holder.position;controls.target.lerp(tmpW.set(tp.x,tp.y+5,tp.z),Math.min(1,dt*3));const dd=camera.position.distanceTo(controls.target);camera.fov=clamp(2*Math.atan(26/dd)*180/Math.PI,3,40);camera.updateProjectionMatrix();}
 // landing lights
 ll.visible=llDot.visible=night&&mover.visible&&[0,1,7,8,9,10,11].includes(lastSeg);
}

/* ---------- HUD: tabs ---------- */
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('on',x===b));document.querySelectorAll('.pane').forEach(p=>p.classList.toggle('on',p.id==='p-'+b.dataset.t));blip(660);});
const dash=$('#dash');
function setDashMin(m){dash.classList.toggle('min',m);$('#dashMin').textContent=m?'展開':'收合';$('#dashMin').setAttribute('aria-expanded',String(!m));if(innerWidth>760){document.querySelectorAll('#dash .tabs,#dash .pane.on').forEach(e=>e.style.display=m?'none':'');}}
$('#dashMin').onclick=()=>setDashMin(!dash.classList.contains('min'));
if(innerWidth<=760||innerHeight<=520)setDashMin(true);

/* ---------- audio (Tone.js) ---------- */
let audio=null,muted=false;
function initAudio(){if(audio||typeof Tone==='undefined')return;try{
 const master=new Tone.Gain(0.8).toDestination();
 const amb=new Tone.Noise('brown').start(),ambF=new Tone.Filter(420,'lowpass'),ambG=new Tone.Gain(0.05);amb.chain(ambF,ambG,master);
 const eng=new Tone.Noise('pink').start(),engF=new Tone.Filter(300,'lowpass'),engG=new Tone.Gain(0);eng.chain(engF,engG,master);
 const wh=new Tone.Oscillator(900,'sawtooth').start(),whF=new Tone.Filter(2400,'lowpass'),whG=new Tone.Gain(0);wh.chain(whF,whG,master);
 const belt=new Tone.Noise('white').start(),beltF=new Tone.Filter({frequency:1200,type:'bandpass',Q:2}),beltG=new Tone.Gain(0);belt.chain(beltF,beltG,master);
 const chime=new Tone.PolySynth(Tone.Synth,{oscillator:{type:'sine'},envelope:{attack:0.01,decay:1.1,sustain:0.05,release:1.4}});chime.connect(new Tone.Gain(0.22).connect(master));
 const syn=new Tone.Synth({oscillator:{type:'triangle'},envelope:{attack:0.004,decay:0.12,sustain:0,release:0.08}});syn.connect(new Tone.Gain(0.18).connect(master));
 const beep=new Tone.Synth({oscillator:{type:'square'},envelope:{attack:0.002,decay:0.15,sustain:0,release:0.05}});beep.connect(new Tone.Gain(0.06).connect(master));
 const sirO=new Tone.Oscillator(700,'triangle').start(),sirG=new Tone.Gain(0);sirO.connect(sirG);sirG.connect(master);new Tone.LFO(0.8,550,1050).start().connect(sirO.frequency);
 const heliN=new Tone.Noise('brown').start(),heliF=new Tone.Filter(260,'lowpass'),heliAM=new Tone.Gain(0),heliG=new Tone.Gain(0),heliL=new Tone.LFO(10,0,1).start();heliL.connect(heliAM.gain);heliN.chain(heliF,heliAM,heliG,master);
 const rainN=new Tone.Noise('white').start(),rainF=new Tone.Filter(2500,'highpass'),rainG=new Tone.Gain(0);rainN.chain(rainF,rainG,master);
 const thunder=new Tone.NoiseSynth({noise:{type:'brown'},envelope:{attack:0.03,decay:2.6,sustain:0,release:0.4}});thunder.chain(new Tone.Filter(380,'lowpass'),new Tone.Gain(0.9),master);
 audio={master,engG,engF,whG,wh,beltG,chime,syn,beep,sirG,heliG,heliL,rainG,thunder};}catch(e){audio=null;}}
function blip(f=880){if(audio&&!muted){try{audio.syn.triggerAttackRelease(f,'32n');}catch(e){}}}
function beepS(ok){if(audio&&!muted){try{audio.beep.triggerAttackRelease(ok?1320:440,ok?'32n':'8n');}catch(e){}}}
const ANN=['福爾摩沙航空 FA101 前往東京成田的旅客，請至 A1 登機門登機。','藍鵲航空 BL330 前往新加坡的班機，已於 A3 登機門開始登機。','提醒您，請隨時看管好您的隨身行李，勿替陌生人攜帶物品。','FA087 前往洛杉磯的班機延誤，新的起飛時間請留意航班資訊看板。','行李轉盤 3 號，FA102 自東京抵達的行李開始提領。'];
let annI=0,annNext=25;
function announce(){const t=ANN[annI++%ANN.length];$('#tickText').textContent='📢 '+t;const s=$('#tickText');s.style.animation='none';void s.offsetWidth;s.style.animation='';
 if(audio&&!muted){const n=Tone.now();try{['E5','C5','D5','G4'].forEach((p,i)=>audio.chime.triggerAttackRelease(p,'4n',n+i*0.42));}catch(e){}
  if(!(tour&&tour.on))setTimeout(()=>{if(!muted)sayV(t,{interrupt:true});},1900);}
 annNext=simT+45;}

/* ---------- start overlay ---------- */
let started=false;
function begin(sound){$('#start').style.display='none';started=true;canvas.focus();Speech.unlock();
 if(sound&&typeof Tone!=='undefined'){Tone.start().then(()=>{initAudio();}).catch(()=>{});}
 if(!sound){muted=true;Speech.setMuted(true);$('#bSnd').textContent='音效：關';}
 else setTimeout(()=>sayV('歡迎蒞臨福爾摩沙國際機場。點擊人物、飛機與設備即可互動，也可以按下語音導覽，由我帶你參觀。'),800);
 toast('拖曳旋轉、滾輪或雙指縮放，點擊物件互動');}
$('#go').onclick=()=>begin(true);$('#goMute').onclick=()=>begin(false);

/* ---------- toolbar ---------- */
let tween=null,followOn=false,roofOn=true,night=false;
const VIEWS={all:[[230,170,-330],[0,0,-20]],term:[[10,62,-8],[0,0,40]],gate:[[-100,24,-34],[-50,4,-2]],rwy:[[-290,22,-165],[-150,4,-120]],twr:[[136,59,-30],[-20,0,-110]],land:[[70,28,150],[0,2,72]],mrt:[[75,24,100],[0,9,138]],cargo:[[-300,38,-55],[-222,4,0]],arr:[[46,30,18],[58,2,50]]};
function flyTo(p,t,d=1.6){tween={fp:camera.position.clone(),tp:V(...p),ft:controls.target.clone(),tt:V(...t),k:0,d};}
function setRoof(on){roofOn=on;roof.visible=on;$('#bRoof').textContent='屋頂：'+(on?'顯示':'隱藏');}
document.querySelectorAll('#bar [data-v]').forEach(b=>b.onclick=()=>{const v=b.dataset.v;blip(740);
 document.querySelectorAll('#bar [data-v]').forEach(x=>x.classList.toggle('on',x===b));
 povAgent=null;riding=null;exitScope();controls.enabled=true;stopTour();stopDrive();stopFun();stop9();if(v==='pov'){startPov();return;}
 if(v==='follow'){followOn=true;const p=mover.position;flyTo([p.x-60,p.y+30,p.z-55],[p.x,p.y+4,p.z],1.2);showInfo(infoFor({kind:'mover'}));return;}
 followOn=false;if(v==='term'||v==='museum')setRoof(false);if(v==='all'&&!roofOn)setRoof(true);flyTo(...VIEWS[v]);});
$('#bRoof').onclick=()=>{setRoof(!roofOn);blip(600);};
$('#bNight').onclick=()=>{setNight(!night);blip(520);};
$('#bAnn').onclick=()=>{announce();};
$('#bSnd').onclick=()=>{Speech.unlock();if(!audio&&typeof Tone!=='undefined'){Tone.start().then(()=>{initAudio();muted=false;Speech.setMuted(false);$('#bSnd').textContent='音效：開';}).catch(()=>{});return;}muted=!muted;Speech.setMuted(muted);$('#bSnd').textContent='音效：'+(muted?'關':'開');if(audio)audio.master.gain.rampTo(muted?0:0.8,0.3);if(muted&&window.speechSynthesis)speechSynthesis.cancel();};
$('#bQual').onclick=()=>{qual=QUALS[(QUALS.indexOf(qual)+1)%QUALS.length];try{localStorage.setItem('airport3d.qual',qual);}catch(e){}applyQual();toast('畫質：'+QN[qual]+(qual==='low'?'（關閉陰影、省電）':''));blip(600);};
$('#bFull').onclick=()=>{const d=document,el=d.documentElement;try{if(d.fullscreenElement||d.webkitFullscreenElement){(d.exitFullscreen||d.webkitExitFullscreen).call(d);}else{(el.requestFullscreen||el.webkitRequestFullscreen).call(el);}}catch(e){toast('此瀏覽器不支援全螢幕');}};
if(!(document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen))$('#bFull').hidden=true;
document.addEventListener('fullscreenchange',()=>{$('#bFull').textContent=document.fullscreenElement?'離開全螢幕':'全螢幕';});
controls.addEventListener('start',()=>{tween=null;});
function setNight(n){hour=n?21.5:13;autoTime=false;applySky();}
function setNightOld(n){night=n;$('#bNight').textContent=n?'切換白天':'切換夜晚';
 
 applySky();sun.color.setHex(n?0x8fa8ff:0xfff0d8);
 nightLights.forEach(l=>l.intensity=n?0.55:0);ceilStrip.emissiveIntensity=n?1.6:.4;
 edgeMat.color.setHex(n?0xfff4d0:0xdddddd);}
let toastT=0;function toast(s){const t=$('#toast');t.textContent=s;t.style.display='block';toastT=3.2;}
window.appToast=toast;

/* ---------- info card ---------- */
let cardLive=null,selected=null;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function showInfo(inf){if(!inf)return;cardLive=inf;renderCard();$('#card').hidden=false;}
function renderCard(){const inf=cardLive;if(!inf)return;const rows=inf.rows?inf.rows():[];
 $('#cardBody').innerHTML='<h3>'+esc(inf.title)+'</h3>'+(inf.en?'<div class="en">'+esc(inf.en)+'</div>':'')+'<div class="sub">'+esc(inf.sub||'')+'</div>'+(inf.quote?'<div class="q">「'+esc(inf.quote)+'」</div>':'')+
 '<dl class="kv">'+rows.map(r=>'<dt>'+esc(r[0])+'</dt><dd>'+esc(r[1])+'</dd>').join('')+'</dl>'+
 '<div class="acts"><button class="mini say" data-say="1">🔊 朗讀</button>'+(inf.acts||[]).map((a,i)=>'<button class="mini" data-a="'+i+'">'+esc(typeof a.l==='function'?a.l():a.l)+'</button>').join('')+'</div>';
 $('#cardBody').querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{inf.acts[+b.dataset.a].f();blip(990);renderCard();});
 $('#cardBody').querySelector('[data-say]').onclick=()=>speakCard(inf);}
function speakCard(inf){const rows=(inf.rows?inf.rows():[]).slice(0,5).map(r=>r[0]+'，'+r[1]).join('。');
 const t=[inf.title,inf.sub,inf.quote?zhPart(inf.quote):'',rows].filter(Boolean).join('。').replace(/·/g,'，');
 if(!started||muted){toast('請先開啟音效才能朗讀');return;}sayV(t,{interrupt:true,gender:inf.voice});}
$('#cardX').onclick=()=>{$('#card').hidden=true;cardLive=null;selected=null;};
let movS={phase:'',alt:0,kt:0,hdg:0},holdS={alt:0,kt:0,hdg:0};
let wind={dir:85,kt:10,temp:24,vis:10,qnh:1013};
let ops={landings:142,takeoffs:139,flights:281};
function infoFor(d){const r=infoFor0(d)||infoFor5(d)||infoFor6(d)||infoFor7(d)||infoFor8(d)||infoFor9(d);if(r&&r.en===undefined)r.en=d.kind==="person"?(ROLE_EN[d.a.role]||""):(EN[d.kind]||"");if(r){extraActs(d,r);extraActs7(d,r);}return r;}
function infoFor0(d){const k=d.kind;
 if(k==='person'){const a=d.a;return {title:a.name,sub:a.role+(a.role==='旅客'?' · 搭乘 '+a.flight.no+' 往 '+a.flight.to:''),quote:a.quote,
   rows:()=>[['位置',a.zone==='ap'?'停機坪':a.zone==='land'?'陸側車道':'航廈'],['狀態',a.wave>0?'揮手打招呼':a.static?'值勤中':(a.wait>0?'停留':'步行中')]].concat(a.role==='旅客'?[['登機門',a.flight.g],['航班狀態',ST[a.flight.s]]]:[]),
   acts:[{l:'再聊一句',f:()=>talk(a)},{l:'鏡頭靠近',f:()=>{const p=a.g.position;flyTo([p.x+5,p.y+5,p.z-7],[p.x,p.y+1.5,p.z],1);}}]};}
 if(k==='mover')return {title:'FA 288 · A321neo',sub:'福爾摩沙航空 · 香港 ⇄ 本場',rows:()=>[['飛行階段',movS.phase],['高度',Math.round(movS.alt)+' ft'],['地速',Math.round(movS.kt)+' kt'],['航向',String(Math.round(movS.hdg)).padStart(3,'0')+'°'],['使用跑道','09']],
   acts:[{l:()=>followOn?'停止跟隨':'跟隨這架飛機',f:()=>{followOn=!followOn;if(followOn){const p=mover.position;flyTo([p.x-60,p.y+30,p.z-55],[p.x,p.y+4,p.z],1.2);}}}]};
 if(k==='holder')return {title:'BL 777 · 等待航線',sub:'藍鵲航空 · 自首爾 · 等待進場許可',rows:()=>[['高度',Math.round(holdS.alt)+' ft'],['地速',Math.round(holdS.kt)+' kt'],['航向',String(Math.round(holdS.hdg)).padStart(3,'0')+'°'],['預計進場','約 8 分鐘']]};
 if(k==='parked'){const f=d.f;return {title:f.no+' · '+f.type,sub:'停靠 '+f.gate+' 登機門 · 往 '+f.to,rows:()=>[['登機進度',Math.round(f.board)+' %'],['油量',Math.round(f.fuel)+' %'],['貨艙','裝載中'],['預計推出',f.board>95?'即將推出':'約 '+Math.round((100-f.board)/4)+' 分鐘']],acts:[{l:'播放登機廣播',f:()=>{annI=f.no==='FA 101'?0:1;announce();}}].concat(f===flightB?[{l:()=>pb.t>=0?'推出進行中…':'推出飛機',f:startPush}]:[])};}
 if(k==='tower')return {title:'塔台',sub:'機場管制塔台 · 高 57 公尺',rows:()=>[['塔台頻率','118.70 MHz'],['地面頻率','121.90 MHz'],['使用跑道','09'],['雷達天線',radarOn?'運轉中 12 rpm':'已停止'],['空域航機','2 架']],acts:[{l:()=>radarOn?'停止雷達':'啟動雷達',f:()=>radarOn=!radarOn},{l:'進入塔台視角',f:()=>flyTo(...VIEWS.twr)}]};
 if(k==='carousel')return {title:'行李轉盤 3',sub:'入境行李提領區',rows:()=>[['航班','FA 102 自東京'],['轉盤',carouselOn?'運轉中':'已停止'],['盤上行李','9 件']],acts:[{l:()=>carouselOn?'停止轉盤':'啟動轉盤',f:()=>carouselOn=!carouselOn}]};
 if(k==='security')return {title:'安全檢查站',sub:'X 光行李檢查與金屬探測門',rows:()=>[['今日檢查行李',bagsDone.toLocaleString()+' 件'],['輸送帶',beltsOn?'運轉中':'暫停'],['開放通道','2 / 2'],['平均等候','約 6 分鐘']],acts:[{l:()=>beltsOn?'暫停輸送帶':'啟動輸送帶',f:()=>beltsOn=!beltsOn}]};
 if(k==='fids')return {title:'航班資訊顯示系統',sub:'出境航班 · 每 8 秒更新',rows:()=>flights.slice(0,4).map(f=>[f.no+' '+f.to,ST[f.s]]),acts:[{l:'立即更新',f:()=>stepFlights()}]};
 if(k==='counter'){const a=d.air;return {title:'報到櫃台 '+(d.i+1),sub:a[0]+' · 經濟艙報到',rows:()=>[['排隊人數',String(2+((d.i*7+Math.floor(simT/9))%6))+' 人'],['行李磅秤','正常'],['託運限額','23 公斤']],acts:[{l:'秤託運行李',f:()=>{const w=rnd(12,27);toast(w>23?'行李 '+w.toFixed(1)+' kg：超重！Overweight':'行李 '+w.toFixed(1)+' kg：可託運 OK');beepS(w<=23);}}]};}
 if(k==='gate'){const g=['A1','A2','A3'][d.gi],f=[flightA,null,flightB][d.gi];return {title:g+' 登機門',sub:f?f.no+' 往 '+f.to:'等待下一班 FA 215 往香港',rows:()=>f?[['登機進度',Math.round(f.board)+' %'],['機型',f.type]]:[['預計靠橋','約 12 分鐘'],['空橋','校準中']]};}
 if(k==='bridge')return {title:'A2 空橋',sub:'旅客登機橋 · 正在校準伸縮',rows:()=>[['伸縮動作',bridgeMove?'運轉中':'已停止'],['長度',bridges[1].len.toFixed(1)+' m']],acts:[{l:()=>bridgeMove?'停止空橋':'啟動空橋',f:()=>bridgeMove=!bridgeMove}]};
 if(k==='bridgeFixed')return {title:d.f.gate+' 空橋',sub:'已連接 '+d.f.no,rows:()=>[['艙門','L1 已對接'],['空調','供應中']]};
 if(k==='hangar')return {title:'維修機庫',sub:'公務機定期檢修中',rows:()=>[['機庫門',hangarOpen?'開啟':'關閉'],['在庫航機','1 架']],acts:[{l:()=>hangarOpen?'關閉機庫門':'開啟機庫門',f:()=>hangarOpen=!hangarOpen}]};
 if(k==='tug')return {title:'行李拖車',sub:'往返 A1 登機門與行李房',rows:()=>[['拖掛','3 台行李車'],['車速','約 15 km/h']]};
 if(k==='fuel')return {title:'加油車',sub:'正在為 BL 330 加油',rows:()=>[['油量',Math.round(flightB.fuel)+' %'],['流量','1,200 L/min']]};
 if(k==='cater')return {title:'空廚餐車',sub:'為 BL 330 補給機上餐點',rows:()=>[['升降平台',caterOn?'升降中':'已停止'],['餐車','24 台']],acts:[{l:()=>caterOn?'停止升降':'啟動升降',f:()=>caterOn=!caterOn}]};
 if(k==='push')return {title:'推機車',sub:'待命推出 BL 330',rows:()=>[['狀態','待命'],['牽引力','45 噸']]};
 if(k==='followme')return {title:'引導車 FOLLOW ME',sub:'停機坪巡邏中',rows:()=>[['路線','停機坪外圍'],['警示燈','閃爍中']]};
 if(k==='bus')return {title:'機場接駁巴士',sub:'航廈 ⇄ 捷運站',rows:()=>[['班距','10 分鐘'],['載客','約 30 人']]};
 if(k==='car')return {title:'接送車輛',sub:'陸側車道 · 臨停 3 分鐘',rows:()=>[['車道','出境層']]};
 if(k==='sock')return {title:'風向袋',sub:'顯示地面風向與風速',rows:()=>[['風向',Math.round(wind.dir)+'°'],['風速',wind.kt.toFixed(0)+' kt']]};
 if(k==='cafe')return {title:'雲端咖啡',sub:'航廈內咖啡店',rows:()=>[['今日推薦','鳳梨酥拿鐵'],['營業','06:00 – 23:00']]};
 if(k==='shop')return {title:'免稅店',sub:'化妝品、伴手禮與 3C',rows:()=>[['營業','24 小時']]};
 if(k==='term')return {title:'第一航廈',sub:'出境大廳、安檢、登機門與行李提領',rows:()=>[['登機門','A1–A3'],['報到櫃台','6 座'],['屋頂',roofOn?'顯示':'隱藏']],acts:[{l:()=>roofOn?'隱藏屋頂看內部':'顯示屋頂',f:()=>setRoof(!roofOn)}]};
 if(k==='walkway')return {title:'電動步道',sub:'登機門長廊 · 單向前進',rows:()=>[['狀態',walkOn?'運轉中':'已停止'],['速度','0.65 m/s'],['步道上旅客',riders.length+' 人']],acts:[{l:()=>walkOn?'停止步道':'啟動步道',f:()=>walkOn=!walkOn}]};
 if(k==='kiosk')return {title:'自助報到機',sub:'掃描護照、選座位、列印登機證',rows:()=>[['今日列印',printed+' 張'],['介面語言','中 / 英 / 日 / 韓']],acts:[{l:'再列印一張',f:()=>printPass(d.k)}]};
 if(k==='clock'){const tz=[['台北','Asia/Taipei'],['東京','Asia/Tokyo'],['倫敦','Europe/London'],['紐約','America/New_York'],['洛杉磯','America/Los_Angeles']];return {title:'世界時鐘',sub:'各大城市目前時間',rows:()=>tz.map(([n,z])=>{let t='';try{t=new Date().toLocaleTimeString('zh-TW',{timeZone:z,hour:'2-digit',minute:'2-digit',hour12:false});}catch(e){}return [n,t];})};}
 if(k==='robot'){const r=d.r;return {title:'清潔機器人 '+r.id+' 號',sub:'自動巡航清潔航廈地板',rows:()=>[['電量',Math.round(r.bat)+' %'],['狀態',r.home?(r.bat<100&&Math.hypot(r.g.position.x+80.6,r.g.position.z-44)<0.5?'充電中':'返回充電座'):'清潔中']],acts:[{l:'返回充電',f:()=>{r.home=true;}}]};}
 if(k==='elevator')return {title:'玻璃電梯',sub:'往返出境大廳與觀景台',rows:()=>[['位置',cab.position.y<0.5?'1F 出境大廳':cab.position.y>8.5?'觀景台':'移動中'],['狀態',elevOn?'運轉中':'已停止']],acts:[{l:()=>elevOn?'停止電梯':'啟動電梯',f:()=>elevOn=!elevOn}]};
 if(k==='flag')return {title:'機場旗幟',sub:'隨風飄揚，方向與風向袋一致',rows:()=>[['風向',Math.round(wind.dir)+'°'],['風速',wind.kt.toFixed(0)+' kt']]};
 if(k==='loader')return {title:'行李輸送車',sub:'正在把行李送進 FA 101 前貨艙',rows:()=>[['已裝載',loaded+' 件'],['輸送帶',loaderOn?'運轉中':'已停止']],acts:[{l:()=>loaderOn?'停止輸送':'啟動輸送',f:()=>loaderOn=!loaderOn}]};
 if(k==='firetruck'||k==='firestation')return {title:'機場消防車',sub:'機場消防救援隊 · 3 分鐘內抵達跑道任何位置',rows:()=>[['狀態',{home:'待命',out:'出動中',spray:'噴水演練',back:'返隊中'}[fire.state]],['水量','12,000 L'],['泡沫','1,500 L']],acts:[{l:()=>fire.state==='home'?'出動演練':'執勤中',f:startFire}]};
 if(k==='heli'||k==='helipad')return {title:'救援直升機',sub:'停機坪 H1',rows:()=>[['狀態',heli.t<0?'停放':heli.t<5?'旋翼啟動':heli.t<56?'飛行中':'旋翼減速'],['高度',Math.round(heli.g.position.y*3.28)+' ft'],['旋翼轉速',Math.round(heli.spin*100)+' %']],acts:[{l:()=>heli.t<0?'起飛繞場':'飛行中',f:startHeli}]};
 if(k==='birds')return {title:'鳥群',sub:'跑道附近的鳥群可能造成鳥擊',rows:()=>[['數量',birdsA.length+' 隻'],['風險',scatter>0.3?'低（驅離中）':'中'],['今日驅鳥',scared+' 次']],acts:[{l:'鳴炮驅鳥',f:scareBirds}]};
 if(k==='egate'){const e=d.e;return {title:'自動通關閘門',sub:'掃描護照與臉部辨識後自動開門',rows:()=>[['閘門',e.t>0?'開啟（綠燈）':'關閉（紅燈）'],['今日通關',egPassed+1240+' 人']],acts:[{l:'掃描護照開門',f:()=>openGate(e)}]};}
 if(k==='customs')return {title:'海關',sub:'入境旅客行李檢查',quote:'攜帶應申報物品（如超額現金、應稅貨品、動植物產品）請走紅線；沒有就走綠線。',rows:()=>[['紅線','應申報 Goods to Declare'],['綠線','免申報 Nothing to Declare']]};
 if(k==='infodesk'){const inf={title:'智慧服務台「小福」',sub:'點選問題，機器人會回答你',rows:()=>[['服務語言','中文 / English'],['服務時間','24 小時']],acts:[]};QA.forEach(([q,a])=>inf.acts.push({l:q,f:()=>{inf.quote=a;botTalk=3;sayV(zhPart(a),{gender:'female',interrupt:true}).then(()=>{botTalk=0;});botTalk=12;}}));return inf;}
 if(k==='train'){return {title:'機場捷運',sub:'A13 機場站 · 往市區',rows:()=>{const T=trainT%42;return [['列車',T<12?'即將進站':T<22?'停靠中，'+Math.ceil(22-T)+' 秒後發車':'下一班約 '+Math.ceil(54-T)+' 秒'],['今日載客',trainRiders.toLocaleString()+' 人'],['車門',T>13&&T<21?'開啟':'關閉']];},acts:[{l:'前往捷運站',f:()=>flyTo(...VIEWS.mrt)}]};}
 if(k==='freighter')return {title:'FX 8812 · 777F 貨機',sub:'機鼻貨艙門可上掀，直接裝卸主貨艙貨櫃',rows:()=>[['機鼻艙門',noseK>0.95?'開啟':noseK<0.05?'關閉':'動作中'],['已卸貨櫃',uldDone+' 個'],['酬載','約 100 噸']],acts:[{l:()=>noseOpen?'關閉機鼻艙門':'開啟機鼻艙門',f:()=>noseOpen=!noseOpen}]};
 if(k==='warehouse')return {title:'貨運站',sub:'進出口貨物集散與通關',rows:()=>[['今日處理貨櫃',uldDone+' 個'],['冷鏈倉','2 – 8 °C']]};
 if(k==='kloader')return {title:'貨櫃升降車',sub:'把貨櫃從貨機主艙升降運送到貨運站',rows:()=>[['平台高度',klPlat.position.y.toFixed(1)+' m'],['狀態',noseK>0.95?'作業中':'等待艙門開啟']]};
 if(k==='forklift')return {title:'堆高機',sub:'搬運棧板貨物',rows:()=>[['貨叉高度',forks.position.y.toFixed(1)+' m'],['載重','2.5 噸']]};
 if(k==='sculpt')return {title:'動態藝術裝置',sub:'45 顆金色球體，由馬達控制高度',rows:()=>[['目前圖案',SPAT[sPat]]],acts:[{l:'換下一個圖案',f:nextPattern}]};
 if(k==='buggy')return {title:'電動接駁車',sub:'協助行動不便或趕時間的旅客',rows:()=>[['路線','登機門長廊來回'],['載客','3 人'],['狀態',bug.pause>0?'停靠中':'行駛中']],acts:[{l:()=>riding?'下車':'搭乘電動車',f:()=>riding?stopRide():startRide()}]};
 if(k==='dog')return {title:'檢疫犬「小黑」',sub:'米格魯 Beagle · 嗅聞行李中的違規動植物產品',quote:'入境時，肉製品、新鮮水果和植物不能隨意帶進來喔！',rows:()=>[['狀態',dogS.pat>0?'開心搖尾巴':dogS.sniff>0?'嗅聞行李':'巡邏中'],['今日查獲',dogS.finds+' 件']],acts:[{l:'摸摸頭',f:patDog}]};
 if(k==='photo')return {title:'TAIWAN 打卡點',sub:'陸側人行道旁的彩色立體字',rows:()=>[['今日拍照',photos+' 張']],acts:[{l:'拍紀念照',f:snapPhoto}]};
 if(k==='telescope')return {title:'觀景台望遠鏡',sub:'從觀景台追蹤起降中的飛機',rows:()=>[['倍率','自動變焦'],['追蹤目標',mover.visible?'FA 288':'BL 777']],acts:[{l:()=>scopeOn?'離開望遠鏡':'使用望遠鏡',f:()=>scopeOn?exitScope():startScope()}]};
 return null;}
const EN={buggy:'Electric Passenger Cart',dog:'Detector Dog',photo:'Photo Spot',telescope:'Observation Telescope',egate:'Automated e-Gate',customs:'Customs',infodesk:'Information Desk',train:'Airport MRT',freighter:'Cargo Aircraft (Freighter)',warehouse:'Cargo Terminal',kloader:'Container Loader',forklift:'Forklift',sculpt:'Kinetic Sculpture',mover:'Arriving / Departing Aircraft',holder:'Holding Pattern',parked:'Aircraft at Gate',tower:'Control Tower',carousel:'Baggage Carousel',security:'Security Checkpoint',fids:'Flight Information Display (FIDS)',counter:'Check-in Counter',gate:'Departure Gate',bridge:'Jet Bridge',bridgeFixed:'Jet Bridge',hangar:'Maintenance Hangar',tug:'Baggage Tug',fuel:'Fuel Truck',cater:'Catering Truck',push:'Pushback Tug',followme:'Follow-me Car',bus:'Airport Shuttle Bus',car:'Pick-up & Drop-off',sock:'Windsock',cafe:'Café',shop:'Duty Free Shop',term:'Passenger Terminal',walkway:'Moving Walkway',kiosk:'Self Check-in Kiosk',clock:'World Clock',robot:'Cleaning Robot',elevator:'Glass Elevator',flag:'Airport Flag',loader:'Belt Loader',firetruck:'ARFF Fire Truck',firestation:'Airport Fire Station',heli:'Rescue Helicopter',helipad:'Helipad',birds:'Bird Strike Prevention'};
function talk(a){a.quote=pickR(QUOTES[a.role]||QUOTES['旅客']);a.wave=3.5;a.bubbleT=4;$('#bubble').textContent=a.quote;selected=a;blip(1047);setTimeout(()=>blip(1319),90);
 if(Speech.cfg.npc&&!(tour&&tour.on))sayV(a.quote,{gender:a.voice,interrupt:true});}

/* ---------- picking ---------- */
const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();let down=null;
canvas.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY,t:performance.now()};});
canvas.addEventListener('pointerup',e=>{if(!down)return;const dx=e.clientX-down.x,dy=e.clientY-down.y;if(dx*dx+dy*dy<64&&performance.now()-down.t<600)pickAt(e.clientX,e.clientY);down=null;});
function pickAt(x,y){const r=canvas.getBoundingClientRect();ndc.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);ray.setFromCamera(ndc,camera);
 const hits=ray.intersectObjects(pickables,true);const isG=h=>{let o=h.object;while(o&&!o.userData.info)o=o.parent;return o&&o.userData.info.kind==='gold'?1:0;};hits.sort((a,b)=>(isG(b)-isG(a))||(a.distance-b.distance));
 for(const h of hits){let o=h.object;while(o&&!o.userData.info)o=o.parent;if(!o)continue;if(o===term&&!roofOn&&hits.length>1&&h===hits[0]&&h.object.parent===roof)continue;
  const d=o.userData.info;if(d.kind==='term'&&hits.some(q=>{let p=q.object;while(p&&!p.userData.info)p=p.parent;return p&&p!==term&&q.distance<h.distance+60;}))continue;
  if(d.kind==='person'){talk(d.a);const a=d.a;a.g.rotation.y=Math.atan2(camera.position.x-a.g.position.x,camera.position.z-a.g.position.z);}else blip(880);
  onPick(d);showInfo(infoFor(d));return;}}

/* ---------- flights / dashboard ---------- */
function stepFlights(){flights.forEach(f=>{if(f.s===5){if(Math.random()<.2)f.s=1;return;}if(Math.random()<.35){f.s++;if(f.s===4&&Math.random()<.5){}if(f.s>4){f.s=0;const h=+f.t.slice(0,2)+3;f.t=String(h%24).padStart(2,'0')+f.t.slice(2);}}});
 if(Math.random()<.08)pickR(flights).s=5; renderFlights();fidsTex.redraw();}
function renderFlights(){$('#ftb').innerHTML=flights.map(f=>{const c=['st-dim','st-ok','st-board','st-board','st-dim','st-bad'][f.s];return '<tr><td class="n">'+esc(f.no)+'</td><td>'+esc(f.to)+'</td><td>'+esc(f.t)+'</td><td>'+esc(f.g)+'</td><td class="'+c+'">'+esc(ST[f.s])+'</td></tr>';}).join('');}
renderFlights();
function drawGate(t,gi){const x=t.x,w=512,h=256,f=[flightA,null,flightB][gi];x.fillStyle='#07090c';x.fillRect(0,0,w,h);x.fillStyle='#ffd24a';x.font='900 64px '+FONT;x.textBaseline='middle';x.fillText(['A1','A2','A3'][gi],20,52);
 x.fillStyle='#f4f6f8';x.font='700 40px '+FONT;x.fillText(f?f.no+' '+f.to:'FA 215 香港',150,52);
 x.font='500 30px '+FONT;x.fillStyle=f?'#5fd3ff':'#cfd8e0';x.fillText(f?(f.board>95?'最後登機':'登機中'):'準備中 · 17:45',20,122);
 if(f){x.fillStyle='#1d252d';x.fillRect(20,160,w-40,28);x.fillStyle='#3ddc84';x.fillRect(20,160,(w-40)*f.board/100,28);x.fillStyle='#f4f6f8';x.font='500 26px '+FONT;x.fillText('登機進度 '+Math.round(f.board)+'%',20,220);}
 t.t.needsUpdate=true;}
function drawVdgs(t,gi){const x=t.x,w=256,h=128;x.fillStyle='#050505';x.fillRect(0,0,w,h);x.textAlign='center';x.textBaseline='middle';
 if(gi===1){const d=Math.max(0,Math.round(30-((simT*2)%30)));x.fillStyle='#ffb000';x.font='900 40px '+FONT;x.fillText('FA 215',w/2,38);x.font='900 44px '+FONT;x.fillText(d>0?d+' m':'STOP',w/2,94);}
 else{x.fillStyle='#ff3b30';x.font='900 54px '+FONT;x.fillText('STOP',w/2,46);x.fillStyle='#ffb000';x.font='700 30px '+FONT;x.fillText('OK 已停妥',w/2,98);}
 x.textAlign='left';t.t.needsUpdate=true;}
const rc=radarCanvas.getContext('2d');let sweep=0;
const blips={};
function drawRadar(){const w=440,c=w/2,R=205,s=R/950;rc.fillStyle='#03140d';rc.fillRect(0,0,w,w);
 rc.strokeStyle='rgba(61,220,132,.25)';rc.lineWidth=1.5;for(let i=1;i<=4;i++){rc.beginPath();rc.arc(c,c,R*i/4,0,7);rc.stroke();}
 rc.beginPath();rc.moveTo(c-R,c);rc.lineTo(c+R,c);rc.moveTo(c,c-R);rc.lineTo(c,c+R);rc.stroke();
 rc.strokeStyle='rgba(255,255,255,.5)';rc.lineWidth=4;rc.beginPath();rc.moveTo(c-235*s,c-120*s);rc.lineTo(c+235*s,c-120*s);rc.stroke();
 const g=rc.createLinearGradient(0,0,1,0);rc.save();rc.translate(c,c);rc.rotate(sweep);
 for(let i=0;i<24;i++){rc.fillStyle='rgba(61,220,132,'+(0.22*(1-i/24))+')';rc.beginPath();rc.moveTo(0,0);rc.arc(0,0,R,-i*0.04-0.04,-i*0.04);rc.fill();}
 rc.strokeStyle='#3ddc84';rc.lineWidth=2;rc.beginPath();rc.moveTo(0,0);rc.lineTo(R,0);rc.stroke();rc.restore();
 rc.font='700 18px '+FONT;
 [['FA 288',mover,mover.visible,'#ffd24a',movS],['BL 777',holder,true,'#5fd3ff',holdS],['',planeA,true,'#cfd8e0'],['',planeB,true,'#cfd8e0']].forEach(([n,o,vis,col,st])=>{if(!vis)return;const x=c+o.position.x*s,y=c+o.position.z*s;if(Math.hypot(x-c,y-c)>R)return;
  rc.fillStyle=col;rc.beginPath();rc.arc(x,y,5,0,7);rc.fill();if(n)if(n)rc.fillText(n,x+8,y-8);if(st){rc.font='500 15px '+FONT;rc.fillText(Math.round(st.alt/100).toString().padStart(3,'0')+' '+Math.round(st.kt),x+8,y+10);rc.font='700 18px '+FONT;}});
 rc.fillStyle='rgba(61,220,132,.8)';rc.font='500 15px '+FONT;rc.fillText('N',c-5,c-R+16);rc.fillText('5 NM',c+R*0.5+4,c-4);
 radarTex.needsUpdate=true;}
const wc=$('#wx').getContext('2d');
function drawWx(){const w=440,c=w/2,R=180;wc.fillStyle='#0c1a26';wc.fillRect(0,0,w,w);wc.strokeStyle='rgba(255,255,255,.18)';wc.lineWidth=2;wc.beginPath();wc.arc(c,c,R,0,7);wc.stroke();
 wc.fillStyle='#a9b4bf';wc.font='700 22px '+FONT;wc.textAlign='center';wc.textBaseline='middle';[['N',0],['E',90],['S',180],['W',270]].forEach(([t,d])=>{const a=(d-90)*Math.PI/180;wc.fillText(t,c+Math.cos(a)*(R-24),c+Math.sin(a)*(R-24));});
 for(let d=0;d<360;d+=10){const a=(d-90)*Math.PI/180,r1=d%30?R-8:R-14;wc.beginPath();wc.moveTo(c+Math.cos(a)*r1,c+Math.sin(a)*r1);wc.lineTo(c+Math.cos(a)*R,c+Math.sin(a)*R);wc.stroke();}
 wc.save();wc.translate(c,c);wc.rotate(Math.PI/2);wc.fillStyle='rgba(255,255,255,.25)';wc.fillRect(-R*0.65,-12,R*1.3,24);wc.restore();
 wc.fillStyle='#f4f6f8';wc.font='700 16px '+FONT;wc.fillText('09',c,c+R*0.5);wc.fillText('27',c,c-R*0.5);
 const a=(wind.dir-90)*Math.PI/180;wc.strokeStyle='#ffd24a';wc.fillStyle='#ffd24a';wc.lineWidth=6;
 wc.beginPath();wc.moveTo(c+Math.cos(a)*(R-30),c+Math.sin(a)*(R-30));wc.lineTo(c+Math.cos(a)*30,c+Math.sin(a)*30);wc.stroke();
 wc.beginPath();wc.moveTo(c+Math.cos(a)*12,c+Math.sin(a)*12);wc.lineTo(c+Math.cos(a+0.45)*48,c+Math.sin(a+0.45)*48);wc.lineTo(c+Math.cos(a-0.45)*48,c+Math.sin(a-0.45)*48);wc.closePath();wc.fill();
 wc.textAlign='left';}
function updateDash(){
 $('#radarKv').innerHTML=[['FA 288',movS.phase+' · '+Math.round(movS.alt)+' ft'],['BL 777','等待航線 · '+Math.round(holdS.alt)+' ft'],['雷達天線',radarOn?'運轉中':'已停止']].map(r=>'<dt>'+esc(r[0])+'</dt><dd>'+esc(r[1])+'</dd>').join('');
 const head=((wind.dir-90+360)%360)*Math.PI/180, cross=Math.abs(Math.sin(head))*wind.kt;
 $('#wxKv').innerHTML=[['地面風',Math.round(wind.dir).toString().padStart(3,'0')+'° / '+wind.kt.toFixed(0)+' kt'],['側風分量',cross.toFixed(1)+' kt'],['氣溫',wind.temp.toFixed(1)+' °C'],['天氣',raining?'雨 Rain':'晴 Clear'],['能見度',raining?'約 3 km':'10 km 以上'],['修正海壓','Q'+Math.round(wind.qnh)],['使用跑道','09（逆風起降）']].map(r=>'<dt>'+esc(r[0])+'</dt><dd>'+esc(r[1])+'</dd>').join('');
 const inside=agents.filter(a=>a.zone==='in').length, ot=Math.round(flights.filter(f=>f.s!==5).length/flights.length*100);
 $('#opsBig').innerHTML=[[ops.takeoffs,'今日起飛'],[ops.landings,'今日降落'],[bagsDone.toLocaleString(),'安檢行李'],[ot+'%','準點率']].map(r=>'<div><b>'+esc(r[0])+'</b><span>'+esc(r[1])+'</span></div>').join('');
 const bars=[['登機門使用率',67],['報到櫃台負載',clamp(50+Math.sin(simT/20)*25,0,100)],['安檢通道負載',clamp(60+Math.sin(simT/13)*30,0,100)],['停機坪車輛作業',clamp(55+Math.cos(simT/17)*20,0,100)],['航廈內旅客（畫面中）',inside/45*100]];
 $('#opsBars').innerHTML=bars.map(([l,v])=>'<div class="bar"><div class="l"><span>'+esc(l)+'</span><span>'+Math.round(v)+'%</span></div><div class="t"><i style="width:'+v.toFixed(0)+'%;background:'+(v>85?'var(--bad)':v>70?'var(--fids)':'var(--ok)')+'"></i></div></div>').join('');}

/* ---------- moving plane path ---------- */
const K=[[0,-760,60,-120],[12,-210,0,-120],[26,110,0,-120],[30,150,0,-102],[33,130,0,-85],[52,-170,0,-85],[55,-200,0,-92],[58,-225,0,-108],[61,-215,0,-120],[66,-215,0,-120],[78,30,0,-120],[86,380,70,-120],[98,900,220,-120],[99,-760,60,-120]];
const KP=['最後進場','著陸減速','脫離跑道','滑行','滑行','滑行至跑道頭','滑行至跑道頭','進入跑道','跑道上等待','起飛滾行','爬升','離場','飛離空域'];
const KE=[0,'out',0,0,0,0,0,0,0,'in',0,0,0], KL=[0.4,0.8,0.3,0.25,0.25,0.25,0.25,0.25,0.15,1,1,0.7,0];
const TC=99;
function planeAt(t){t=((t%TC)+TC)%TC;let i=0;while(i<K.length-2&&t>=K[i+1][0])i++;const a=K[i],b=K[i+1];let u=clamp((t-a[0])/(b[0]-a[0]),0,1);if(KE[i]==='in')u=u*u;else if(KE[i]==='out')u=1-(1-u)*(1-u);return {i,x:a[1]+(b[1]-a[1])*u,y:a[2]+(b[2]-a[2])*u,z:a[3]+(b[3]-a[3])*u};}
let mHead=0,mPitch=0,lastSeg=-1,planeT=40;
const tmpP=V(0,0,0),followPrev=V(0,0,0);let followInit=false;
function angDiff(a,b){let d=b-a;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;return d;}
function updateMover(dt){planeT+=dt;const p=planeAt(planeT),q=planeAt(planeT+0.25);
 if(lastSeg!==p.i){if(lastSeg===9&&p.i===10){ops.takeoffs++;toast('FA 288 已自 09 跑道起飛');}if(lastSeg===0&&p.i===1){ops.landings++;toast('FA 288 已於 09 跑道落地');}atcPhase(p.i);lastSeg=p.i;}
 mover.visible=p.i!==12;
 const prev=mover.position.clone();mover.position.set(p.x,p.y,p.z);
 const dx=q.x-p.x,dz=q.z-p.z,dy=q.y-p.y,hz=Math.hypot(dx,dz);
 let th=mHead;if(p.i===8)th=0;else if(hz>0.01)th=Math.atan2(-dz,dx);
 mHead+=angDiff(mHead,th)*Math.min(1,dt*2.2);
 let tp=0;if(p.i===0)tp=0.05;else if(p.y>0.3&&hz>0.01)tp=clamp(Math.atan2(dy,hz),-0.1,0.3);else if(p.i===9&&planeT%TC>75)tp=0.12;
 mPitch+=(tp-mPitch)*Math.min(1,dt*2);
 mover.rotation.set(0,mHead,mPitch);mover.rotation.x=clamp(angDiff(mHead,th)*-0.8,-0.4,0.4)*(p.y>5?1:0);
 mover.userData.gear.visible=p.y<25||p.i===0;
 const sp=dt>0?prev.distanceTo(mover.position)/dt:0;
 movS.phase=KP[p.i];movS.alt=p.y*3.28;movS.kt=p.i===12?0:sp*1.94*1.6;movS.hdg=((90-mHead*180/Math.PI)%360+360)%360;
 mover.userData.level=KL[p.i];}
function updateHolder(){const a=simT*2*Math.PI/90,r=560;holder.position.set(Math.cos(a)*r,230,Math.sin(a)*r);const hd=Math.atan2(-Math.cos(a),-Math.sin(a));
 holder.rotation.set(0.32,Math.atan2(-(Math.cos(a)),-Math.sin(a)),0);
 holder.rotation.y=Math.atan2(-Math.cos(a),-Math.sin(a));holder.userData.gear.visible=false;
 holdS.alt=230*3.28*3;holdS.kt=210;holdS.hdg=((90-holder.rotation.y*180/Math.PI)%360+360)%360;}

/* ========== v5：遠端機位、接駁巴士、登機梯、除冰車、巡檢無人機、氣象站、太陽能車棚、觀景公園、LED 航線地球儀、語音導覽 ========== */
function sayV(t,o){if(!started||muted||!t)return Promise.resolve();return Speech.say(t,o||{});}
function guideSay(t){if(Speech.cfg.guide&&!(tour&&tour.on))sayV(t,{interrupt:true});}
function zhPart(s){s=String(s||'');const i=s.lastIndexOf('。');return i>0?s.slice(0,i+1):s;}
window.onTTSError=e=>toast('Azure 語音暫時無法使用，已改用瀏覽器語音（'+(e&&e.message||e)+'）');
Object.assign(VIEWS,{remote:[[224,34,44],[172,3,-6]],park:[[-166,22,142],[-205,5,104]],globe:[[-48,12,26],[-62,9.6,40]],drone:[[160,34,-78],[40,2,-120]],solar:[[150,24,72],[126,3,102]],wxs:[[-166,14,-176],[-188,5,-156]]});
Object.assign(EN,{remote:'Remote Stand Aircraft',stairs:'Passenger Boarding Stairs',abus:'Apron Bus',deicer:'De-icing Truck',drone:'FOD Inspection Drone',wxstation:'Automated Weather Station',solar:'Solar Carport & EV Charging',park:'Observation Park',prop:'Vintage Propeller Airliner',globe:'LED Route Globe'});
const shirtPick=()=>pickR(shirtC);

/* --- 遠端機位 R1 與 BL 168 --- */
const remote=makePlane(0x8e44ad,0x8e44ad,0.8);remote.position.set(175,0,-12);remote.rotation.y=-Math.PI/2;
const flightR={no:'BL 168',to:'沖繩 那霸',type:'A320',gate:'R1',board:0,fuel:92};
mark(yellow,175,-12,0.35,46);mark(yellow,175,11,14,0.35);
{const st=canvasTex(256,128,(c,w,h)=>{c.fillStyle='#ffd24a';c.fillRect(0,0,w,h);c.fillStyle='#14110a';c.font='900 76px '+FONT;c.textBaseline='middle';c.fillText('R1',16,h/2+4);c.font='700 32px '+FONT;c.fillText('遠端機位',118,h/2+4);});
 cyl(0.15,0.15,5,steel,197,2.5,10,scene,8);screen(st,4,2,197,5.6,10.1,Math.PI/2);}
const frostM=new THREE.MeshStandardMaterial({color:0xeaf6ff,transparent:true,opacity:.5,roughness:.3,depthWrite:false});
{const fr=box(6.3,0.08,16.6,frostM,0,3.79,9.5,remote,false);fr.rotation.y=-0.42;}
let ice=0.85;pick(remote,{kind:'remote'});

/* 登機梯車 */
const stairs=new THREE.Group();stairs.position.set(180.8,0,-1.6);scene.add(stairs);
box(8,0.4,2.2,M(0xf1c40f),1.4,0.5,0,stairs);box(2.2,1.7,2.2,M(0xf5f6fa),5.8,1.4,0,stairs);box(2.25,0.65,2.25,M(0x1c2a38,{metalness:.6,roughness:.2}),5.8,1.9,0,stairs,false);
[[4.8,1],[4.8,-1],[-1.4,1],[-1.4,-1]].forEach(([a,b])=>{const w=cyl(0.38,0.38,0.3,M(0x1a1a1a),a,0.38,b*1.1,stairs,10,false);w.rotation.x=Math.PI/2;});
for(let i=0;i<10;i++)box(0.74,0.1,1.5,M(0x95a5a6,{metalness:.5}),3.6-i*0.7,0.35+i*0.29,0,stairs);
box(1.3,0.14,1.7,M(0x95a5a6,{metalness:.5}),-3.45,3.0,0,stairs);box(0.2,2.6,1.5,M(0x7f8c8d),-1,1.6,0,stairs,false);
[-0.78,0.78].forEach(z=>{const r=box(7.5,0.08,0.08,M(0xecf0f1),0.1,2.63,z,stairs,false);r.rotation.z=-0.362;box(0.08,1,0.08,M(0xecf0f1),3.6,1.0,z,stairs,false);box(0.08,1,0.08,M(0xecf0f1),-3.4,3.5,z,stairs,false);});
add(new THREE.BoxGeometry(9,4,3),hitMat,1.2,2,0,stairs,false);pick(stairs,{kind:'stairs'});

/* 停機坪接駁巴士 */
const abus=makeCar(0xf5f6fa,11,3.0,3.0);box(11.05,0.45,3.05,M(0x8e44ad),0,1.2,0,abus,false);
{const bt=canvasTex(256,64,(c,w,h)=>{c.fillStyle='#8e44ad';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 34px '+FONT;c.textBaseline='middle';c.fillText('APRON BUS 接駁',10,h/2+2);});
 screen(bt,5,1.25,0,2.6,1.53,0,abus);screen(bt,5,1.25,0,2.6,-1.53,Math.PI,abus);}
add(new THREE.BoxGeometry(12,4,4),hitMat,0,2,0,abus,false);pick(abus,{kind:'abus'});
const BP=[[92,10],[183,10],[190,4],[190,-4]],bSeg=[];let bTot=0;for(let i=0;i<BP.length-1;i++){const l=Math.hypot(BP[i+1][0]-BP[i][0],BP[i+1][1]-BP[i][1]);bSeg.push(l);bTot+=l;}
function busAt(d){let i=0;while(i<bSeg.length-1&&d>bSeg[i]){d-=bSeg[i];i++;}const a=BP[i],b=BP[i+1],f=clamp(d/bSeg[i],0,1);return {x:a[0]+(b[0]-a[0])*f,z:a[1]+(b[1]-a[1])*f,dx:b[0]-a[0],dz:b[1]-a[1]};}
const busS={state:'idle',d:0,t:0,auto:35,hd:0,trips:0};abus.position.set(92,0,10);
const walkers=[];for(let i=0;i<6;i++){const p=makePerson({shirt:shirtPick(),pants:pickR([0x2c3e50,0x34495e,0x1e272e]),bag:Math.random()<.7});p.g.visible=false;scene.add(p.g);walkers.push({p,done:false});}
const WP=[[188.3,0,-1.4],[185.2,0,-1.6],[184.4,0.45,-1.6],[178.1,3.06,-1.6],[177.3,3.1,-1.6]],wSeg=[];let wTot=0;for(let i=0;i<WP.length-1;i++){const l=Math.hypot(WP[i+1][0]-WP[i][0],WP[i+1][2]-WP[i][2]);wSeg.push(l);wTot+=l;}
function walkAt(s){let i=0;while(i<wSeg.length-1&&s>wSeg[i]){s-=wSeg[i];i++;}const a=WP[i],b=WP[i+1],f=clamp(s/wSeg[i],0,1);return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f];}
function dispatchBus(){if(busS.state!=='idle'){toast('接駁巴士正在執勤中');return;}busS.state='go';busS.t=0;if(flightR.board>=99)flightR.board=0;toast('接駁巴士出發：載送 BL 168 旅客前往遠端機位 R1');guideSay('接駁巴士出發，載送旅客前往遠端機位 R1。');}

/* --- 除冰車 --- */
const deicer=makeCar(0xff8c00,7,2.2,2.6,{flat:true});deicer.position.set(160,0,-24);
box(3.4,1.9,2.4,M(0xe8e8e8,{metalness:.3}),-1.0,1.9,0,deicer);box(1.8,1.7,2.5,M(0xff8c00),2.4,1.8,0,deicer);box(1.82,0.6,2.52,M(0x1c2a38,{metalness:.6,roughness:.2}),2.5,2.2,0,deicer,false);
const dTur=new THREE.Group();dTur.position.set(-2.4,2.95,0);deicer.add(dTur);cyl(0.55,0.65,0.5,steel,0,0,0,dTur,12);
const dArm=new THREE.Group();dArm.position.y=0.35;dTur.add(dArm);
const dArmMesh=(()=>{const g=new THREE.BoxGeometry(1,0.42,0.42);g.translate(0.5,0,0);return add(g,M(0xff8c00),0,0,0,dArm,false);})();
const dBasket=new THREE.Group();dArm.add(dBasket);box(1.4,0.9,1.4,M(0xf1c40f),0,-0.7,0,dBasket);
{const op=makePerson({shirt:0xff7a1a,pants:0x1b2838,vest:true});op.g.scale.setScalar(1.0);op.g.position.set(0,-1.1,0);dBasket.add(op.g);}
add(new THREE.BoxGeometry(9,4,3.5),hitMat,0,2,0,deicer,false);pick(deicer,{kind:'deicer'});
const DIN=500,diG=new THREE.BufferGeometry(),diP=new Float32Array(DIN*3).fill(-100),diV=new Float32Array(DIN*3),diL=new Float32Array(DIN);diG.setAttribute('position',new THREE.BufferAttribute(diP,3));
const diPts=new THREE.Points(diG,new THREE.PointsMaterial({color:0xff9f1a,size:0.45,transparent:true,opacity:.85,depthWrite:false}));diPts.frustumCulled=false;scene.add(diPts);let diI=0;
const deS={state:'idle',t:0,k:0,u:0};const dTurW=V(0,0,0),nozW=V(0,0,0);
const WING_R=[172.6,-9.8],WING_T=[162.2,-14.4];
function deicerPose(tx,tz,dy){deicer.updateMatrixWorld();dTur.getWorldPosition(dTurW);const dx=tx-dTurW.x,dz=tz-dTurW.z,h=Math.max(1,Math.hypot(dx,dz));
 dTur.rotation.y=angDiff(0,Math.atan2(-dz,dx)-deicer.rotation.y);const L=Math.hypot(h,dy),el=Math.atan2(dy,h);dArm.rotation.z=el;dArmMesh.scale.x=L;dBasket.position.x=L;dBasket.rotation.z=-el;}
function startDeice(){if(deS.state!=='idle'){toast('除冰作業進行中');return;}deS.state='run';deS.t=0;toast('除冰車開始作業：在機翼噴灑加熱除冰液');guideSay('除冰車開始作業，在機翼噴灑加熱的除冰液。');}

/* --- 跑道巡檢無人機 FOD drone --- */
const dpad=new THREE.Group();dpad.position.set(140,0,-38);scene.add(dpad);
cyl(2.6,2.6,0.2,M(0x2d3436),0,0.1,0,dpad,24);{const r=add(new THREE.TorusGeometry(1.8,0.08,6,32),yellow,0,0.22,0,dpad,false);r.rotation.x=Math.PI/2;}
const drone=new THREE.Group();drone.scale.setScalar(1.7);scene.add(drone);
box(0.9,0.32,0.9,M(0xecf0f1,{roughness:.4}),0,0,0,drone);box(0.5,0.18,0.5,M(0x2d3436),0,-0.24,0.0,drone,false);
[Math.PI/4,-Math.PI/4].forEach(a=>{const b=box(2.6,0.08,0.14,M(0x2d3436),0,0.08,0,drone,false);b.rotation.y=a;});
const dRot=[[0.92,0.92],[0.92,-0.92],[-0.92,0.92],[-0.92,-0.92]].map(([x,z])=>{const g=new THREE.Group();g.position.set(x,0.22,z);drone.add(g);cyl(0.06,0.06,0.16,M(0x111111),0,-0.08,0,g,6,false);box(1.0,0.03,0.12,M(0x111111),0,0,0,g,false);return g;});
const dLed=new THREE.MeshBasicMaterial({color:0xff3b30});add(new THREE.SphereGeometry(0.08,6,6),dLed,0.46,0.05,0,drone,false);
const dBeam=(()=>{const g=new THREE.ConeGeometry(3.2,10,18,1,true);g.translate(0,-5,0);const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0xbfe9ff,transparent:true,opacity:.12,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));m.position.y=-0.3;m.visible=false;drone.add(m);return m;})();
add(new THREE.BoxGeometry(3,1.4,3),hitMat,0,0,0,drone,false);pick(drone,{kind:'drone'});pick(dpad,{kind:'drone'});
const fod=new THREE.Group();scene.add(fod);fod.visible=false;add(new THREE.BoxGeometry(0.5,0.18,0.35),M(0x6d6d6d,{metalness:.8}),0,0.12,0,fod,false);
const fodRingM=new THREE.MeshBasicMaterial({color:0xff3b30,transparent:true,opacity:.9});{const r=add(new THREE.TorusGeometry(2.2,0.12,6,28),fodRingM,0,0.15,0,fod,false);r.rotation.x=Math.PI/2;}
const DK=[[0,140,0.6,-38],[3,140,14,-38],[11,232,10,-120],[41,-232,8,-120],[44,-232,16,-120],[62,140,16,-38],[66,140,0.6,-38]];
function droneAt(t){let i=0;while(i<DK.length-2&&t>=DK[i+1][0])i++;const a=DK[i],b=DK[i+1],u=clamp((t-a[0])/(b[0]-a[0]),0,1),e=i===2?u:sm(u);return V(a[1]+(b[1]-a[1])*e,a[2]+(b[2]-a[2])*e,a[3]+(b[3]-a[3])*e);}
const drS={t:-1,hd:0,spin:0,found:2,fodX:0,fodT:0,hit:false};drone.position.set(140,0.6,-38);
function startDrone(){if(drS.t>=0){toast('無人機巡檢中');return;}drS.t=0;drS.hit=false;drS.fodX=rnd(-170,170);fod.position.set(drS.fodX,0.08,rnd(-128,-112));fod.visible=false;toast('巡檢無人機起飛：沿跑道搜尋異物 FOD');guideSay('巡檢無人機起飛，沿著跑道搜尋異物。');}

/* --- 自動氣象站 --- */
const wst=new THREE.Group();wst.position.set(-190,0,-158);scene.add(wst);
box(5,0.2,5,M(0x9e9e9e),0,0.1,0,wst,false);cyl(0.12,0.16,8,steel,0,4,0,wst,8);
const anem=new THREE.Group();anem.position.y=8.4;wst.add(anem);cyl(0.06,0.06,0.5,steel,0,-0.2,0,anem,6);
for(let k=0;k<3;k++){const a=k*Math.PI*2/3,arm=box(0.6,0.04,0.04,steel,Math.cos(a)*0.3,0,-Math.sin(a)*0.3,anem,false);arm.rotation.y=a;const cup=add(new THREE.SphereGeometry(0.16,10,8,0,Math.PI*2,0,Math.PI/2),M(0xffffff,{side:THREE.DoubleSide}),Math.cos(a)*0.62,0,-Math.sin(a)*0.62,anem,false);cup.rotation.set(0,a,Math.PI/2);}
const vane=new THREE.Group();vane.position.set(0,7.6,0);wst.add(vane);box(1.6,0.06,0.06,steel,0,0,0,vane,false);add(new THREE.ConeGeometry(0.12,0.35,8),M(0xd63031),0.9,0,0,vane,false).rotation.z=-Math.PI/2;box(0.06,0.4,0.5,M(0xd63031),-0.8,0,0,vane,false).rotation.y=Math.PI/2;
{const sp=box(1.4,0.06,1,M(0x10213d,{metalness:.6,roughness:.25}),0,5.4,0.6,wst,false);sp.rotation.x=-0.6;}
const scr=new THREE.Group();scr.position.set(2.2,0,0);wst.add(scr);[[-0.4,-0.3],[0.4,-0.3],[-0.4,0.3],[0.4,0.3]].forEach(([x,z])=>cyl(0.04,0.04,1.2,steel,x,0.6,z,scr,5,false));
box(1.1,1.0,0.9,M(0xfafafa),0,1.7,0,scr);for(let i=0;i<5;i++)box(1.12,0.04,0.92,M(0xd0d0d0),0,1.3+i*0.2,0,scr,false);box(1.3,0.08,1.1,M(0xfafafa),0,2.25,0,scr,false);
box(0.6,0.7,0.3,M(0x7f8c8d),0,2.2,-0.2,wst,false);
add(new THREE.BoxGeometry(6,10,6),hitMat,0.6,5,0,wst,false);pick(wst,{kind:'wxstation'});
function hhmm(){const hh=Math.floor(hour),mm=Math.round((hour-hh)*60)%60;return [hh,mm];}
function metar(){const p=n=>String(n).padStart(2,'0'),[hh,mm]=hhmm();const dir=String((Math.round(wind.dir/10)*10)%360||360).padStart(3,'0');
 return 'METAR RCFA '+p(new Date().getDate())+p(hh)+p(mm)+'Z '+dir+p(Math.round(wind.kt))+'KT '+(raining?'3000 RA BKN012':'9999 FEW030')+' '+Math.round(wind.temp)+'/'+Math.round(wind.temp-(raining?2:6))+' Q'+Math.round(wind.qnh);}
function wxSpeech(){const [hh,mm]=hhmm();return '福爾摩沙機場氣象報告。模擬時間 '+hh+' 點'+(mm?mm+' 分':'整')+'。風向 '+Math.round(wind.dir)+' 度，風速 '+Math.round(wind.kt)+' 節。氣溫攝氏 '+Math.round(wind.temp)+' 度。'+(raining?'目前有雨，能見度約 3 公里，雲幕高度 1200 呎。':'天氣晴朗，能見度 10 公里以上。')+'修正海壓 '+Math.round(wind.qnh)+' 百帕，使用跑道 09。';}
function speakWx(){toast('🔊 '+metar());if(!started||muted){toast(metar()+'（開啟音效可聽語音播報）');return;}sayV(wxSpeech(),{interrupt:true,gender:'male'});}

/* --- 太陽能充電車棚 --- */
const solar=new THREE.Group();scene.add(solar);
const panelTex=canvasTex(256,128,(c,w,h)=>{c.fillStyle='#10213d';c.fillRect(0,0,w,h);c.strokeStyle='#7f9cc9';c.lineWidth=2;for(let x=0;x<=w;x+=32){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();}for(let y=0;y<=h;y+=32){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}});
panelTex.t.wrapS=panelTex.t.wrapT=THREE.RepeatWrapping;panelTex.t.repeat.set(3,3);
const panelMat=new THREE.MeshStandardMaterial({map:panelTex.t,metalness:.6,roughness:.25,emissive:0x0a1a33,emissiveIntensity:.25});
[105,119.5,134,148.5].forEach(x=>{const p=box(14.2,0.22,19,panelMat,x,5.1,102,solar);p.rotation.x=0.1;box(14.2,0.3,0.3,steel,x,4.7,102,solar,false);});
[98.5,116.8,134.2,152].forEach(x=>cyl(0.25,0.3,4.8,steel,x,2.4,102,solar,10));
const canLight=new THREE.MeshBasicMaterial({color:0x2a2a2a});[105,119.5,134,148.5].forEach(x=>box(12,0.06,0.5,canLight,x,4.55,102,solar,false));
const chargers=[];for(let j=0;j<8;j++){const x=102.3+j*5.8;box(0.5,1.5,0.4,M(0xf5f6fa),x,0.75,102,solar);const ringM=new THREE.MeshBasicMaterial({color:0x3ddc84});box(0.52,0.12,0.42,ringM,x,1.3,102,solar,false); chargers.push({ringM,busy:Math.random()<.6});}
add(new THREE.BoxGeometry(60,6,20),hitMat,125,3,102,solar,false);
let solarOn=true,solarKWh=1284;pick(solar,{kind:'solar'});
function solarKW(){const d=clamp(Math.sin((hour-6)/12*Math.PI),0,1);return 380*d*(raining?0.25:1);}

/* --- 觀景公園與復古螺旋槳飛機 --- */
const park=new THREE.Group();park.position.set(-205,0,104);scene.add(park);
{const pl=add(new THREE.CircleGeometry(17,40),M(0xd8cfbd,{roughness:.9}),0,0.06,0,park,false);pl.rotation.x=-Math.PI/2;
 const pth=add(new THREE.PlaneGeometry(4,26),M(0xd8cfbd,{roughness:.9}),26,0.055,-14,park,false);pth.rotation.set(-Math.PI/2,0,0.9);
 cyl(1.6,2,0.6,concrete,0,0.3,0,park,16);cyl(0.45,0.7,5,concrete,0,2.8,0,park,12);
 for(let k=0;k<5;k++){const a=k/5*Math.PI*2+0.3,bx=Math.cos(a)*13,bz=Math.sin(a)*13,bg=new THREE.Group();bg.position.set(bx,0,bz);bg.rotation.y=-a+Math.PI/2;park.add(bg);box(2.8,0.12,0.7,M(0x8d6e63),0,0.6,0,bg);box(2.8,0.6,0.1,M(0x8d6e63),0,0.95,-0.32,bg,false);[-1.2,1.2].forEach(x=>box(0.1,0.55,0.6,M(0x2d3436),x,0.3,0,bg,false));}
 for(let k=0;k<7;k++){const a=k/7*Math.PI*2,tx=Math.cos(a)*21,tz=Math.sin(a)*21;if(104+tz<92)continue;cyl(0.3,0.4,2.4,M(0x6b4a2b),tx,1.2,tz,park,6);add(new THREE.SphereGeometry(2.2,10,8),M(0x3f8f46),tx,3.8,tz,park);}
 const pt=canvasTex(512,192,(c,w,h)=>{c.fillStyle='#2d3436';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 40px '+FONT;c.fillText('復古螺旋槳客機',20,56);c.fillStyle='#f4f6f8';c.font='500 26px '+FONT;c.fillText('展示機 B-1830 · 1950 年代',20,104);c.fillText('Vintage Propeller Airliner',20,148);});
 box(3.2,1.3,0.15,M(0x2d3436),7,1.5,7,park);cyl(0.06,0.06,1,steel,7,0.5,7,park,5,false);screen(pt,3,1.12,7,1.5,7.09,0,park);}
function makeProp(){const g=new THREE.Group();g.rotation.order='YXZ';const sil=M(0xe4e8ec,{metalness:.35,roughness:.35}),red=M(0xc0392b,{metalness:.3,roughness:.4});
 const f=cyl(0.85,0.5,10,sil,0,0,0,g,18);f.rotation.z=Math.PI/2;const ns=cyl(0.9,0.85,1.2,red,5.5,0,0,g,18);ns.rotation.z=Math.PI/2;
 box(1.5,0.55,0.95,M(0x1c2a38,{metalness:.6,roughness:.2}),3.6,0.72,0,g,false);
 box(2.4,0.22,15,sil,1.4,-0.35,0,g);[-7.3,7.3].forEach(z=>box(2.42,0.24,1,red,1.4,-0.35,z,g,false));
 [-3.2,3.2].forEach(z=>{const n=cyl(0.42,0.36,1.8,sil,2.3,-0.35,z,g,12);n.rotation.z=Math.PI/2;});
 const fin=box(1.9,2.1,0.18,red,-4.6,1.2,0,g);fin.rotation.z=0.35;box(1.5,0.16,5.2,sil,-4.7,0.25,0,g);
 [-1.6,1.6].forEach(z=>{box(0.12,1.3,0.12,M(0x555555),1.8,-1.0,z,g,false);const w=cyl(0.36,0.36,0.24,M(0x1a1a1a),1.8,-1.7,z,g,12,false);w.rotation.x=Math.PI/2;});
 const prop=new THREE.Group();prop.position.set(6.15,0,0);g.add(prop);const sp=add(new THREE.ConeGeometry(0.38,0.8,14),red,0.35,0,0,prop,false);sp.rotation.z=-Math.PI/2;
 for(let k=0;k<3;k++){const b=box(0.08,3.4,0.28,M(0x2d3436,{metalness:.5}),0,0,0,prop,false);b.geometry.translate(0,1.7,0);b.rotation.x=k*Math.PI*2/3;}
 add(new THREE.BoxGeometry(13,4,16),hitMat,0,0,0,g,false);g.userData.prop=prop;return g;}
const vprop=makeProp();vprop.position.set(-205,6.2,104);vprop.rotation.set(0,0.65,0.16);scene.add(vprop);pick(vprop,{kind:'prop'});pick(park,{kind:'park'});
addAgent({role:'旅客',zone:'park',static:true,x:-196,z:113,ry:Math.PI*1.2,shirt:shirtPick(),bag:true});addAgent({role:'旅客',zone:'park',static:true,x:-198.5,z:114,ry:Math.PI*1.1,shirt:shirtPick()});
const SMN=160,smG=new THREE.BufferGeometry(),smP=new Float32Array(SMN*3).fill(-100),smV=new Float32Array(SMN*3),smL=new Float32Array(SMN);smG.setAttribute('position',new THREE.BufferAttribute(smP,3));
const smoke=new THREE.Points(smG,new THREE.PointsMaterial({color:0x8a8f96,size:1.1,transparent:true,opacity:.55,depthWrite:false}));smoke.frustumCulled=false;scene.add(smoke);let smI=0;
const prS={t:-1,spin:0};
function startProp(){if(prS.t>=0){toast('螺旋槳運轉中');return;}prS.t=0;toast('復古客機啟動引擎：螺旋槳開始轉動');guideSay('這架復古螺旋槳客機正在啟動引擎。');}

/* --- LED 航線地球儀（掛在航廈內） --- */
const LAND=[[[-10,36],[-9,43],[-2,48],[-5,58],[5,62],[15,69],[28,71],[45,68],[60,70],[75,73],[100,77],[115,74],[140,73],[160,70],[180,68],[178,64],[160,60],[155,58],[140,54],[135,44],[128,38],[126,35],[122,31],[120,23],[110,20],[108,15],[109,11],[105,9],[103,1],[100,6],[98,16],[94,16],[90,22],[86,20],[80,15],[77,8],[73,18],[67,24],[57,25],[56,22],[52,17],[44,12],[43,16],[35,28],[34,31],[36,36],[27,37],[24,38],[23,40],[20,40],[16,38],[12,44],[8,44],[3,43],[-1,37]],
 [[-17,21],[-16,28],[-10,31],[-6,36],[10,37],[11,33],[20,31],[32,31],[34,28],[39,18],[43,12],[51,12],[48,5],[40,-3],[40,-15],[35,-24],[31,-30],[20,-35],[18,-29],[12,-17],[13,-6],[9,0],[9,4],[-4,5],[-8,4],[-13,8],[-17,14]],
 [[-168,66],[-162,70],[-140,70],[-125,72],[-95,72],[-80,73],[-64,62],[-60,55],[-56,49],[-66,45],[-70,42],[-76,38],[-76,35],[-81,31],[-80,25],[-83,29],[-90,30],[-97,27],[-97,20],[-90,21],[-87,16],[-83,10],[-79,8],[-85,12],[-92,15],[-105,20],[-110,24],[-112,30],[-117,33],[-121,36],[-124,41],[-124,48],[-130,55],[-140,60],[-150,60],[-158,57],[-165,60]],
 [[-73,78],[-60,82],[-30,83],[-20,75],[-25,69],[-42,60],[-50,64],[-55,70]],
 [[-80,9],[-75,11],[-62,11],[-52,5],[-35,-5],[-39,-14],[-41,-22],[-48,-26],[-58,-35],[-63,-41],[-66,-47],[-69,-52],[-72,-50],[-74,-42],[-71,-30],[-70,-18],[-76,-14],[-81,-5],[-80,1]],
 [[114,-22],[122,-18],[130,-12],[137,-12],[142,-11],[146,-19],[153,-25],[151,-34],[146,-39],[138,-35],[131,-31],[115,-34]],
 [[130,31],[132,34],[135,34],[140,36],[141,41],[145,44],[142,45],[140,41],[139,38],[136,36],[131,34]],[[-5,50],[1,51],[2,53],[-2,57],[-5,58],[-6,56],[-3,54],[-5,52]],
 [[109,1],[117,7],[119,1],[116,-4],[110,-3]],[[95,5],[98,4],[106,-6],[104,-6],[98,0]],[[172,-35],[178,-38],[174,-41],[167,-46],[170,-44]],[[44,-13],[50,-15],[47,-25],[44,-22]],
 [[120,22],[121.5,25.3],[122,25],[121,21.9]],[[120,18],[122,18],[124,13],[126,7],[122,7],[120,14]],[[-24,64],[-14,66],[-14,64],[-22,63]],[[136,-2],[150,-6],[147,-10],[138,-8]]];
function drawGlobeTex(c,w,h){const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#061524');g.addColorStop(.5,'#0b2a48');g.addColorStop(1,'#061524');c.fillStyle=g;c.fillRect(0,0,w,h);
 const m=document.createElement('canvas');m.width=w;m.height=h;const mx=m.getContext('2d');mx.fillStyle='#fff';
 LAND.forEach(poly=>{mx.beginPath();poly.forEach(([lo,la],i)=>{const x=(lo+180)/360*w,y=(90-la)/180*h;i?mx.lineTo(x,y):mx.moveTo(x,y);});mx.closePath();mx.fill();});
 const d=mx.getImageData(0,0,w,h).data;c.fillStyle='#3ddc84';for(let y=3;y<h;y+=6)for(let x=3;x<w;x+=6){if(d[(y*w+x)*4]>128){c.beginPath();c.arc(x,y,2.1,0,7);c.fill();}}
 c.strokeStyle='rgba(95,211,255,.28)';c.lineWidth=1.5;for(let lo=-180;lo<=180;lo+=30){const x=(lo+180)/360*w;c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();}for(let la=-60;la<=60;la+=30){const y=(90-la)/180*h;c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}}
const GR=2.8,HUB={n:'台北',lo:121.23,la:25.08};
const DEST=[{n:'東京 成田',lo:140.39,la:35.77},{n:'首爾 仁川',lo:126.45,la:37.46},{n:'沖繩 那霸',lo:127.65,la:26.2},{n:'香港',lo:113.92,la:22.31},{n:'曼谷',lo:100.75,la:13.69},{n:'新加坡',lo:103.99,la:1.36},{n:'雪梨',lo:151.18,la:-33.94},{n:'阿姆斯特丹',lo:4.76,la:52.31},{n:'洛杉磯',lo:-118.41,la:33.94}];
function llPos(lo,la,r){const ph=(lo+180)*Math.PI/180,th=(90-la)*Math.PI/180;return V(-r*Math.cos(ph)*Math.sin(th),r*Math.cos(th),r*Math.sin(ph)*Math.sin(th));}
function gcKm(a,b){const R=6371,t=Math.PI/180,dl=(b.la-a.la)*t,dn=(b.lo-a.lo)*t,x=Math.sin(dl/2)**2+Math.cos(a.la*t)*Math.cos(b.la*t)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(x));}
const globeG=new THREE.Group();globeG.position.set(-62,FL+9.4,40);term.add(globeG);
const globe=new THREE.Group();globeG.add(globe);
const gTex=canvasTex(1024,512,drawGlobeTex);add(new THREE.SphereGeometry(GR,48,32),new THREE.MeshBasicMaterial({map:gTex.t,toneMapped:false}),0,0,0,globe,false);
{const rg=add(new THREE.TorusGeometry(GR+0.4,0.07,8,64),M(0x2c3e50,{metalness:.7,roughness:.3}),0,0,0,globeG,false);rg.rotation.x=Math.PI/2;
 for(let k=0;k<4;k++){const a=k*Math.PI/2+Math.PI/4;cyl(0.03,0.03,3.6,steel,Math.cos(a)*(GR+0.4),1.8,Math.sin(a)*(GR+0.4),globeG,4,false);}}
add(new THREE.SphereGeometry(0.1,10,8),new THREE.MeshBasicMaterial({color:0xff3b30}),...llPos(HUB.lo,HUB.la,GR*1.01).toArray(),globe,false);
const arcs=DEST.map((d,i)=>{const a=llPos(HUB.lo,HUB.la,1),b=llPos(d.lo,d.la,1),om=a.angleTo(b),pts=[];
 for(let k=0;k<=40;k++){const t=k/40,s=Math.sin(om),p=a.clone().multiplyScalar(Math.sin((1-t)*om)/s).add(b.clone().multiplyScalar(Math.sin(t*om)/s));p.multiplyScalar(GR*(1.01+0.32*Math.sin(Math.PI*t)*Math.min(1,om/1.1)));pts.push(p);}
 const curve=new THREE.CatmullRomCurve3(pts),mat=new THREE.MeshBasicMaterial({color:0x5fd3ff,transparent:true,opacity:.55,toneMapped:false});
 const tube=new THREE.Mesh(new THREE.TubeGeometry(curve,48,0.035,5,false),mat);globe.add(tube);
 add(new THREE.SphereGeometry(0.07,8,6),new THREE.MeshBasicMaterial({color:0xffd24a}),...llPos(d.lo,d.la,GR*1.01).toArray(),globe,false);
 const dot=add(new THREE.SphereGeometry(0.09,8,6),new THREE.MeshBasicMaterial({color:0xffffff}),0,0,0,globe,false);
 const km=gcKm(HUB,d);return {d,curve,mat,dot,km,mid:curve.getPoint(0.5),ph:i*0.13};});
add(new THREE.SphereGeometry(GR+0.6,12,10),hitMat,0,0,0,globeG,false);
let gSel=0,gFocus=0,gAuto=false,gAutoT=0;pick(globeG,{kind:'globe'});
function fmtDur(km){const h=km/820+0.4,H=Math.floor(h),m=Math.round((h-H)*60/5)*5;return (H?H+' 小時 ':'')+(m?m+' 分':'');}
function globeNext(silent){gSel=(gSel+1)%arcs.length;gFocus=9;const a=arcs[gSel];const t='下一個航點：'+a.d.n+'，距離約 '+Math.round(a.km/10)*10+' 公里，飛行時間約 '+fmtDur(a.km)+'。';toast('🌏 '+t);if(!silent)sayV(t,{interrupt:true});}

/* --- 操控面板新增 --- */
[{l:()=>busS.state==='idle'?'派遣接駁巴士':'接駁巴士執勤中…',f:dispatchBus},{l:()=>deS.state==='idle'?'除冰作業':'除冰中…',f:startDeice},
 {l:()=>drS.t>=0?'無人機巡檢中…':'無人機跑道巡檢',f:startDrone},{l:()=>prS.t>=0?'螺旋槳運轉中…':'啟動復古螺旋槳',f:startProp},
 {l:'語音播報氣象',f:speakWx},{l:'地球儀下一航點',f:()=>globeNext()},{l:()=>solarOn?'停止車棚充電':'啟動車棚充電',f:()=>{solarOn=!solarOn;}},{l:()=>tour.on?'結束語音導覽':'開始語音導覽',f:()=>tour.on?stopTour():startTour()}]
 .forEach(c=>{CTL.push(c);const b=document.createElement('button');b.className='mini';b.onclick=()=>{c.f();blip(990);syncCtl();};c.b=b;ctlEl.appendChild(b);});

function infoFor5(d){const k=d.kind;
 if(k==='remote')return {title:'BL 168 · A320',sub:'藍鵲航空 · 遠端機位 R1 · 往沖繩那霸',rows:()=>[['登機進度',Math.round(flightR.board)+' %'],['機翼結冰',Math.round(ice*100)+' %'],['登機方式','接駁巴士＋登機梯'],['油量',flightR.fuel+' %']],acts:[{l:()=>busS.state==='idle'?'派遣接駁巴士':'巴士執勤中…',f:dispatchBus},{l:()=>deS.state==='idle'?'除冰作業':'除冰中…',f:startDeice}]};
 if(k==='stairs')return {title:'登機梯車',sub:'沒有空橋的機位，旅客走登機梯上飛機',rows:()=>[['連接艙門','L1 前艙門'],['階梯','10 階'],['已登機',Math.round(flightR.board)+' %']]};
 if(k==='abus')return {title:'停機坪接駁巴士',sub:'航廈 ⇄ 遠端機位 R1',rows:()=>[['狀態',{idle:'航廈候車',go:'行駛中',unload:'旅客下車登機',back:'返回航廈'}[busS.state]],['今日趟次',busS.trips+' 趟'],['載客','每趟 6 人（示意）']],acts:[{l:()=>busS.state==='idle'?'立即發車':'執勤中…',f:dispatchBus}]};
 if(k==='deicer')return {title:'除冰車',sub:'噴灑加熱的乙二醇除冰液，清除機翼上的冰霜',quote:'機翼上只要有薄薄一層霜，就可能讓升力明顯下降，所以起飛前一定要除冰。',rows:()=>[['狀態',deS.state==='idle'?'待命':'噴灑中'],['機翼結冰',Math.round(ice*100)+' %'],['除冰液溫度','約 60 °C']],acts:[{l:()=>deS.state==='idle'?'開始除冰':'除冰中…',f:startDeice}]};
 if(k==='drone')return {title:'跑道巡檢無人機',sub:'沿跑道低空飛行，以攝影機與 AI 偵測異物（FOD）',quote:'跑道上的一顆螺絲，都可能被吸進引擎造成損壞。',rows:()=>[['狀態',drS.t<0?'停機坪待命':drS.t<11?'前往跑道':drS.t<41?'掃描跑道中':'返航'],['高度',Math.round(drone.position.y*3.28)+' ft'],['累計發現 FOD',drS.found+' 件']],acts:[{l:()=>drS.t>=0?'巡檢中…':'開始巡檢',f:startDrone},{l:'鏡頭跟過去',f:()=>flyTo(...VIEWS.drone)}]};
 if(k==='wxstation')return {title:'自動氣象站',sub:'測量風向、風速、氣溫、氣壓，每分鐘傳給塔台',quote:metar(),rows:()=>[['風向／風速',Math.round(wind.dir)+'° / '+Math.round(wind.kt)+' kt'],['氣溫',wind.temp.toFixed(1)+' °C'],['修正海壓','Q'+Math.round(wind.qnh)],['天氣',raining?'雨':'晴']],acts:[{l:'🔊 語音播報氣象',f:speakWx}]};
 if(k==='solar')return {title:'太陽能充電車棚',sub:'屋頂太陽能板發電，供電動車充電',rows:()=>[['目前發電',Math.round(solarKW())+' kW'],['今日累計',Math.round(solarKWh).toLocaleString()+' kWh'],['充電樁',chargers.filter(c=>c.busy).length+' / '+chargers.length+' 使用中'],['充電服務',solarOn?'開放':'暫停']],acts:[{l:()=>solarOn?'暫停充電':'開放充電',f:()=>{solarOn=!solarOn;}},{l:'鏡頭靠近',f:()=>flyTo(...VIEWS.solar)}]};
 if(k==='prop'||k==='park')return {title:'復古螺旋槳客機 B-1830',sub:'觀景公園展示機 · 1950 年代雙引擎客機（虛構機號）',quote:'螺旋槳飛機靠槳葉把空氣往後推產生推力；現代噴射客機則用渦輪扇引擎。',rows:()=>[['螺旋槳',prS.t<0?'靜止':Math.round(prS.spin*1200)+' rpm'],['展示年份','1950 年代'],['開放時間','08:00 – 20:00']],acts:[{l:()=>prS.t>=0?'運轉中…':'啟動螺旋槳',f:startProp},{l:'前往觀景公園',f:()=>flyTo(...VIEWS.park)}]};
 if(k==='globe'){const a=arcs[gSel];return {title:'LED 航線地球儀',sub:'掛在出境大廳上方，顯示本場直飛航點',rows:()=>{const a=arcs[gSel];return [['目前航點',a.d.n],['大圓距離','約 '+(Math.round(a.km/10)*10).toLocaleString()+' 公里'],['預估飛行','約 '+fmtDur(a.km)],['直飛航點',arcs.length+' 個']];},acts:[{l:'下一個航點',f:()=>globeNext()},{l:()=>gAuto?'停止自動輪播':'自動輪播',f:()=>{gAuto=!gAuto;gAutoT=0;}},{l:'鏡頭靠近',f:()=>{setRoof(false);flyTo(...VIEWS.globe);}}]};}
 return null;}

/* --- 語音導覽 --- */
const TOUR=[
 {t:'全景',v:VIEWS.all,s:'歡迎參加福爾摩沙國際機場語音導覽。這座機場有一條跑道 09/27，旁邊是航廈、塔台、貨運區與機場捷運。接下來，由我帶你走一圈。'},
 {t:'塔台',v:VIEWS.twr,s:'這是機場管制塔台，高五十七公尺。管制員用無線電指揮飛機起降，屋頂的雷達天線不停旋轉，掃描空中的航機。'},
 {t:'跑道',v:VIEWS.rwy,s:'跑道兩側的白色邊燈與進場燈，在夜間和壞天氣時引導飛機降落。跑道旁四盞 PAPI 燈，會告訴飛行員下滑角度是否正確。'},
 {t:'巡檢無人機',v:VIEWS.drone,s:'塔台旁的巡檢無人機，會沿著跑道低空飛行，用攝影機尋找跑道上的異物，避免異物被吸進飛機引擎。',f:()=>{if(drS.t<0)startDrone();}},
 {t:'出境大廳',v:VIEWS.term,roof:false,s:'走進航廈，旅客先看航班資訊看板，在自助報到機或櫃台報到、託運行李，再通過 X 光安檢與金屬探測門。'},
 {t:'航線地球儀',v:VIEWS.globe,roof:false,s:'抬頭看，大廳上方掛著 LED 航線地球儀，金色光點是本場的直飛航點，從台北出發，最遠可以飛到洛杉磯與阿姆斯特丹。',f:()=>{gSel=-1;globeNext(true);}},
 {t:'登機門與停機坪',v:VIEWS.gate,s:'登機門外是空橋，旅客可以直接走進機艙。停機坪上有加油車、空廚餐車與行李輸送車，大家分秒必爭，讓飛機準時推出。'},
 {t:'遠端機位',v:VIEWS.remote,s:'沒有空橋的遠端機位，旅客要搭接駁巴士，再走登機梯上飛機。天氣寒冷時，除冰車會在機翼噴灑除冰液，確保飛行安全。',f:()=>{if(busS.state==='idle')dispatchBus();if(deS.state==='idle')startDeice();}},
 {t:'貨運區',v:VIEWS.cargo,s:'貨運區的貨機，機鼻可以整個往上掀開。貨櫃升降車把貨櫃送進貨運站，冷鏈倉庫維持攝氏二到八度，保存疫苗和生鮮。'},
 {t:'入境大廳',v:VIEWS.arr,roof:false,s:'入境旅客通過自動通關閘門，在行李轉盤提領行李，再經過海關。檢疫犬小黑會嗅聞違規的肉製品與水果。'},
 {t:'陸側與太陽能車棚',v:VIEWS.solar,s:'航廈外是陸側車道與停車場。車棚屋頂鋪滿太陽能板，白天發電，提供電動車充電，讓機場更環保。'},
 {t:'觀景公園',v:VIEWS.park,s:'停車場旁的觀景公園，展示著一架復古螺旋槳客機，是拍照和看飛機起降的好地方。',f:()=>{if(prS.t<0)startProp();}},
 {t:'機場捷運',v:VIEWS.mrt,s:'最後，搭乘機場捷運就能直達市區。感謝你參加這次語音導覽，祝你旅途愉快！'}];
const tour={on:false,i:0,id:0,paused:false};
function speakOrWait(t){const min=Math.max(3500,t.length*170),t0=performance.now(),wait=()=>new Promise(r=>setTimeout(r,Math.max(0,min-(performance.now()-t0))));
 if(started&&!muted&&Speech.mode!=='off')return Speech.say(t,{interrupt:true}).then(()=>performance.now()-t0<min*0.4?wait():null);return wait();}
function tourShow(i){tour.i=clamp(i,0,TOUR.length-1);const s=TOUR[tour.i],my=++tour.id;tour.paused=false;$('#capPause').textContent='暫停';
 povAgent=null;riding=null;exitScope();followOn=false;controls.enabled=true;setRoof(s.roof!==false);flyTo(...s.v,2.2);
 document.querySelectorAll('#bar [data-v]').forEach(x=>x.classList.remove('on'));
 $('#capText').innerHTML='<b>'+(tour.i+1)+' / '+TOUR.length+'　'+esc(s.t)+'</b>'+esc(s.s);$('#caption').classList.add('on');
 $('#capPrev').disabled=tour.i===0;$('#capNext').textContent=tour.i===TOUR.length-1?'完成':'下一站';
 setTimeout(()=>{if(my!==tour.id||!tour.on)return;if(s.f)s.f();
  speakOrWait(s.s).then(()=>{if(my!==tour.id||!tour.on||tour.paused)return;setTimeout(()=>{if(my!==tour.id||!tour.on||tour.paused)return;if(tour.i<TOUR.length-1)tourShow(tour.i+1);else stopTour(true);},1500);});},2300);}
function startTour(){if(misOn){misOn=false;renderMis();}$('#card').hidden=true;cardLive=null;tour.on=true;$('#bTour').classList.add('on');$('#bTour').textContent='結束導覽';
 if(innerWidth<=760&&!dash.classList.contains('min'))setDashMin(true);Speech.stop();tourShow(0);}
function stopTour(done){if(!tour.on)return;tour.on=false;tour.id++;Speech.stop();$('#caption').classList.remove('on');$('#bTour').classList.remove('on');$('#bTour').textContent='語音導覽';if(done)toast('語音導覽結束，歡迎自由探索！');}
$('#bTour').onclick=()=>{Speech.unlock();tour.on?stopTour():startTour();};
$('#capStop').onclick=()=>stopTour();
$('#capNext').onclick=()=>{Speech.stop();if(tour.i<TOUR.length-1)tourShow(tour.i+1);else stopTour(true);};
$('#capPrev').onclick=()=>{Speech.stop();tourShow(tour.i-1);};
$('#capPause').onclick=()=>{if(!tour.paused){tour.paused=true;tour.id++;Speech.stop();$('#capPause').textContent='繼續';}else tourShow(tour.i);};

/* --- 語音設定對話框 --- */
const vd=$('#voiceDlg'),vf=$('#vForm');
function vSet(name,val){const r=vf.querySelector('[name='+name+'][value='+val+']');if(r)r.checked=true;}
function vGet(name){const r=vf.querySelector('[name='+name+']:checked');return r?r.value:'';}
function syncAz(){$('#azFields').style.display=vGet('prov')==='azure'?'':'none';}
function openVoice(){const c=Speech.cfg,st=Speech.status();vSet('prov',c.provider);vSet('voice',c.voice);$('#vKey').value='';$('#vKey').placeholder=st.hasKey?'已儲存金鑰（留空＝不變更）':'貼上 Speech 資源的金鑰';
 $('#vRegion').value=c.region||'';$('#vEndpoint').value=c.endpoint||'';$('#vRemember').checked=!!c.remember;$('#vRate').value=c.rate;$('#vRateV').textContent=(c.rate>0?'+':'')+c.rate+'%';
 $('#vNpc').checked=!!c.npc;$('#vGuide').checked=!!c.guide;$('#vStat').textContent='目前：'+({azure:'Azure 神經語音',browser:'瀏覽器內建語音',off:'語音已關閉'}[st.mode]);$('#vStat').className='';syncAz();
 if(vd.showModal)vd.showModal();else vd.setAttribute('open','');}
function closeVoice(){if(vd.close)vd.close();else vd.removeAttribute('open');}
function applyVoice(){const k=$('#vKey').value.trim();Speech.save({provider:vGet('prov')||'browser',voice:vGet('voice')||'female',region:$('#vRegion').value.trim().toLowerCase().replace(/\s+/g,''),endpoint:$('#vEndpoint').value.trim(),remember:$('#vRemember').checked,rate:+$('#vRate').value,npc:$('#vNpc').checked,guide:$('#vGuide').checked},k?k:undefined);$('#vKey').value='';}
vf.querySelectorAll('[name=prov]').forEach(r=>r.onchange=syncAz);
$('#vRate').oninput=e=>{const v=+e.target.value;$('#vRateV').textContent=(v>0?'+':'')+v+'%';};
async function vTest(g){applyVoice();Speech.unlock();Speech.setMuted(false);const s=$('#vStat');s.className='';s.textContent='測試中…';const r=await Speech.test(g);s.className=r.ok?'ok':'bad';s.textContent=(r.ok?'✔ ':'✖ ')+r.msg;if(muted)Speech.setMuted(true);}
$('#vTestF').onclick=()=>vTest('female');$('#vTestM').onclick=()=>vTest('male');
$('#vForget').onclick=()=>{Speech.forget();$('#vKey').placeholder='貼上 Speech 資源的金鑰';$('#vStat').className='';$('#vStat').textContent='已清除這台裝置上的金鑰';};
$('#vCancel').onclick=closeVoice;
vf.addEventListener('submit',e=>{e.preventDefault();applyVoice();closeVoice();toast('語音設定已儲存：'+({azure:'Azure '+Speech.status().voiceName,browser:'瀏覽器內建語音',off:'語音關閉'}[Speech.mode]));});
$('#bVoice').onclick=openVoice;$('#goVoice').onclick=openVoice;
Speech.on(st=>{$('#spk').classList.toggle('on',st.speaking);$('#vNow').textContent='語音：'+(st.mode==='azure'?'Azure '+st.voiceName:st.mode==='browser'?'瀏覽器內建（'+st.voiceName+'）':'已關閉');});
$('#spk').onclick=()=>Speech.stop();

/* --- 程式化音效（延遲建立） --- */
function propAudio(){if(!audio)return null;if(!audio.propG){try{const n=new Tone.Noise('brown').start(),f=new Tone.Filter(320,'lowpass'),am=new Tone.Gain(0),g=new Tone.Gain(0),l=new Tone.LFO(18,0.2,1).start();l.connect(am.gain);n.chain(f,am,g,audio.master);audio.propG=g;audio.propL=l;
 const o=new Tone.Oscillator(210,'sawtooth').start(),of=new Tone.Filter(900,'lowpass'),og=new Tone.Gain(0);o.chain(of,og,audio.master);audio.drnG=og;audio.drnO=o;}catch(e){audio.propG=null;}}return audio.propG?audio:null;}

/* --- 每幀更新 --- */
let acc5=0;
function update5(dt){
 // 接駁巴士
 if(busS.state==='idle'){busS.d=0;if(started){busS.auto-=dt;if(busS.auto<=0){busS.auto=75;dispatchBus();}}}
 else if(busS.state==='go'){busS.d+=dt*9;if(busS.d>=bTot){busS.d=bTot;busS.state='unload';busS.t=0;walkers.forEach(w=>{w.done=false;});}}
 else if(busS.state==='unload'){busS.t+=dt;let all=true;walkers.forEach((w,i)=>{const s=(busS.t-i*1.5)*1.25;if(w.done)return;all=false;if(s<0){w.p.g.visible=false;return;}
   if(s>=wTot){w.done=true;w.p.g.visible=false;flightR.board=Math.min(100,flightR.board+100/6);return;}const p=walkAt(s),q=walkAt(s+0.2);w.p.g.visible=true;w.p.g.position.set(p[0],p[1],p[2]);w.p.g.rotation.y=Math.atan2(q[0]-p[0],q[2]-p[2]);
   const ph=simT*7+i,k=Math.sin(ph);w.p.legL.rotation.x=k*0.5;w.p.legR.rotation.x=-k*0.5;w.p.armL.rotation.x=-k*0.4;w.p.armR.rotation.x=k*0.4;});
  if(all){busS.state='back';busS.trips++;if(flightR.board>=99)toast('BL 168 旅客登機完成（遠端機位 R1）');}}
 else if(busS.state==='back'){busS.d-=dt*9;if(busS.d<=0){busS.d=0;busS.state='idle';}}
 {const p=busAt(busS.d);abus.position.set(p.x,0,p.z);let th=busS.hd;if(busS.state==='go')th=Math.atan2(-p.dz,p.dx);else if(busS.state==='back')th=Math.atan2(p.dz,-p.dx);else if(busS.state==='idle')th=0;busS.hd+=angDiff(busS.hd,th)*Math.min(1,dt*3);abus.rotation.y=busS.hd;}
 // 除冰車
 ice=Math.min(0.9,ice+dt*(raining?0.012:(night?0.004:0.0015)));
 {let tx,tz,dy;const rest=[deicer.position.x+7,deicer.position.z,0.4];
  if(deS.state==='run'){deS.t+=dt;const t=deS.t;
   if(t<4){const k=sm(t/4);tx=rest[0]+(WING_R[0]-rest[0])*k;tz=rest[1]+(WING_R[1]-rest[1])*k;dy=rest[2]+(5.2-rest[2])*k;}
   else if(t<18){const u=0.5-0.5*Math.cos((t-4)/14*Math.PI*2);tx=WING_R[0]+(WING_T[0]-WING_R[0])*u;tz=WING_R[1]+(WING_T[1]-WING_R[1])*u;dy=5.2;ice=Math.max(0,ice-dt*0.07);
    const n=Math.ceil(dt*360);for(let q=0;q<n;q++){const i=(diI++)%DIN;dBasket.localToWorld(nozW.set(0.6,-1.2,0));diP[i*3]=nozW.x;diP[i*3+1]=nozW.y;diP[i*3+2]=nozW.z;diV[i*3]=rnd(-1.2,1.2);diV[i*3+1]=rnd(-6,-3);diV[i*3+2]=rnd(-1.2,1.2);diL[i]=1.4;}}
   else if(t<22){const k=sm((t-18)/4);tx=WING_R[0]+(rest[0]-WING_R[0])*k;tz=WING_R[1]+(rest[1]-WING_R[1])*k;dy=5.2+(rest[2]-5.2)*k;}
   else{deS.state='idle';tx=rest[0];tz=rest[1];dy=rest[2];toast('除冰完成：機翼已清潔，可以安全起飛');}}
  else{tx=rest[0];tz=rest[1];dy=rest[2];}
  deicerPose(tx,tz,dy);
  for(let i=0;i<DIN;i++){if(diL[i]<=0)continue;diL[i]-=dt;diV[i*3+1]-=12*dt;diP[i*3]+=diV[i*3]*dt;diP[i*3+1]+=diV[i*3+1]*dt;diP[i*3+2]+=diV[i*3+2]*dt;if(diP[i*3+1]<0.1||diL[i]<=0){diL[i]=0;diP[i*3+1]=-100;}}
  diG.attributes.position.needsUpdate=true;frostM.opacity=0.65*ice;}
 // 巡檢無人機
 if(drS.t>=0){drS.t+=dt;const t=drS.t;drS.spin=Math.min(1,drS.spin+dt*2);const p=droneAt(t),q=droneAt(t+0.3);drone.position.copy(p);const dx=q.x-p.x,dz=q.z-p.z,hz=Math.hypot(dx,dz);
  if(hz>0.05)drS.hd+=angDiff(drS.hd,Math.atan2(-dz,dx))*Math.min(1,dt*3);drone.rotation.set(0,drS.hd,-clamp(hz*0.04,0,0.22));dBeam.visible=t>=11&&t<41;
  if(t>=11&&t<41&&!drS.hit&&Math.abs(p.x-drS.fodX)<6){drS.hit=true;drS.found++;fod.visible=true;drS.fodT=120;sweepTo(drS.fodX,true);const dist=Math.round((226-drS.fodX)/10)*10;toast('⚠ 無人機發現跑道異物 FOD！距 27 跑道頭約 '+dist+' 公尺');sayV('注意，巡檢無人機在跑道上發現異物，已通報地勤清除。',{interrupt:true,gender:'male'});}
  if(t>66){drS.t=-1;drone.position.set(140,0.6,-38);dBeam.visible=false;toast('巡檢無人機已返回停機坪');}}
 else drS.spin=Math.max(0,drS.spin-dt*0.8);
 dRot.forEach((r,i)=>r.rotation.y+=dt*drS.spin*(i%2?60:-60));dLed.color.setHex((simT%0.8)<0.15?0xff3b30:0x330000);
 if(drS.fodT>0){drS.fodT-=dt;fodRingM.opacity=0.5+0.5*Math.sin(simT*8);if(drS.fodT<=0)fod.visible=false;}
 // 氣象站
 anem.rotation.y+=dt*(1+wind.kt*0.45);{const to=(wind.dir+180)*Math.PI/180,vx=Math.sin(to),vz=-Math.cos(to);vane.rotation.y=Math.atan2(-vz,vx)+Math.PI+Math.sin(simT*2)*0.05;}
 // 太陽能車棚
 solarKWh+=solarKW()*dt/3600*30;canLight.color.setHex(night?0xfff3d6:0x2a2a2a);panelMat.emissiveIntensity=night?0.05:0.25;
 chargers.forEach((c,i)=>{const on=solarOn&&c.busy;c.ringM.color.setHex(!solarOn?0x555555:on?((Math.sin(simT*3+i)>0)?0x3ddc84:0x0f5f34):0x5fd3ff);});
 // 螺旋槳
 if(prS.t>=0){prS.t+=dt;const t=prS.t;prS.spin=t<3?sm(t/3):t<14?1:Math.max(0,1-(t-14)/4);if(t<4||Math.random()<dt*20){const n=t<4?3:1;for(let q=0;q<n;q++){const i=(smI++)%SMN;vprop.localToWorld(tmpW.set(4.2,-0.4,rnd(-3.4,3.4)));smP[i*3]=tmpW.x;smP[i*3+1]=tmpW.y;smP[i*3+2]=tmpW.z;smV[i*3]=rnd(-2,0);smV[i*3+1]=rnd(0.6,1.8);smV[i*3+2]=rnd(-0.6,0.6);smL[i]=2.6;}}
  if(t>18){prS.t=-1;prS.spin=0;toast('螺旋槳已停止');}}
 vprop.userData.prop.rotation.x+=dt*prS.spin*42;
 for(let i=0;i<SMN;i++){if(smL[i]<=0)continue;smL[i]-=dt;smP[i*3]+=smV[i*3]*dt;smP[i*3+1]+=smV[i*3+1]*dt;smP[i*3+2]+=smV[i*3+2]*dt;if(smL[i]<=0)smP[i*3+1]=-100;}smG.attributes.position.needsUpdate=true;
 // 地球儀
 if(gAuto){gAutoT+=dt;if(gAutoT>7){gAutoT=0;globeNext(true);}}
 if(gFocus>0){gFocus-=dt;globeG.getWorldPosition(tmpW);const cx=camera.position.x-tmpW.x,cz=camera.position.z-tmpW.z,m=arcs[gSel].mid;const want=Math.atan2(cx,cz)-Math.atan2(m.x,m.z);globe.rotation.y+=angDiff(globe.rotation.y,want)*Math.min(1,dt*2.5);}
 else globe.rotation.y+=dt*0.18;
 arcs.forEach((a,i)=>{const sel=i===gSel;a.mat.color.setHex(sel?0xffd24a:0x5fd3ff);a.mat.opacity=sel?1:0.4;const u=(((simT*(sel?0.22:0.12)+a.ph)%1)+1)%1;a.dot.position.copy(a.curve.getPoint(u));a.dot.visible=sel||i%2===0;});
 // 音效
 acc5+=dt;if(acc5>0.15&&audio){acc5=0;const A=propAudio();if(A){const att=p=>clamp(110/Math.max(camera.position.distanceTo(p),1),0,1);try{A.propG.gain.rampTo(!muted?0.45*prS.spin*att(vprop.position):0,0.2);A.propL.frequency.rampTo(6+prS.spin*30,0.3);A.drnG.gain.rampTo(!muted?0.035*drS.spin*att(drone.position):0,0.2);A.drnO.frequency.rampTo(160+drS.spin*120,0.3);}catch(e){}}}
}

/* ========== v6：機場旅館、停車場柵欄、計程車排班、ILS 儀器降落系統、油庫、機場監視雷達、跑道清掃車、特技飛行表演 ========== */
Object.assign(VIEWS,{hotel:[[285,52,44],[208,18,108]],taxi:[[62,13,100],[42,1,74]],south:[[5,108,-292],[0,2,-162]],ils:[[300,34,-86],[250,2,-120]],show:[[-150,45,-250],[0,100,-120]]});
Object.assign(EN,{hotel:'Airport Hotel',pgate:'Parking Entry Gate',taxi:'Taxi Stand',ils:'Instrument Landing System (ILS)',fuelfarm:'Fuel Farm',asr:'Airport Surveillance Radar (ASR)',sweeper:'Runway Sweeper',airshow:'Aerobatic Display Team'});
ROLE_EN['門房']='Doorman';QUOTES['門房']=['歡迎光臨，行李交給我吧！','旅館接駁車每 15 分鐘一班。','頂樓旋轉餐廳可以看到飛機起降喔。'];
function mkPath(P){const seg=[];let tot=0;for(let i=0;i<P.length-1;i++){const l=Math.hypot(P[i+1][0]-P[i][0],P[i+1][1]-P[i][1]);seg.push(l);tot+=l;}
 return {tot,at(d){let i=0;d=clamp(d,0,tot);while(i<seg.length-1&&d>seg[i]){d-=seg[i];i++;}const a=P[i],b=P[i+1],f=seg[i]?d/seg[i]:0;return {x:a[0]+(b[0]-a[0])*f,z:a[1]+(b[1]-a[1])*f,hd:Math.atan2(-(b[1]-a[1]),b[0]-a[0])};}};}
function beam(a,b,r,mat,parent){const d=b.clone().sub(a),m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,d.length(),6),mat);m.position.copy(a).add(b).multiplyScalar(0.5);m.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());m.castShadow=true;parent.add(m);return m;}

/* --- 機場旅館 --- */
const hotel=new THREE.Group();hotel.position.set(215,0,112);scene.add(hotel);
const HOW=30,HOH=40,HOD=20,HOF=12,HOC=10;
const hLit=new Uint8Array(HOF*HOC).map(()=>Math.random()<.45?1:0);let hHi=-1,hHiT=0,hGuests=312;
function hotelFacade(c,w,h){c.fillStyle='#d8d2c4';c.fillRect(0,0,w,h);const cw=w/HOC,rh=h/HOF;
 for(let f=0;f<HOF-1;f++){for(let k=0;k<HOC;k++){c.fillStyle='#33485a';c.fillRect(k*cw+6,f*rh+8,cw-12,rh-14);}c.fillStyle='#bdb5a4';c.fillRect(0,f*rh,w,3);}
 c.fillStyle='#2a3a48';c.fillRect(0,(HOF-1)*rh+6,w,rh-6);}
function hotelGlow(c,w,h,lit,hi){c.fillStyle='#000';c.fillRect(0,0,w,h);const cw=w/HOC,rh=h/HOF;
 for(let f=0;f<HOF-1;f++)for(let k=0;k<HOC;k++){const i=f*HOC+k;if(lit[i]||i===hi){c.fillStyle=i===hi?'#5fd3ff':((i*7)%5?'#ffd27a':'#fff0c8');c.fillRect(k*cw+6,f*rh+8,cw-12,rh-14);}}
 c.fillStyle='#ffe2a8';c.fillRect(0,(HOF-1)*rh+6,w,rh-6);}
const hFac=canvasTex(512,512,hotelFacade);
const hGlow=canvasTex(512,512,(c,w,h)=>hotelGlow(c,w,h,hLit,hHi));
const sideLit=new Uint8Array(HOF*HOC).map(()=>Math.random()<.4?1:0);const hGlow2=canvasTex(512,512,(c,w,h)=>hotelGlow(c,w,h,sideLit,-1));
const hFront=new THREE.MeshStandardMaterial({map:hFac.t,emissive:0xffffff,emissiveMap:hGlow.t,emissiveIntensity:.1,roughness:.6});
const hSide=new THREE.MeshStandardMaterial({map:hFac.t,emissive:0xffffff,emissiveMap:hGlow2.t,emissiveIntensity:.1,roughness:.6});
{const m=new THREE.Mesh(new THREE.BoxGeometry(HOW,HOH,HOD),[hSide,hSide,M(0x7f8c8d),M(0x7f8c8d),hSide,hFront]);m.position.y=HOH/2;m.castShadow=m.receiveShadow=true;hotel.add(m);}
const hSign=canvasTex(1024,160,(c,w,h)=>{c.fillStyle='#14324a';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 64px '+FONT;c.textBaseline='middle';c.fillText('福爾摩沙機場旅館',28,h/2+2);c.fillStyle='#fff';c.font='700 34px '+FONT;c.textAlign='right';c.fillText('FORMOSA AIRPORT HOTEL',w-28,h/2+4);});
screen(hSign,24,3.75,0,HOH-3.2,-HOD/2-0.06,Math.PI,hotel);
const rRest=new THREE.Group();rRest.position.y=HOH;hotel.add(rRest);
const rRestM=new THREE.MeshStandardMaterial({color:0x2c3e50,metalness:.6,roughness:.2,emissive:0xffc46b,emissiveIntensity:0});
cyl(7,7,0.6,M(0x95a5a6),0,0.3,0,hotel,24).position.y=HOH+0.3;cyl(8,7.2,3.4,rRestM,0,2.3,0,rRest,24);cyl(8.3,8.3,0.4,M(0xecf0f1),0,4.2,0,rRest,24);
for(let k=0;k<12;k++){const a=k/12*Math.PI*2;box(0.25,3.4,0.25,M(0xecf0f1),Math.cos(a)*8,2.3,Math.sin(a)*8,rRest,false);}
cyl(0.2,0.3,6,steel,0,HOH+7,0,hotel,8);const hBeacon=new THREE.MeshBasicMaterial({color:0xff2222});add(new THREE.SphereGeometry(0.45,10,8),hBeacon,0,HOH+10.2,0,hotel,false);
box(12,0.4,5,M(0xecf0f1),0,4.2,-HOD/2-2.5,hotel);[-5.5,5.5].forEach(x=>cyl(0.18,0.18,4,steel,x,2,-HOD/2-4.6,hotel,8));
const rDoor=new THREE.Group();rDoor.position.set(0,0,-HOD/2-0.9);hotel.add(rDoor);cyl(1.5,1.5,3,glass,0,1.5,0,hotel,20,false).position.set(0,1.5,-HOD/2-0.9);
for(let k=0;k<2;k++){const p=box(2.9,2.8,0.06,glass,0,1.5,0,rDoor,false);p.rotation.y=k*Math.PI/2;}
const hElev=new THREE.Group();hElev.position.set(HOW/2+1.4,0,-3);hotel.add(hElev);box(0.2,HOH,0.2,steel,0,HOH/2,1.4,hotel,false).position.set(HOW/2+1.4,HOH/2,-1.6);box(0.2,HOH,0.2,steel,HOW/2+1.4,HOH/2,-4.4,hotel,false);
box(2.4,3,2.4,glass,0,0,0,hElev,false);box(2.5,0.2,2.5,M(0x95a5a6,{metalness:.6}),0,-1.5,0,hElev,false);box(2.5,0.2,2.5,M(0x95a5a6,{metalness:.6}),0,1.5,0,hElev,false);
add(new THREE.BoxGeometry(HOW+4,HOH+10,HOD+8),hitMat,0,(HOH+10)/2,-2,hotel,false);pick(hotel,{kind:'hotel'});
const doorman=addAgent({role:'門房',static:true,x:211,z:99.5,ry:Math.PI,shirt:0x8e2b4f,pants:0x1b2838,cap:0x8e2b4f});
function checkIn(){const free=[];hLit.forEach((v,i)=>{if(!v&&i<(HOF-1)*HOC)free.push(i);});if(!free.length){hLit.fill(0);toast('旅館退房高峰，客房重新開放');return;}
 const i=pickR(free);hLit[i]=1;hHi=i;hHiT=4;hGlow.redraw();hGuests++;const floor=HOF-Math.floor(i/HOC),room=floor*100+(i%HOC)+1;
 toast('🏨 入住成功：'+floor+' 樓，'+room+' 號房（窗戶亮藍燈）');doorman.wave=3;sayV('歡迎入住福爾摩沙機場旅館，您的房號是 '+room+' 號，祝您住宿愉快。',{interrupt:true,gender:'female'});}

/* --- 停車場入口柵欄 --- */
{const dw=add(new THREE.PlaneGeometry(10,12),M(0x34373c),167,0.042,90,scene,false);dw.rotation.x=-Math.PI/2;}
const pg=new THREE.Group();pg.position.set(167,0,92);scene.add(pg);
box(2,2.6,2,M(0xecf0f1),4.2,1.3,0,pg);box(2.6,0.25,2.6,M(0x0a7d6b),4.2,2.72,0,pg,false);box(1.4,0.9,0.06,M(0x1c2a38,{metalness:.6,roughness:.2}),4.2,1.7,-1.02,pg,false);
box(0.6,1.4,0.5,M(0x2d3436),2.4,0.7,-1.4,pg);const pTicket=new THREE.MeshBasicMaterial({color:0x33ff66});box(0.4,0.12,0.05,pTicket,2.4,1.25,-1.67,pg,false);
cyl(0.18,0.22,1.2,M(0xf1c40f),2.6,0.6,0,pg,8);
const pArm=new THREE.Group();pArm.position.set(2.6,1.15,0);pg.add(pArm);
{const st=stripeTex('#d63031','#ffffff');st.t.repeat.set(4,1);const g=new THREE.BoxGeometry(5.4,0.18,0.18);g.translate(-2.7,0,0);add(g,new THREE.MeshStandardMaterial({map:st.t}),0,0,0,pArm,false);}
const pc={state:'idle',d:0,t:0,auto:14,count:2318,free:136,arm:0,hd:Math.PI};
const pSign=canvasTex(256,128,(c,w,h)=>{c.fillStyle='#07090c';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 34px '+FONT;c.fillText('P 停車場',14,44);c.fillStyle='#3ddc84';c.font='700 34px '+FONT;c.fillText('空位 '+pc.free,14,100);});
cyl(0.1,0.1,3.4,steel,6.2,1.7,-1,pg,6,false);
add(new THREE.BoxGeometry(9,4,4),hitMat,2.4,1.5,0,pg,false);pick(pg,{kind:'pgate'});
const pCar=makeCar(0xc0392b);pCar.visible=false;pick(pCar,{kind:'pgate'});
const PC1=mkPath([[252,83],[176,83],[167,86.5],[167,89.8]]),PC2=mkPath([[167,89.8],[167,112],[152,112],[40,112]]);
screen(pSign,2.4,1.2,6.2,3.6,-1.06,Math.PI,pg);
function parkCar(){if(pc.state!=='idle'){toast('柵欄前已有車輛');return;}pc.state='in';pc.d=0;pc.hd=Math.PI;pCar.children[0].material=M(pickR([0xffffff,0x222222,0xc0392b,0x2e86de,0x7f8c8d,0x16a085]),{metalness:.4,roughness:.35});pCar.visible=true;}

/* --- 計程車排班站 --- */
const TAXI_Z=74.6,taxiQ=[];
for(let i=0;i<4;i++){const c=makeCar(0xf1c40f,4.4,1.5,1.9);const s=box(0.9,0.32,0.45,M(0xffffff,{emissive:0xffd24a,emissiveIntensity:.5}),0,2.0,0,c,false);box(4.42,0.12,1.92,M(0x222222),0,0.95,0,c,false);
 c.position.set(34+i*6,0,TAXI_Z);c.rotation.y=Math.PI;pick(c,{kind:'taxi'});taxiQ.push(c);}
{const ts=canvasTex(256,128,(c,w,h)=>{c.fillStyle='#f1c40f';c.fillRect(0,0,w,h);c.fillStyle='#14110a';c.font='900 54px '+FONT;c.textBaseline='middle';c.fillText('計程車',16,46);c.font='900 40px '+FONT;c.fillText('TAXI 🚕',16,98);});
 const g=new THREE.Group();g.position.set(29.5,0,71.6);scene.add(g);cyl(0.1,0.1,3.4,steel,0,1.7,0,g,6);screen(ts,1.8,0.9,0,3.2,0.06,0,g);screen(ts,1.8,0.9,0,3.2,-0.06,Math.PI,g);
 box(14,0.12,2.6,M(0x0a7d6b),40,2.9,71,scene,false);[34,46].forEach(x=>cyl(0.08,0.08,2.9,steel,x,1.45,70,scene,6,false));
 add(new THREE.BoxGeometry(3,4,3),hitMat,0,2,0,g,false);pick(g,{kind:'taxi'});}
const taxiPax=addAgent({role:'旅客',zone:'land',static:true,x:33,z:71.8,ry:0,shirt:0xe84393,bag:true});
const TX_OUT=mkPath([[34,TAXI_Z],[28,79],[20,83],[-262,83]]);
const tx={state:'wait',t:0,served:486,auto:22,out:null,d:0};
function callTaxi(){if(tx.state!=='wait'){toast('計程車正在載客');return;}tx.state='board';tx.t=0;toast('🚕 旅客 '+taxiPax.name+' 叫車，排班第一台計程車上前載客');}

/* --- ILS 儀器降落系統 --- */
const ils=new THREE.Group();scene.add(ils);
box(1.2,0.3,29,M(0x7f8c8d),252,0.15,-120,ils,false);
for(let i=0;i<14;i++){const z=-133+i*2;cyl(0.07,0.07,2.6,steel,252,1.3,z,ils,6,false);box(1.6,0.08,0.08,M(0xecf0f1),252,2.6,z,ils,false);box(1.1,0.08,0.08,M(0xecf0f1),252,2.2,z,ils,false);}
box(3,2.4,3,M(0xecf0f1),259,1.2,-138,ils);box(3.2,0.2,3.2,M(0xd63031),259,2.5,-138,ils,false);
for(let k=0;k<6;k++)cyl(0.28,0.3,2,M(k%2?0xffffff:0xd63031),-200,1+k*2,-147,ils,8);
for(let k=0;k<3;k++)box(0.8,0.6,0.3,M(0xdfe6e9),-200,4+k*3,-146.6,ils,false);box(2.4,2,2.4,M(0xecf0f1),-196,1,-149,ils);
add(new THREE.BoxGeometry(6,4,32),hitMat,254,2,-122,ils,false);add(new THREE.BoxGeometry(6,13,6),hitMat,-198,6,-148,ils,false);pick(ils,{kind:'ils'});
const ilsBeams=new THREE.Group();ilsBeams.visible=false;scene.add(ilsBeams);
function fan(pts,col,op){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pts.flat()),3));g.computeVertexNormals();
 const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:op,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));ilsBeams.add(m);return m;}
fan([[252,1.6,-120],[-760,1.6,-175],[-760,1.6,-65]],0x3ddc84,.16);
fan([[-200,0.4,-120],[-760,60,-134],[-760,60,-106]],0xff4fd8,.2);
{const lg=new THREE.BufferGeometry().setFromPoints([V(252,1.7,-120),V(-760,1.7,-120)]);ilsBeams.add(new THREE.Line(lg,new THREE.LineBasicMaterial({color:0x3ddc84})));
 const gg=new THREE.BufferGeometry().setFromPoints([V(-200,0.4,-120),V(-760,60,-120)]);ilsBeams.add(new THREE.Line(gg,new THREE.LineBasicMaterial({color:0xff4fd8})));}
let ilsOn=false;function setIls(on){ilsOn=on;ilsBeams.visible=on;}
function toggleIls(){setIls(!ilsOn);toast(ilsOn?'顯示 ILS 訊號：綠色＝左右定位台、粉紅＝下滑台':'隱藏 ILS 訊號');if(ilsOn)guideSay('綠色扇形是左右定位台，讓飛機對準跑道中心線；粉紅色是下滑台，引導飛機以固定角度下降。');}

/* --- 油庫 --- */
const farm=new THREE.Group();farm.position.set(58,0,-168);scene.add(farm);
{const pad=add(new THREE.PlaneGeometry(66,24),M(0xa4a9ae),0,0.04,0,farm,false);pad.rotation.x=-Math.PI/2;}
[[0,11,64,0.6],[0,-11,64,0.6]].forEach(([x,z,w,d])=>box(w,1.2,d,concrete,x,0.6,z,farm));[-32,32].forEach(x=>box(0.6,1.2,22,concrete,x,0.6,0,farm));
const tankLv=[0.72,0.45,0.88],tankFill=[];
[-20,0,20].forEach((x,i)=>{cyl(7,7,10,M(0xeef1f4,{metalness:.3,roughness:.5}),x,5,0,farm,28);cyl(0.8,7.1,1.3,M(0xdfe6e9),x,10.6,0,farm,28);cyl(7.05,7.05,0.8,M(0xd63031),x,8.6,0,farm,28,false);
 const lt=canvasTex(256,96,(c,w,h)=>{c.fillStyle='#ffffff';c.fillRect(0,0,w,h);c.fillStyle='#d63031';c.font='900 40px '+FONT;c.textBaseline='middle';c.fillText('JET A-1  #'+(i+1),14,h/2+2);});
 screen(lt,5,1.9,x-2,5.4,-7.08,Math.PI,farm);
 box(0.9,9.2,0.15,M(0x2d3436),x+3.2,5,-6.4,farm,false);const fg=new THREE.BoxGeometry(0.62,1,0.2);fg.translate(0,0.5,0);const fm=new THREE.Mesh(fg,new THREE.MeshBasicMaterial({color:0x3ddc84}));fm.position.set(x+3.2,0.5,-6.55);farm.add(fm);tankFill.push(fm);
 for(let k=0;k<10;k++)box(0.08,0.08,0.7,steel,x-6.9,0.8+k*1,0.4,farm,false);});
box(6,3.2,4,M(0xbdc3c7),38,1.6,6,farm);box(6.2,0.3,4.2,M(0xd63031),38,3.3,6,farm,false);
const flowTex=stripeTex('#596370','#ffd24a');flowTex.t.repeat.set(14,1);
box(58,0.7,0.7,new THREE.MeshStandardMaterial({map:flowTex.t,metalness:.5,roughness:.4}),4,1,8.4,farm);
[-20,0,20].forEach(x=>cyl(0.3,0.3,1.4,steel,x,1.6,7.6,farm,8,false));
const tanker=makeCar(0xecf0f1,9,2.6,2.6,{flat:true});tanker.position.set(58+44,0,-168+6);tanker.rotation.y=Math.PI/2;
{const t=cyl(1.25,1.25,6,M(0xdfe6e9,{metalness:.6,roughness:.3}),-1,2.6,0,tanker,18);t.rotation.z=Math.PI/2;box(2,2.1,2.5,M(0x0a7d6b),3.2,1.8,0,tanker);}
const tankerLight=new THREE.MeshBasicMaterial({color:0x442200});add(new THREE.SphereGeometry(0.25,8,6),tankerLight,3.2,3.0,0,tanker,false);
add(new THREE.BoxGeometry(70,12,26),hitMat,0,6,0,farm,false);pick(farm,{kind:'fuelfarm'});pick(tanker,{kind:'fuelfarm'});
let farmFill=false,farmTotal=0;
function fillFarm(){if(farmFill){toast('油庫補油中');return;}farmFill=true;toast('油罐車連接管線，開始為油庫補充 Jet A-1 燃油');guideSay('油罐車正在為油庫補充航空燃油。');}

/* --- 機場監視雷達 ASR --- */
const asr=new THREE.Group();asr.position.set(-60,0,-168);scene.add(asr);
{const lm=M(0xbdc3c7,{metalness:.5,roughness:.4});[[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([a,b])=>beam(V(a*3.2,0,b*3.2),V(a*1.3,16,b*1.3),0.18,lm,asr));
 [4,8,12].forEach(y=>{const r=3.2-(1.9*y/16);[[0,r,2*r,0.12],[0,-r,2*r,0.12]].forEach(([x,z,w,d])=>box(w,0.15,d,lm,x,y,z,asr,false));[[r,0],[-r,0]].forEach(([x,z])=>box(0.12,0.15,2*r,lm,x,y,z,asr,false));});
 box(4.2,0.4,4.2,M(0x7f8c8d),0,16.2,0,asr);box(5,3,4,M(0xecf0f1),8,1.5,0,asr);}
const asrRot=new THREE.Group();asrRot.position.y=16.8;asr.add(asrRot);cyl(0.5,0.6,1,M(0x34495e),0,0.5,0,asrRot,12);
{const r=box(0.3,3.2,10,M(0xdfe6e9,{metalness:.4}),0.6,2.4,0,asrRot);r.rotation.z=-0.22;box(1.6,0.12,0.12,M(0x34495e),1.3,1.6,0,asrRot,false);}
add(new THREE.BoxGeometry(12,22,12),hitMat,2,11,0,asr,false);pick(asr,{kind:'asr'});
const asrSweep=new THREE.Group();asrSweep.position.set(-60,0.25,-168);asrSweep.visible=false;scene.add(asrSweep);
{const sg=new THREE.CircleGeometry(460,24,-0.09,0.18);sg.rotateX(-Math.PI/2);asrSweep.add(new THREE.Mesh(sg,new THREE.MeshBasicMaterial({color:0x3ddc84,transparent:true,opacity:.22,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending})));}
const asrRings=new THREE.Group();asrRings.visible=false;scene.add(asrRings);
[150,300,450].forEach(r=>{const pts=[];for(let k=0;k<=96;k++){const a=k/96*Math.PI*2;pts.push(V(-60+Math.cos(a)*r,0.3,-168+Math.sin(a)*r));}asrRings.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0x3ddc84,transparent:true,opacity:.5})));});
let asrOn=false;function toggleAsr(){asrOn=!asrOn;asrSweep.visible=asrRings.visible=asrOn;toast(asrOn?'顯示雷達波束與距離環':'隱藏雷達波束');}

/* --- 跑道清掃車 --- */
const sweeper=makeCar(0xff8c00,6,2.4,2.4,{flat:true});sweeper.position.set(222,0,-64);sweeper.rotation.y=Math.PI;
box(2,1.9,2.4,M(0xff8c00),2,1.6,0,sweeper);box(2.02,0.7,2.42,M(0x1c2a38,{metalness:.6,roughness:.2}),2.1,2.0,0,sweeper,false);box(3.4,2,2.4,M(0xecf0f1),-1.2,1.8,0,sweeper);
const swBr=[-1,1].map(k=>{const g=new THREE.Group();g.position.set(3,0.25,k*1.3);sweeper.add(g);cyl(0.8,0.8,0.25,M(0x2d3436),0,0,0,g,14,false);for(let q=0;q<6;q++){const b=box(1.6,0.06,0.08,M(0xf1c40f),0,-0.1,0,g,false);b.rotation.y=q*Math.PI/6;}return g;});
const swBeacon=new THREE.MeshBasicMaterial({color:0x442200});add(new THREE.SphereGeometry(0.25,8,6),swBeacon,2,2.7,0,sweeper,false);
add(new THREE.BoxGeometry(7,3.5,3.5),hitMat,0,1.6,0,sweeper,false);pick(sweeper,{kind:'sweeper'});
const DSN=300,dsG=new THREE.BufferGeometry(),dsP=new Float32Array(DSN*3).fill(-100),dsV=new Float32Array(DSN*3),dsL=new Float32Array(DSN);dsG.setAttribute('position',new THREE.BufferAttribute(dsP,3));
const dust=new THREE.Points(dsG,new THREE.PointsMaterial({color:0xb7a88f,size:0.9,transparent:true,opacity:.55,depthWrite:false}));dust.frustumCulled=false;scene.add(dust);let dsI=0;
const sw={state:'home',d:0,t:0,path:null,hd:Math.PI,fod:false,jobs:41};
function sweepTo(x,fodJob){if(sw.state!=='home'){if(!fodJob)toast('清掃車執勤中');return;}sw.path=mkPath([[222,-64],[228,-98],[230,-120],[x,-120]]);sw.state='go';sw.d=0;sw.fod=!!fodJob;
 toast(fodJob?'跑道清掃車出動，前往移除異物':'跑道清掃車出動，清掃 09/27 跑道');if(!fodJob)guideSay('跑道清掃車出動，清除跑道上的碎石與橡膠屑。');}

/* --- 特技飛行表演 --- */
function makeJet(col){const g=new THREE.Group();const m=M(col,{metalness:.4,roughness:.35}),w=M(0xffffff,{metalness:.3,roughness:.4});
 const f=cyl(0.45,0.6,7,m,0,0,0,g,12);f.rotation.x=Math.PI/2;const n=add(new THREE.ConeGeometry(0.45,2.2,12),m,0,0,4.6,g);n.rotation.x=Math.PI/2;
 add(new THREE.SphereGeometry(0.42,10,8),M(0x1c2a38,{metalness:.6,roughness:.15}),0,0.4,1.9,g,false).scale.set(1,0.7,2.2);
 box(7,0.12,2.4,w,0,-0.1,-0.9,g);[-3.5,3.5].forEach(x=>box(0.3,0.14,2.4,m,x,-0.1,-0.9,g,false));box(0.12,1.8,1.6,m,0,0.9,-3,g);box(3,0.1,1,w,0,0,-3.2,g);
 add(new THREE.BoxGeometry(9,3,9),hitMat,0,0,0,g,false);g.scale.setScalar(1.7);g.visible=false;scene.add(g);pick(g,{kind:'airshow'});return g;}
const SHOW_COL=[0xd63031,0xf5f6fa,0x0984e3],jets=SHOW_COL.map(makeJet);
const puff=canvasTex(64,64,(c,w,h)=>{const g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.5,'rgba(255,255,255,.6)');g.addColorStop(1,'rgba(255,255,255,0)');c.clearRect(0,0,w,h);c.fillStyle=g;c.fillRect(0,0,w,h);});
const SMK=420,smokes=SHOW_COL.map(c=>{const g=new THREE.BufferGeometry(),p=new Float32Array(SMK*3).fill(-100);g.setAttribute('position',new THREE.BufferAttribute(p,3));
 const pts=new THREE.Points(g,new THREE.PointsMaterial({color:c,size:6,map:puff.t,transparent:true,opacity:.75,depthWrite:false}));pts.frustumCulled=false;scene.add(pts);return {g,p,l:new Float32Array(SMK),i:0,acc:0};});
const show={t:-1,count:7};const LOOPC=V(0,125,0);
function showAt(t){if(t<10)return V(-700+70*t,70,0);if(t<17){const a=(t-10)/7*Math.PI*2;return V(55*Math.sin(a),70+55*(1-Math.cos(a)),0);}return V(70*(t-17),70+(t-17)*4,0);}
function startShow(){if(show.t>=0){toast('飛行表演進行中');return;}show.t=0;show.count++;jets.forEach(j=>j.visible=true);stopTour();flyTo(...VIEWS.show,2);toast('✈✈✈ 特技飛行小組進場：編隊筋斗＋彩煙');guideSay('現在進場的是特技飛行小組，紅白藍三架噴射機將以編隊完成一個筋斗。');}

/* --- 操控面板新增 --- */
[{l:'旅館入住',f:checkIn},{l:()=>pc.state==='idle'?'汽車進場':'柵欄作業中…',f:parkCar},{l:()=>tx.state==='wait'?'叫計程車':'計程車載客中…',f:callTaxi},
 {l:()=>ilsOn?'隱藏 ILS 訊號':'顯示 ILS 訊號',f:toggleIls},{l:()=>farmFill?'油庫補油中…':'油庫補油',f:fillFarm},{l:()=>asrOn?'隱藏雷達波束':'顯示雷達波束',f:toggleAsr},
 {l:()=>sw.state==='home'?'跑道清掃':'清掃車執勤中…',f:()=>sweepTo(-180,false)},{l:()=>show.t>=0?'飛行表演中…':'特技飛行表演',f:startShow}]
 .forEach(c=>{CTL.push(c);const b=document.createElement('button');b.className='mini';b.onclick=()=>{c.f();blip(990);syncCtl();};c.b=b;ctlEl.appendChild(b);});
$('#bShow').onclick=()=>{startShow();blip(740);};

function infoFor6(d){const k=d.kind;
 if(k==='hotel')return {title:'福爾摩沙機場旅館',sub:'12 層 · 頂樓旋轉餐廳 · 航廈步行 5 分鐘',rows:()=>[['今日住客',hGuests+' 人'],['入住率',Math.round(hLit.reduce((a,b)=>a+b,0)/((HOF-1)*HOC)*100)+' %'],['旋轉餐廳','每 6 分鐘轉一圈'],['外部電梯',hElev.position.y<2?'1F':Math.round(hElev.position.y/3.4+1)+'F']],acts:[{l:'辦理入住',f:checkIn},{l:'鏡頭靠近',f:()=>flyTo(...VIEWS.hotel)}]};
 if(k==='pgate')return {title:'停車場入口柵欄',sub:'車牌辨識＋自動取票，柵欄自動升降',rows:()=>[['剩餘車位',pc.free+' 格'],['今日進場',pc.count.toLocaleString()+' 輛'],['柵欄',pc.arm>0.5?'升起':'放下'],['費率','每小時 40 元']],acts:[{l:()=>pc.state==='idle'?'汽車進場':'作業中…',f:parkCar}]};
 if(k==='taxi')return {title:'計程車排班站',sub:'入境大廳外 · 依序排班載客',rows:()=>[['排班車輛',taxiQ.length+' 台'],['今日載客',tx.served+' 趟'],['候車旅客',tx.state==='wait'?'1 人':'上車中'],['到市區','約 40 分鐘']],acts:[{l:()=>tx.state==='wait'?'叫計程車':'載客中…',f:callTaxi},{l:'鏡頭靠近',f:()=>flyTo(...VIEWS.taxi)}]};
 if(k==='ils')return {title:'儀器降落系統 ILS',sub:'左右定位台（跑道盡頭天線陣）＋下滑台（跑道旁紅白天線）',quote:'即使能見度只有幾百公尺，飛機也能沿著 ILS 的無線電波束準確對準跑道。示意圖的下滑角已放大，實際約 3 度。',rows:()=>[['定位台頻率','110.30 MHz'],['下滑角','3.0°'],['類別','CAT II'],['FA 288',movS.phase==='最後進場'?'正沿 ILS 進場':movS.phase]],acts:[{l:()=>ilsOn?'隱藏訊號':'顯示訊號',f:toggleIls},{l:'鏡頭前往',f:()=>flyTo(...VIEWS.ils)}]};
 if(k==='fuelfarm')return {title:'航空燃油油庫',sub:'3 座 Jet A-1 油槽，經地下管線供應停機坪',rows:()=>tankLv.map((v,i)=>['油槽 #'+(i+1),Math.round(v*100)+' %（約 '+Math.round(v*1500)+' 萬公升）']).concat([['補油',farmFill?'進行中':'待命']]),acts:[{l:()=>farmFill?'補油中…':'油罐車補油',f:fillFarm},{l:'鏡頭前往',f:()=>flyTo(...VIEWS.south)}]};
 if(k==='asr')return {title:'機場監視雷達 ASR',sub:'一次雷達＋二次雷達，偵測終端空域航機',rows:()=>[['轉速','12 rpm（5 秒一圈）'],['偵測範圍','約 60 海浬'],['追蹤航機','2 架'],['波束顯示',asrOn?'開':'關']],acts:[{l:()=>asrOn?'隱藏波束':'顯示波束',f:toggleAsr}]};
 if(k==='sweeper')return {title:'跑道清掃車',sub:'旋轉刷＋真空吸塵，清除跑道碎石與橡膠屑',rows:()=>[['狀態',{home:'待命',go:'前往跑道',clean:'清掃中',back:'返回車庫'}[sw.state]],['今日出勤',sw.jobs+' 次'],['FOD 移除',drS.found+' 件']],acts:[{l:()=>sw.state==='home'?'出動清掃':'執勤中…',f:()=>sweepTo(-180,false)}]};
 if(k==='airshow')return {title:'特技飛行小組',sub:'三機編隊 · 紅白藍彩煙',rows:()=>[['動作',show.t<0?'待命':show.t<10?'編隊進場':show.t<17?'筋斗':'爬升脫離'],['今年表演',show.count+' 場']],acts:[{l:()=>show.t>=0?'表演中…':'再表演一次',f:startShow}]};
 return null;}

TOUR.splice(TOUR.length-1,0,
 {t:'油庫與監視雷達',v:VIEWS.south,s:'跑道南側是油庫與機場監視雷達。三座油槽儲存航空燃油，經地下管線送到停機坪；雷達每五秒轉一圈，偵測終端空域裡的每一架飛機。',f:()=>{if(!asrOn)toggleAsr();}},
 {t:'儀器降落系統',v:VIEWS.ils,s:'跑道盡頭的天線陣列，是儀器降落系統的左右定位台，搭配跑道旁的下滑台，即使在濃霧中，也能引導飛機對準跑道降落。',f:()=>setIls(true)},
 {t:'機場旅館與停車場',v:VIEWS.hotel,s:'陸側東邊是機場旅館，頂樓有旋轉餐廳。停車場入口的柵欄會辨識車牌自動升起，航廈前的計程車排班站，讓旅客快速轉乘。',f:()=>{if(pc.state==='idle')parkCar();}},
 {t:'特技飛行表演',v:VIEWS.show,s:'抬頭看！特技飛行小組正在進行編隊表演，紅白藍三色彩煙在空中畫出一個大筋斗。',f:()=>{if(show.t<0){show.t=0;show.count++;jets.forEach(j=>j.visible=true);}}});

/* --- 每幀更新 --- */
const _up=V(0,1,0);let acc6=0;
function update6(dt){
 // 旅館
 const lv=night?1.1:0.12;hFront.emissiveIntensity=hSide.emissiveIntensity=lv;rRestM.emissiveIntensity=night?0.6:0;rRest.rotation.y+=dt*(Math.PI*2/360);
 rDoor.rotation.y+=dt*0.8;hElev.position.y=1.6+(0.5-0.5*Math.cos(simT*0.25))*(HOH-3.4);hBeacon.color.setHex((simT%1.6)<0.8?0xff2222:0x330000);
 if(hHiT>0){hHiT-=dt;if(hHiT<=0){hHi=-1;hGlow.redraw();}}
 // 停車場柵欄
 if(pc.state==='idle'){pCar.visible=false;if(started){pc.auto-=dt;if(pc.auto<=0){pc.auto=rnd(18,30);parkCar();}}}
 else if(pc.state==='in'){pc.d+=dt*11;const p=PC1.at(pc.d);pCar.position.set(p.x,0,p.z);pc.hd+=angDiff(pc.hd,p.hd)*Math.min(1,dt*5);if(pc.d>=PC1.tot){pc.state='wait';pc.t=0;}}
 else if(pc.state==='wait'){pc.t+=dt;pTicket.color.setHex((simT%0.3)<0.15?0x33ff66:0x0a3318);if(pc.t>1.2&&pc.t-dt<=1.2)beepS(true);if(pc.t>2.6){pc.state='go';pc.d=0;}}
 else if(pc.state==='go'){pc.d+=dt*7;const p=PC2.at(pc.d);pCar.position.set(p.x,0,p.z);pc.hd+=angDiff(pc.hd,p.hd)*Math.min(1,dt*5);if(pc.d>=PC2.tot){pc.state='idle';pc.count++;pc.free=Math.max(0,pc.free-1);if(Math.random()<.5)pc.free+=Math.floor(rnd(1,3));pSign.redraw();}}
 pCar.rotation.y=pc.hd;{const up=(pc.state==='wait'&&pc.t>1.2)||(pc.state==='go'&&pCar.position.z<95.5);pc.arm+=((up?1:0)-pc.arm)*Math.min(1,dt*3);pArm.rotation.z=-pc.arm*1.4;}
 // 計程車
 if(tx.state==='wait'){if(started){tx.auto-=dt;if(tx.auto<=0){tx.auto=rnd(24,36);callTaxi();}}}
 else if(tx.state==='board'){tx.t+=dt;const k=sm(tx.t/1.6);taxiPax.g.position.set(33+1*k,0,71.8+1.6*k);taxiPax.legL.rotation.x=Math.sin(simT*8)*0.5*(k<1);taxiPax.legR.rotation.x=-taxiPax.legL.rotation.x;
  if(tx.t>1.8){taxiPax.g.visible=false;tx.out=taxiQ.shift();tx.d=0;tx.state='go';tx.t=0;tx.served++;beepS(true);}}
 else if(tx.state==='go'){tx.t+=dt;if(tx.t>3&&!taxiPax.g.visible){taxiPax.g.visible=true;taxiPax.g.position.set(33,0,71.8);taxiPax.name=nextName();taxiPax.legL.rotation.x=taxiPax.legR.rotation.x=0;}
  if(tx.out){tx.d+=dt*Math.min(14,2+tx.t*5);const p=TX_OUT.at(tx.d);tx.out.position.set(p.x,0,p.z);tx.out.rotation.y+=angDiff(tx.out.rotation.y,p.hd)*Math.min(1,dt*4);
   if(tx.d>=TX_OUT.tot){tx.out.position.set(84,0,TAXI_Z);tx.out.rotation.y=Math.PI;taxiQ.push(tx.out);tx.out=null;}}
  if(!tx.out&&tx.t>3)tx.state='wait';}
 taxiQ.forEach((c,i)=>{const tgt=34+i*6,dx=tgt-c.position.x;if(Math.abs(dx)>0.02)c.position.x+=Math.sign(dx)*Math.min(Math.abs(dx),dt*5);});
 // 油庫
 if(farmFill){let done=true;tankLv.forEach((v,i)=>{if(v<0.95){tankLv[i]=Math.min(0.95,v+dt*0.035);done=false;}});flowTex.t.offset.x-=dt*1.5;tankerLight.color.setHex((simT%0.6)<0.3?0xffaa00:0x442200);
  if(done){farmFill=false;tankerLight.color.setHex(0x442200);toast('油庫補油完成，三座油槽均達 95%');}}
 else tankLv.forEach((v,i)=>{tankLv[i]=Math.max(0.12,v-dt*0.0012*(i+1));});
 tankFill.forEach((m,i)=>{const v=tankLv[i];m.scale.y=8.6*v;m.material.color.setHex(v>0.5?0x3ddc84:v>0.25?0xffd24a:0xff6f59);});
 // 雷達
 asrRot.rotation.y+=dt*1.26;asrSweep.rotation.y=asrRot.rotation.y;
 // 清掃車
 if(sw.state==='go'){sw.d+=dt*14;const p=sw.path.at(sw.d);sweeper.position.set(p.x,0,p.z);sw.hd+=angDiff(sw.hd,p.hd)*Math.min(1,dt*3);if(sw.d>=sw.path.tot){sw.state='clean';sw.t=0;}}
 else if(sw.state==='clean'){sw.t+=dt;if(sw.t>4){sw.state='back';sw.jobs++;if(sw.fod){fod.visible=false;drS.fodT=0;toast('✔ 跑道異物已移除，跑道恢復正常');sayV('跑道異物已移除，跑道恢復正常使用。',{gender:'male'});}}}
 else if(sw.state==='back'){sw.d-=dt*14;const p=sw.path.at(sw.d);sweeper.position.set(p.x,0,p.z);const hd=p.hd+Math.PI;sw.hd+=angDiff(sw.hd,hd)*Math.min(1,dt*3);if(sw.d<=0){sw.state='home';sweeper.position.set(222,0,-64);}}
 if(sw.state==='home')sw.hd+=angDiff(sw.hd,Math.PI)*Math.min(1,dt*2);
 sweeper.rotation.y=sw.hd;const working=sw.state!=='home';swBr.forEach((b,i)=>b.rotation.y+=dt*(working?14:0)*(i?1:-1));swBeacon.color.setHex(working&&(simT%0.5)<0.25?0xffaa00:0x442200);
 if(working&&sweeper.position.z<-108){const n=Math.ceil(dt*(sw.state==='clean'?160:60));for(let q=0;q<n;q++){const i=(dsI++)%DSN;sweeper.localToWorld(tmpW.set(3,0.2,rnd(-1.4,1.4)));dsP[i*3]=tmpW.x;dsP[i*3+1]=tmpW.y;dsP[i*3+2]=tmpW.z;dsV[i*3]=rnd(-1.5,1.5);dsV[i*3+1]=rnd(0.5,2);dsV[i*3+2]=rnd(-1.5,1.5);dsL[i]=1.6;}}
 for(let i=0;i<DSN;i++){if(dsL[i]<=0)continue;dsL[i]-=dt;dsP[i*3]+=dsV[i*3]*dt;dsP[i*3+1]+=dsV[i*3+1]*dt;dsP[i*3+2]+=dsV[i*3+2]*dt;if(dsL[i]<=0)dsP[i*3+1]=-100;}dsG.attributes.position.needsUpdate=true;
 // 飛行表演
 if(show.t>=0){show.t+=dt;const t=show.t;
  jets.forEach((j,k)=>{const lag=k===1?0:0.25,oz=(k-1)*10,tt=t-lag;if(tt<0||tt>28){j.visible=false;return;}j.visible=true;
   const p=showAt(tt),q=showAt(tt+0.05);p.z=q.z=-120+oz;j.position.copy(p);
   if(tt>=10&&tt<17)j.up.copy(LOOPC).setZ(p.z).sub(p).normalize();else j.up.copy(_up);j.lookAt(q);
   const s=smokes[k];s.acc+=dt*34;while(s.acc>=1){s.acc--;const i=(s.i++)%SMK;j.localToWorld(tmpW.set(0,0,-4));s.p[i*3]=tmpW.x+rnd(-.4,.4);s.p[i*3+1]=tmpW.y+rnd(-.4,.4);s.p[i*3+2]=tmpW.z+rnd(-.4,.4);s.l[i]=10;}});
  if(t>36){show.t=-1;jets.forEach(j=>j.visible=false);toast('飛行表演結束，謝謝觀賞！');}}
 smokes.forEach(s=>{for(let i=0;i<SMK;i++){if(s.l[i]<=0)continue;s.l[i]-=dt;s.p[i*3+1]+=dt*0.6;if(s.l[i]<=0)s.p[i*3+1]=-100;}s.g.attributes.position.needsUpdate=true;});
 // 噴射機音效
 acc6+=dt;if(acc6>0.15&&audio){acc6=0;try{if(!audio.jetG){const n=new Tone.Noise('pink').start(),f=new Tone.Filter(700,'lowpass'),g=new Tone.Gain(0);n.chain(f,g,audio.master);audio.jetG=g;audio.jetF=f;}
  let lv2=0;if(show.t>=0)jets.forEach(j=>{if(j.visible)lv2=Math.max(lv2,clamp(160/Math.max(camera.position.distanceTo(j.position),1),0,1));});
  audio.jetG.gain.rampTo(!muted?0.35*lv2:0,0.2);audio.jetF.frequency.rampTo(500+1500*lv2,0.2);}catch(e){}}
}

/* ========== v7：駕駛體驗、X 光判讀挑戰、拍照、下雪與濃霧、風力發電機、消防演練場、夜空星月、煙火秀 ========== */
Object.assign(VIEWS,{wind:[[60,46,-238],[168,26,-174]],drill:[[-84,26,-140],[-112,3,-178]],fw:[[10,34,24],[0,112,125]]});
Object.assign(EN,{drivecar:'Follow-me Driving Experience',wind:'Wind Turbine',drill:'Fire Training Ground'});

/* --- 夜空：星星與月亮 --- */
const starG=new THREE.BufferGeometry(),starP=new Float32Array(1600*3);
for(let i=0;i<1600;i++){const u=Math.random()*Math.PI*2,v=Math.acos(rnd(0.05,1)),r=1800;starP.set([r*Math.sin(v)*Math.cos(u),r*Math.cos(v),r*Math.sin(v)*Math.sin(u)],i*3);}
starG.setAttribute('position',new THREE.BufferAttribute(starP,3));
const starM=new THREE.PointsMaterial({color:0xffffff,size:2,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false});
const stars=new THREE.Points(starG,starM);stars.frustumCulled=false;scene.add(stars);
const moonM=new THREE.MeshBasicMaterial({color:0xfff6dc,transparent:true,opacity:0,fog:false});
const moon=new THREE.Mesh(new THREE.SphereGeometry(34,24,16),moonM);moon.position.set(-900,760,1000);scene.add(moon);

/* --- 天氣：下雪、濃霧 --- */
let snowing=false,fogOn=false,snowK=0;const W7c=new THREE.Color(),W7g=new THREE.Color(0x6f9258),W7w=new THREE.Color(0xeef3f6);
ground.material=ground.material.clone();
const SNN=2600,snG=new THREE.BufferGeometry(),snP=new Float32Array(SNN*3);for(let i=0;i<SNN;i++)snP.set([rnd(-160,160),rnd(0,120),rnd(-160,160)],i*3);
snG.setAttribute('position',new THREE.BufferAttribute(snP,3));
const snow=new THREE.Points(snG,new THREE.PointsMaterial({color:0xffffff,size:1.1,map:puff.t,transparent:true,opacity:.9,depthWrite:false}));snow.visible=false;snow.frustumCulled=false;scene.add(snow);
function applyWeather7(){
 if(snowing){scene.background.lerp(W7c.setHex(night?0x2a3442:0xdfe6ec),0.55);scene.fog.color.copy(scene.background);scene.fog.near=Math.min(scene.fog.near,140);scene.fog.far=Math.min(scene.fog.far,1000);sun.intensity*=0.6;}
 if(fogOn){scene.fog.color.lerp(W7c.setHex(night?0x1a222c:0xc9d1d8),0.85);scene.background.copy(scene.fog.color);scene.fog.near=12;scene.fog.far=night?170:240;sun.intensity*=0.45;hemi.intensity*=0.85;}
 const b=$('#bWx');if(b)b.textContent='天氣：'+(fogOn?'濃霧':snowing?'下雪':raining?'下雨':'晴');}
function setWeather(m){snowing=m==='snow';fogOn=m==='fog';if(m!=='clear'&&raining)toggleRain();snow.visible=snowing;applySky();
 if(m==='snow'){toast('開始下雪：機翼結冰加快，記得除冰！');guideSay('開始下雪了，飛機起飛前要先除冰。');}
 else if(m==='fog'){setIls(true);toast('濃霧：能見度低於 300 公尺，啟用低能見度程序與 ILS');guideSay('濃霧來了，能見度很低，機場啟用低能見度程序，飛機改用儀器降落系統進場。');}
 else toast('天氣轉晴');}
function cycleWeather(){setWeather(fogOn?'clear':snowing?'fog':'snow');}

/* --- 風力發電機 --- */
const turbines=[];
[[130,-176],[168,-170],[206,-177]].forEach(([x,z],i)=>{const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);const wm=M(0xf2f4f6,{roughness:.45});
 box(4,0.6,4,concrete,0,0.3,0,g);cyl(0.9,1.6,36,wm,0,18,0,g,14);
 const yaw=new THREE.Group();yaw.position.y=36.6;g.add(yaw);box(5,2.2,2.2,wm,-0.8,0,0,yaw);const hub=new THREE.Group();hub.position.x=1.9;yaw.add(hub);
 add(new THREE.SphereGeometry(0.95,14,10),wm,0.3,0,0,hub).scale.set(1.4,1,1);
 for(let k=0;k<3;k++){const bg=new THREE.BoxGeometry(0.25,14,1.1);bg.translate(0,7.6,0);const b=new THREE.Mesh(bg,wm);b.rotation.x=k*Math.PI*2/3;b.castShadow=true;hub.add(b);}
 const lm=new THREE.MeshBasicMaterial({color:0x330000});add(new THREE.SphereGeometry(0.3,8,6),lm,-2.8,1.3,0,yaw,false);
 add(new THREE.BoxGeometry(5,40,5),hitMat,0,20,0,g,false);add(new THREE.SphereGeometry(15,10,8),hitMat,0,36,0,g,false);
 const t={g,yaw,hub,lm,spin:0,brake:false,kwh:Math.round(rnd(9000,13000)),id:i+1};turbines.push(t);pick(g,{kind:'wind',t});});
function turbineKW(t){return t.brake?0:Math.round(2500*Math.pow(clamp((wind.kt-4)/12,0,1),2)*(snowing?0.85:1));}
function toggleBrake(t){const list=t?[t]:turbines,on=!list[0].brake;list.forEach(x=>x.brake=on);toast(on?'風機煞車：葉片停止運轉':'風機恢復運轉');}

/* --- 消防演練場 --- */
FP.push([-108,-150]);{const a=FP[FP.length-2],b=FP[FP.length-1],l=Math.hypot(b[0]-a[0],b[1]-a[1]);fSeg.push(l);fTot+=l;}
const drill=new THREE.Group();drill.position.set(-112,0,-178);scene.add(drill);
{const p=add(new THREE.CircleGeometry(16,32),M(0x55585c,{roughness:1}),0,0.05,0,drill,false);p.rotation.x=-Math.PI/2;
 const burnt=M(0x3d3f42,{roughness:.9});const f=cyl(2.1,2.1,18,burnt,0,2.6,0,drill,18);f.rotation.z=Math.PI/2;const n=add(new THREE.SphereGeometry(2.1,16,10),burnt,9,2.6,0,drill);n.scale.set(1.5,1,1);
 box(5,0.4,17,burnt,0,1.8,0,drill);const fin=box(4,4.5,0.35,burnt,-8,5.2,0,drill);fin.rotation.z=0.45;
 [[-4,-2.4],[4,-2.4],[-4,2.4],[4,2.4]].forEach(([x,z])=>box(0.4,1.2,0.4,steel,x,0.6,z,drill,false));
 const sg=canvasTex(512,128,(c,w,h)=>{c.fillStyle='#c0392b';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 50px '+FONT;c.textBaseline='middle';c.fillText('消防演練場 FIRE TRAINING',18,h/2+3);});
 cyl(0.12,0.12,3.4,steel,13,1.7,-8,drill,6);screen(sg,4,1,13,3.6,-8.06,Math.PI,drill);
 add(new THREE.BoxGeometry(26,10,20),hitMat,0,4,0,drill,false);}
pick(drill,{kind:'drill'});
const FLN=700,flG=new THREE.BufferGeometry(),flP=new Float32Array(FLN*3).fill(-100),flV=new Float32Array(FLN*3),flL=new Float32Array(FLN);flG.setAttribute('position',new THREE.BufferAttribute(flP,3));
const flames=new THREE.Points(flG,new THREE.PointsMaterial({color:0xff8a1f,size:2.4,map:puff.t,transparent:true,opacity:.9,depthWrite:false,blending:THREE.AdditiveBlending}));flames.frustumCulled=false;scene.add(flames);
const SKN=300,skG=new THREE.BufferGeometry(),skP=new Float32Array(SKN*3).fill(-100),skV=new Float32Array(SKN*3),skL=new Float32Array(SKN);skG.setAttribute('position',new THREE.BufferAttribute(skP,3));
const fsmoke=new THREE.Points(skG,new THREE.PointsMaterial({color:0x2d2d2d,size:5,map:puff.t,transparent:true,opacity:.55,depthWrite:false}));fsmoke.frustumCulled=false;scene.add(fsmoke);
const fireLight=new THREE.PointLight(0xff7a1a,0,70,2);fireLight.position.set(-112,7,-178);scene.add(fireLight);
let fireLv=0,flI=0,skI=0,drills=12;
function ignite(){if(fireLv>0){toast('演練火勢燃燒中，消防車正在處理');return;}fireLv=1;toast('🔥 消防演練開始：模擬航機起火，ARFF 消防車出動！');guideSay('消防演練開始，模擬航機起火，機場消防車三分鐘內就要抵達。');if(fire.state==='home')startFire();}

/* --- 駕駛體驗 --- */
const dcar=makeCar(0xf1c40f,4.2,1.5,1.9);
{const st=canvasTex(256,64,(c,w,h)=>{for(let i=0;i<16;i++){c.fillStyle=i%2?'#111':'#f1c40f';c.fillRect(i*16,0,16,h);}c.fillStyle='#111';c.fillRect(40,8,176,48);c.fillStyle='#f1c40f';c.font='900 30px '+FONT;c.textAlign='center';c.textBaseline='middle';c.fillText('FOLLOW ME',128,33);});
 const s=new THREE.Mesh(new THREE.BoxGeometry(2,0.6,0.12),new THREE.MeshBasicMaterial({map:st.t}));s.position.set(-0.4,2.2,0);s.rotation.y=Math.PI/2;dcar.add(s);}
const dvBeacon=new THREE.MeshBasicMaterial({color:0x442200});add(new THREE.SphereGeometry(0.25,8,6),dvBeacon,0.4,2.15,0,dcar,false);
add(new THREE.BoxGeometry(5,3,3),hitMat,0,1.4,0,dcar,false);pick(dcar,{kind:'drivecar'});
const DV0={x:-110,z:-62,hd:0};dcar.position.set(DV0.x,0,DV0.z);
const CPS=[[-60,-63],[0,-58],[60,-62],[118,-62],[122,-85],[40,-85],[-40,-85]];
const cpRings=CPS.map((p,i)=>{const m=new THREE.MeshBasicMaterial({color:0x5fd3ff,transparent:true,opacity:.8});const r=new THREE.Mesh(new THREE.TorusGeometry(3.6,0.35,8,32),m);
 const prev=i?CPS[i-1]:[DV0.x,DV0.z];r.position.set(p[0],3.8,p[1]);r.rotation.y=Math.atan2(p[0]-prev[0],p[1]-prev[1]);r.visible=false;scene.add(r);return {r,m};});
const dv={on:false,v:0,hd:0,cp:0,t:0,run:false,best:0,done:0};try{dv.best=+localStorage.getItem('airport3d.driveBest')||0;}catch(e){}
const keys={};
addEventListener('keydown',e=>{if(!(dv.on||bump.on||flt.on)||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;keys[e.code]=true;if(/Arrow|Space/.test(e.code))e.preventDefault();});
addEventListener('keyup',e=>{keys[e.code]=false;});
const joy={x:0,y:0,id:null};
{const J=$('#joy'),K=$('#joyK');const mv=e=>{const r=J.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,R=r.width/2-14;let dx=e.clientX-cx,dy=e.clientY-cy;const d=Math.hypot(dx,dy);if(d>R){dx*=R/d;dy*=R/d;}joy.x=dx/R;joy.y=dy/R;K.style.transform='translate('+dx+'px,'+dy+'px)';};
 J.addEventListener('pointerdown',e=>{joy.id=e.pointerId;J.setPointerCapture(e.pointerId);mv(e);});J.addEventListener('pointermove',e=>{if(joy.id===e.pointerId)mv(e);});
 const up=()=>{joy.id=null;joy.x=joy.y=0;K.style.transform='';};J.addEventListener('pointerup',up);J.addEventListener('pointercancel',up);}
function dvReset(){dv.v=0;dv.hd=DV0.hd;dv.cp=0;dv.t=0;dv.run=true;dcar.position.set(DV0.x,0,DV0.z);cpRings.forEach(c=>{c.r.visible=true;c.m.color.setHex(0x5fd3ff);c.m.opacity=.5;});syncCp();}
function syncCp(){cpRings.forEach((c,i)=>{if(i<dv.cp){c.m.color.setHex(0x3ddc84);c.m.opacity=.35;}else if(i===dv.cp){c.m.color.setHex(0xffd24a);c.m.opacity=1;}else{c.m.color.setHex(0x5fd3ff);c.m.opacity=.5;}});$('#dvCp').textContent=dv.cp+'/'+CPS.length;}
function startDrive(){stopTour();exitScope();povAgent=null;riding=null;followOn=false;tween=null;controls.enabled=false;setRoof(true);$('#card').hidden=true;cardLive=null;
 if(misOn){misOn=false;renderMis();}dv.on=true;$('#dash').style.visibility='hidden';$('#driveHud').hidden=false;$('#joy').hidden=false;$('#bDrive').classList.add('on');$('#bDrive').textContent='結束駕駛';
 $('#dvBest').textContent=dv.best?dv.best.toFixed(1):'--';dvReset();toast('駕駛體驗：依序穿過黃色圓環，越快越好！');guideSay('駕駛體驗開始，請依序穿過黃色圓環。');}
function stopDrive(){if(!dv.on)return;dv.on=false;dv.run=false;dv.v=0;controls.enabled=true;$('#dash').style.visibility='';$('#driveHud').hidden=true;$('#joy').hidden=true;$('#bDrive').classList.remove('on');$('#bDrive').textContent='駕駛體驗';
 cpRings.forEach(c=>c.r.visible=false);Object.keys(keys).forEach(k=>keys[k]=false);controls.target.copy(dcar.position);}
$('#bDrive').onclick=()=>{dv.on?stopDrive():startDrive();blip(740);};$('#dvExit').onclick=stopDrive;$('#dvReset').onclick=()=>{dvReset();blip(600);};

/* --- 安檢 X 光判讀挑戰 --- */
const XRI=[
 {n:'筆記型電腦',bad:0,w:150,h:96,why:'筆電可以隨身帶，安檢時要取出來放籃子。',d:(c,w,h)=>{c.fillStyle='rgba(60,140,255,.75)';c.fillRect(0,0,w,h);c.fillStyle='rgba(20,60,150,.85)';for(let i=0;i<5;i++)c.fillRect(10,12+i*16,w-20,6);}},
 {n:'行動電源',bad:0,w:76,h:42,why:'行動電源只能隨身攜帶，不能託運。',d:(c,w,h)=>{c.fillStyle='rgba(60,140,255,.8)';c.fillRect(0,0,w,h);c.fillStyle='rgba(60,200,120,.9)';for(let i=0;i<3;i++)c.fillRect(8+i*22,8,16,h-16);}},
 {n:'衣物',bad:0,w:130,h:84,why:'一般衣物，可以攜帶。',d:(c,w,h)=>{c.fillStyle='rgba(240,150,60,.45)';for(let i=0;i<5;i++){c.beginPath();c.ellipse(20+i*22,h/2+Math.sin(i)*12,24,30,0,0,7);c.fill();}}},
 {n:'小瓶乳液 50ml',bad:0,w:30,h:62,why:'100 毫升以下的液體可以帶，要放進透明夾鏈袋。',d:(c,w,h)=>{c.fillStyle='rgba(240,140,40,.85)';c.fillRect(4,14,w-8,h-14);c.fillStyle='rgba(60,140,255,.8)';c.fillRect(9,0,w-18,14);}},
 {n:'大瓶飲料 600ml',bad:1,w:42,h:124,why:'超過 100 毫升的液體不能帶上飛機。',d:(c,w,h)=>{c.fillStyle='rgba(240,140,40,.85)';c.fillRect(2,26,w-4,h-26);c.beginPath();c.moveTo(2,28);c.lineTo(14,8);c.lineTo(w-14,8);c.lineTo(w-2,28);c.fill();c.fillStyle='rgba(60,140,255,.8)';c.fillRect(13,0,w-26,9);}},
 {n:'水果刀',bad:1,w:132,h:26,why:'刀具不能隨身攜帶，必須託運。',d:(c,w,h)=>{c.fillStyle='rgba(30,90,220,.95)';c.beginPath();c.moveTo(48,4);c.lineTo(w,h/2);c.lineTo(48,h-4);c.fill();c.fillStyle='rgba(240,140,40,.85)';c.fillRect(0,3,50,h-6);}},
 {n:'長刃剪刀',bad:1,w:104,h:54,why:'刀刃超過 6 公分的剪刀不能隨身攜帶。',d:(c,w,h)=>{c.strokeStyle='rgba(30,90,220,.95)';c.lineWidth=7;c.beginPath();c.moveTo(30,14);c.lineTo(w,h/2-4);c.moveTo(30,h-14);c.lineTo(w,h/2+4);c.stroke();c.lineWidth=5;c.beginPath();c.arc(16,14,11,0,7);c.stroke();c.beginPath();c.arc(16,h-14,11,0,7);c.stroke();}},
 {n:'鞭炮煙火',bad:1,w:92,h:52,why:'爆竹煙火是危險物品，隨身和託運都禁止。',d:(c,w,h)=>{c.fillStyle='rgba(70,190,110,.85)';for(let i=0;i<6;i++)c.fillRect(4+i*15,6,11,h-12);c.strokeStyle='rgba(30,90,220,.9)';c.lineWidth=2;c.beginPath();c.moveTo(0,h/2);c.lineTo(w,h/2);c.stroke();}},
 {n:'摺疊傘',bad:0,w:146,h:24,why:'雨傘可以攜帶。',d:(c,w,h)=>{c.fillStyle='rgba(240,150,60,.55)';c.fillRect(20,2,w-40,h-4);c.fillStyle='rgba(30,90,220,.9)';c.fillRect(0,h/2-3,w,6);}},
 {n:'噴霧殺蟲劑',bad:1,w:38,h:104,why:'易燃噴霧罐禁止帶上飛機。',d:(c,w,h)=>{c.fillStyle='rgba(30,90,220,.85)';c.fillRect(2,16,w-4,h-16);c.fillRect(12,0,w-24,16);c.fillStyle='rgba(240,140,40,.7)';c.fillRect(6,40,w-12,40);}},
 {n:'書本',bad:0,w:82,h:100,why:'書本可以攜帶。',d:(c,w,h)=>{c.fillStyle='rgba(240,150,60,.65)';c.fillRect(0,0,w,h);c.strokeStyle='rgba(160,80,20,.6)';for(let i=1;i<6;i++){c.beginPath();c.moveTo(6,i*16);c.lineTo(w-6,i*16);c.stroke();}}},
 {n:'耳機',bad:0,w:64,h:54,why:'電子產品可以攜帶。',d:(c,w,h)=>{c.strokeStyle='rgba(30,90,220,.9)';c.lineWidth=6;c.beginPath();c.arc(w/2,h-6,w/2-8,Math.PI,0);c.stroke();c.fillStyle='rgba(60,200,120,.9)';c.fillRect(2,h-22,14,20);c.fillRect(w-16,h-22,14,20);}}];
const XR={bag:0,score:0,items:[],revealed:false,best:null};
const xrC=$('#xrC'),xrX=xrC.getContext('2d'),xrD=$('#xrayDlg');
function xrNewBag(){const bad=XRI.filter(i=>i.bad),good=XRI.filter(i=>!i.bad);const nb=1+Math.floor(Math.random()*3);
 const pick=[...bad.sort(()=>Math.random()-.5).slice(0,nb),...good.sort(()=>Math.random()-.5).slice(0,6-nb)].sort(()=>Math.random()-.5);
 const cells=[];for(let r=0;r<2;r++)for(let c=0;c<4;c++)cells.push([60+c*135,92+r*135]);cells.sort(()=>Math.random()-.5);
 XR.items=pick.map((it,i)=>{const [cx,cy]=cells[i];return {it,x:cx+rnd(0,Math.max(0,125-it.w)),y:cy+rnd(0,Math.max(0,120-it.h)),hit:false,miss:false};});XR.revealed=false;xrDraw();}
function xrDraw(){const c=xrX,W=640,H=380;c.fillStyle='#f4f1ea';c.fillRect(0,0,W,H);c.strokeStyle='rgba(60,140,255,.6)';c.lineWidth=8;c.beginPath();c.roundRect?c.roundRect(40,70,560,290,26):c.rect(40,70,560,290);c.stroke();
 c.fillStyle='rgba(60,140,255,.5)';c.fillRect(270,40,100,34);c.fillStyle='#f4f1ea';c.fillRect(290,50,60,24);
 XR.items.forEach(o=>{c.save();c.translate(o.x,o.y);o.it.d(c,o.it.w,o.it.h);c.restore();
  if(o.hit||o.miss){c.strokeStyle=o.it.bad?(o.hit?'#e74c3c':'#ff9f1a'):'#7f8c8d';c.lineWidth=4;c.beginPath();c.ellipse(o.x+o.it.w/2,o.y+o.it.h/2,o.it.w/2+10,o.it.h/2+10,0,0,7);c.stroke();
   c.fillStyle='#14110a';c.font='700 15px '+FONT;c.fillText((o.it.bad?(o.hit?'✔ ':'漏掉 '):'✖ ')+o.it.n,o.x,o.y-8);}});
 c.fillStyle='#2d3436';c.font='700 16px '+FONT;c.fillText('X-RAY  第 '+(XR.bag+1)+' / 3 件',14,26);c.textAlign='right';c.fillText('得分 '+XR.score,W-14,26);c.textAlign='left';}
function xrMsg(h){$('#xrMsg').innerHTML=h;}
xrC.addEventListener('click',e=>{if(XR.revealed)return;const r=xrC.getBoundingClientRect(),x=(e.clientX-r.left)*640/r.width,y=(e.clientY-r.top)*380/r.height;
 const o=XR.items.slice().reverse().find(o=>x>=o.x-6&&x<=o.x+o.it.w+6&&y>=o.y-6&&y<=o.y+o.it.h+6);if(!o||o.hit)return;o.hit=true;
 if(o.it.bad){XR.score+=10;beepS(false);xrMsg('<span class="bad">找到違禁品：'+esc(o.it.n)+'</span>　'+esc(o.it.why));sayV('找到違禁品，'+o.it.n+'。',{interrupt:true,gender:'male'});}
 else{XR.score-=5;beepS(true);xrMsg('<span class="ok">這個可以帶：'+esc(o.it.n)+'</span>　'+esc(o.it.why)+'（−5 分）');}xrDraw();});
$('#xrNext').onclick=()=>{if(!XR.revealed){let miss=0;XR.items.forEach(o=>{if(o.it.bad&&!o.hit){o.miss=true;miss++;}});XR.score-=miss*10;XR.revealed=true;xrDraw();
  xrMsg(miss?'<span class="bad">漏掉 '+miss+' 件違禁品（−'+miss*10+' 分）</span>　'+XR.items.filter(o=>o.miss).map(o=>esc(o.it.n+'：'+o.it.why)).join(' '):'<span class="ok">這件行李全部判讀正確！</span>');
  $('#xrNext').textContent=XR.bag<2?'下一件行李':'看成績';return;}
 if(XR.bag<2){XR.bag++;$('#xrNext').textContent='放行下一件';xrNewBag();xrMsg('第 '+(XR.bag+1)+' / 3 件行李　得分 '+XR.score);return;}
 const s=XR.score;XR.best=XR.best==null?s:Math.max(XR.best,s);bagsDone+=3;xrMsg('挑戰結束！總分 <b>'+s+'</b>（最高 '+XR.best+'）。'+(s>=50?'你是優秀的安檢員 👮':'再試一次會更好！'));
 sayV('挑戰結束，你的總分是 '+s+' 分。'+(s>=50?'你是優秀的安檢員！':'再試一次會更好喔！'),{interrupt:true});if(s>=50)confetti();$('#xrNext').textContent='再玩一次';XR.bag=3;};
function openXray(){XR.bag=0;XR.score=0;$('#xrNext').textContent='放行下一件';xrNewBag();xrMsg('第 1 / 3 件行李　得分 0　—　點出不能帶上飛機的物品');if(xrD.showModal)xrD.showModal();else xrD.setAttribute('open','');}
const _xrNext=$('#xrNext').onclick;$('#xrNext').onclick=()=>{if(XR.bag>=3){openXray();return;}_xrNext();};
$('#xrClose').onclick=()=>{if(xrD.close)xrD.close();else xrD.removeAttribute('open');};$('#bXray').onclick=()=>{openXray();blip(740);};

/* --- 拍照 --- */
let snapReq=false;
function doSnap(){canvas.toBlob(b=>{if(!b){toast('此瀏覽器無法拍照');return;}const a=document.createElement('a'),d=new Date(),p=n=>String(n).padStart(2,'0');
 a.href=URL.createObjectURL(b);a.download='airport3d-'+d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes())+p(d.getSeconds())+'.png';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);},'image/png');
 const f=$('#flash');f.style.transition='none';f.style.opacity='.7';void f.offsetWidth;f.style.transition='opacity .45s';f.style.opacity='0';if(audio&&!muted){try{audio.beep.triggerAttackRelease(2400,'64n');}catch(e){}}toast('📷 已儲存截圖 PNG');}
$('#bPhoto').onclick=()=>{snapReq=true;};$('#bWx').onclick=()=>{cycleWeather();blip(600);};

/* --- 煙火秀 --- */
const FWN=3200,fwG=new THREE.BufferGeometry(),fwP=new Float32Array(FWN*3).fill(-100),fwC=new Float32Array(FWN*3),fwB=new Float32Array(FWN*3),fwV=new Float32Array(FWN*3),fwL=new Float32Array(FWN),fwM=new Float32Array(FWN);
fwG.setAttribute('position',new THREE.BufferAttribute(fwP,3));fwG.setAttribute('color',new THREE.BufferAttribute(fwC,3));
const fwPts=new THREE.Points(fwG,new THREE.PointsMaterial({size:4.6,map:puff.t,vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));fwPts.frustumCulled=false;scene.add(fwPts);
let fwI=0;const shells=[],fwShow={t:-1,next:0,n:0};const FWCOL=[0xff5e57,0xffd24a,0x3ddc84,0x5fd3ff,0xc56cf0,0xffffff,0xff9f43];
function fwEmit(x,y,z,vx,vy,vz,col,life){const i=(fwI++)%FWN;fwP[i*3]=x;fwP[i*3+1]=y;fwP[i*3+2]=z;fwV[i*3]=vx;fwV[i*3+1]=vy;fwV[i*3+2]=vz;W7c.setHex(col);fwB[i*3]=W7c.r;fwB[i*3+1]=W7c.g;fwB[i*3+2]=W7c.b;fwL[i]=fwM[i]=life;}
function fwBoom(){if(!audio||muted)return;try{if(!audio.fwS){audio.fwS=new Tone.NoiseSynth({noise:{type:'brown'},envelope:{attack:0.001,decay:0.9,sustain:0}});audio.fwS.chain(new Tone.Filter(600,'lowpass'),new Tone.Gain(0.8),audio.master);}audio.fwS.triggerAttackRelease('4n');}catch(e){}}
function launchShell(){shells.push({x:rnd(-110,110),y:0,z:rnd(118,132),vy:rnd(46,58),col:pickR(FWCOL),col2:pickR(FWCOL),t:0});}
function startFireworks(){if(fwShow.t>=0){toast('煙火秀進行中');return;}stopTour();if(!night)setNight(true);fwShow.t=0;fwShow.next=0;fwShow.n=0;flyTo(...VIEWS.fw,2);toast('🎆 機場煙火秀開始！');guideSay('機場煙火秀開始，請欣賞。');}
$('#bFw').onclick=()=>{startFireworks();blip(740);};

/* --- 操控面板與資訊卡 --- */
[{l:()=>dv.on?'結束駕駛':'駕駛體驗',f:()=>dv.on?stopDrive():startDrive()},{l:'安檢 X 光挑戰',f:openXray},{l:'📷 拍照截圖',f:()=>{snapReq=true;}},
 {l:()=>snowing?'停止下雪':'下雪',f:()=>setWeather(snowing?'clear':'snow')},{l:()=>fogOn?'濃霧散去':'濃霧',f:()=>setWeather(fogOn?'clear':'fog')},
 {l:()=>fireLv>0?'演練火勢燃燒中…':'消防演練點火',f:ignite},{l:()=>turbines[0].brake?'風機恢復運轉':'風機煞車',f:()=>toggleBrake()},{l:()=>fwShow.t>=0?'煙火秀進行中…':'煙火秀',f:startFireworks}]
 .forEach(c=>{CTL.push(c);const b=document.createElement('button');b.className='mini';b.onclick=()=>{c.f();blip(990);syncCtl();};c.b=b;ctlEl.appendChild(b);});
function infoFor7(d){const k=d.kind;
 if(k==='drivecar')return {title:'駕駛體驗車 FOLLOW ME',sub:'開著引導車穿過停機坪上的 7 個圓環',rows:()=>[['最佳成績',dv.best?dv.best.toFixed(1)+' 秒':'尚無紀錄'],['完成次數',dv.done+' 次'],['操作','WASD／方向鍵／搖桿']],acts:[{l:()=>dv.on?'結束駕駛':'開始駕駛',f:()=>dv.on?stopDrive():startDrive()}]};
 if(k==='wind'){const t=d.t;return {title:'風力發電機 '+t.id+' 號',sub:'機艙會自動轉向迎風，風越大轉越快',rows:()=>[['目前發電',turbineKW(t).toLocaleString()+' kW'],['風速',Math.round(wind.kt)+' kt'],['葉片轉速',Math.round(t.spin*60/(Math.PI*2))+' rpm'],['今日累計',Math.round(t.kwh).toLocaleString()+' kWh'],['狀態',t.brake?'煞車停機':'運轉中']],acts:[{l:()=>t.brake?'恢復運轉':'煞車停機',f:()=>toggleBrake(t)},{l:'鏡頭前往',f:()=>flyTo(...VIEWS.wind)}]};}
 if(k==='drill')return {title:'消防演練場',sub:'用模擬機身練習撲滅航機火災',quote:'國際規定：機場消防車必須在 3 分鐘內抵達跑道任何位置。',rows:()=>[['火勢',fireLv>0?Math.round(fireLv*100)+' %':'無'],['消防車',{home:'待命',out:'出動中',spray:'噴水滅火',back:'返隊中'}[fire.state]],['今年演練',drills+' 次']],acts:[{l:()=>fireLv>0?'燃燒中…':'點火開始演練',f:ignite},{l:'鏡頭前往',f:()=>flyTo(...VIEWS.drill)}]};
 return null;}
function extraActs7(d,r){if(d.kind==='security')r.acts=(r.acts||[]).concat([{l:'X 光判讀挑戰',f:openXray}]);if(d.kind==='firetruck'||d.kind==='firestation')r.acts=(r.acts||[]).concat([{l:'消防演練點火',f:ignite}]);}
TOUR.splice(TOUR.length-1,0,{t:'風力發電與消防演練',v:VIEWS.wind,s:'跑道南側的三座風力發電機會自動轉向迎風，風越大轉得越快。旁邊的消防演練場，用模擬機身練習撲滅航機火災。',f:()=>{if(fireLv<=0){fireLv=1;if(fire.state==='home')startFire();}}});

/* --- 每幀更新 --- */
let acc7=0;
function update7(dt){
 // 夜空
 {const d=clamp(Math.sin((hour-6)/12*Math.PI),0,1),k=fogOn?0:clamp(1-d*5,0,1)*(raining||snowing?0.25:1);starM.opacity=k;moonM.opacity=k;stars.visible=moon.visible=k>0.02;}
 // 雪
 snowK=clamp(snowK+(snowing?dt*0.03:-dt*0.02),0,1);ground.material.color.copy(W7g).lerp(W7w,snowK*0.85);
 if(snowing){ice=Math.min(0.9,ice+dt*0.02);snow.position.set(controls.target.x,0,controls.target.z);for(let i=0;i<SNN;i++){let y=snP[i*3+1]-dt*rnd(3,5);if(y<0)y+=120;snP[i*3+1]=y;snP[i*3]+=Math.sin(simT+i)*dt*0.6;}snG.attributes.position.needsUpdate=true;}
 // 風機
 {const to=(wind.dir+180)*Math.PI/180,vx=Math.sin(to),vz=-Math.cos(to),yaw=Math.atan2(vz,-vx);
  turbines.forEach((t,i)=>{t.yaw.rotation.y+=angDiff(t.yaw.rotation.y,yaw+Math.sin(simT*0.1+i)*0.05)*Math.min(1,dt*0.5);const target=t.brake?0:0.35+wind.kt*0.055;t.spin+=(target-t.spin)*Math.min(1,dt*0.4);t.hub.rotation.x+=t.spin*dt;
   t.kwh+=turbineKW(t)*dt/3600*30;t.lm.color.setHex((simT%2)<0.25?0xff2222:0x330000);});}
 // 消防演練
 if(fireLv>0){const n=Math.ceil(dt*260*fireLv);for(let q=0;q<n;q++){const i=(flI++)%FLN;flP[i*3]=-112+rnd(-8,9);flP[i*3+1]=rnd(2,4.5);flP[i*3+2]=-178+rnd(-2.5,2.5);flV[i*3]=rnd(-0.6,0.6);flV[i*3+1]=rnd(3,7)*(0.5+fireLv*0.5);flV[i*3+2]=rnd(-0.6,0.6);flL[i]=rnd(0.5,1.1);}
  const m=Math.ceil(dt*40*fireLv);for(let q=0;q<m;q++){const i=(skI++)%SKN;skP[i*3]=-112+rnd(-6,6);skP[i*3+1]=rnd(6,9);skP[i*3+2]=-178+rnd(-2,2);skV[i*3]=rnd(0.5,2);skV[i*3+1]=rnd(3,6);skV[i*3+2]=rnd(-0.8,0.8);skL[i]=rnd(3,5);}
  fireLight.intensity=(2.2+Math.sin(simT*23)*0.6+Math.sin(simT*7)*0.4)*fireLv;
  if(fire.state==='spray'){fireLv=Math.max(0,fireLv-dt*0.11);if(fireLv<=0){fireLight.intensity=0;drills++;toast('✔ 火勢已撲滅，消防演練完成！');sayV('火勢已撲滅，消防演練完成，大家辛苦了！',{gender:'male'});}}}
 for(let i=0;i<FLN;i++){if(flL[i]<=0)continue;flL[i]-=dt;flP[i*3]+=flV[i*3]*dt;flP[i*3+1]+=flV[i*3+1]*dt;flP[i*3+2]+=flV[i*3+2]*dt;if(flL[i]<=0)flP[i*3+1]=-100;}flG.attributes.position.needsUpdate=true;
 for(let i=0;i<SKN;i++){if(skL[i]<=0)continue;skL[i]-=dt;skP[i*3]+=skV[i*3]*dt;skP[i*3+1]+=skV[i*3+1]*dt;skP[i*3+2]+=skV[i*3+2]*dt;if(skL[i]<=0)skP[i*3+1]=-100;}skG.attributes.position.needsUpdate=true;
 // 駕駛
 if(dv.on){const up=keys.KeyW||keys.ArrowUp,dn=keys.KeyS||keys.ArrowDown,lf=keys.KeyA||keys.ArrowLeft,rt=keys.KeyD||keys.ArrowRight,br=keys.Space;
  const thr=clamp((up?1:0)-(dn?1:0)-joy.y,-1,1),steer=clamp((lf?1:0)-(rt?1:0)-joy.x,-1,1);
  dv.v+=thr*(thr*dv.v<0?26:11)*dt;dv.v*=1-dt*(br?3:0.35);dv.v=clamp(dv.v,-7,24);if(Math.abs(dv.v)<0.05&&!thr)dv.v=0;
  dv.hd+=steer*clamp(dv.v/9,-1,1)*1.5*dt;const p=dcar.position;p.x=clamp(p.x+Math.cos(dv.hd)*dv.v*dt,-240,240);p.z=clamp(p.z-Math.sin(dv.hd)*dv.v*dt,-150,Math.abs(p.x)<92?14:60);dcar.rotation.y=dv.hd;
  dcar.children.forEach(ch=>{if(ch.geometry&&ch.geometry.type==='CylinderGeometry')ch.rotation.y+=dv.v*dt*2.6;});
  const fx=Math.cos(dv.hd),fz=-Math.sin(dv.hd);camera.position.lerp(tmpW.set(p.x-fx*13,p.y+6.5,p.z-fz*13),Math.min(1,dt*4));controls.target.lerp(V(p.x+fx*10,p.y+1.5,p.z+fz*10),Math.min(1,dt*5));
  if(dv.run){dv.t+=dt;const c=CPS[dv.cp];if(Math.hypot(p.x-c[0],p.z-c[1])<5){dv.cp++;blip(1175);syncCp();
   if(dv.cp>=CPS.length){dv.run=false;dv.done++;const t=dv.t,nb=!dv.best||t<dv.best;if(nb){dv.best=t;try{localStorage.setItem('airport3d.driveBest',String(t));}catch(e){}$('#dvBest').textContent=t.toFixed(1);}
    toast('🏁 完成！成績 '+t.toFixed(1)+' 秒'+(nb?'（新紀錄！）':''));sayV('完成駕駛挑戰，成績 '+t.toFixed(1)+' 秒。'+(nb?'刷新最佳紀錄！':''),{interrupt:true});if(nb)confetti();}}}
  $('#dvTime').textContent=dv.t.toFixed(1);$('#dvSpd').textContent=Math.round(Math.abs(dv.v)*3.6);cpRings.forEach((c,i)=>{if(i===dv.cp)c.r.rotation.z+=dt*1.5;});}
 dvBeacon.color.setHex(dv.on&&(simT%0.5)<0.25?0xffaa00:0x442200);
 // 煙火
 if(fwShow.t>=0){fwShow.t+=dt;if(fwShow.t>=fwShow.next&&fwShow.n<16){launchShell();if(fwShow.n%5===4){launchShell();launchShell();}fwShow.n++;fwShow.next=fwShow.t+rnd(0.6,1.4);}
  if(fwShow.n>=16&&!shells.length&&fwShow.t>fwShow.next+3){fwShow.t=-1;toast('煙火秀結束，謝謝觀賞！');}}
 for(let s=shells.length-1;s>=0;s--){const o=shells[s];o.t+=dt;o.vy-=9*dt;o.y+=o.vy*dt;fwEmit(o.x+rnd(-.2,.2),o.y,o.z,rnd(-.5,.5),-2,rnd(-.5,.5),0xffc46b,0.5);
  if(o.vy<8){shells.splice(s,1);const n=170,sp=rnd(24,34);for(let k=0;k<n;k++){const u=Math.random()*2-1,a=Math.random()*Math.PI*2,r=Math.sqrt(1-u*u);fwEmit(o.x,o.y,o.z,r*Math.cos(a)*sp,u*sp,r*Math.sin(a)*sp,k%3?o.col:o.col2,rnd(1.6,2.4));}setTimeout(fwBoom,Math.min(1500,camera.position.distanceTo(V(o.x,o.y,o.z))*2.9));}}
 for(let i=0;i<FWN;i++){if(fwL[i]<=0)continue;fwL[i]-=dt;const v=1-dt*1.1;fwV[i*3]*=v;fwV[i*3+1]=fwV[i*3+1]*v-6*dt;fwV[i*3+2]*=v;fwP[i*3]+=fwV[i*3]*dt;fwP[i*3+1]+=fwV[i*3+1]*dt;fwP[i*3+2]+=fwV[i*3+2]*dt;
  const k=Math.pow(Math.max(0,fwL[i]/fwM[i]),0.7)*(Math.random()<.08?0.4:1);fwC[i*3]=fwB[i*3]*k;fwC[i*3+1]=fwB[i*3+1]*k;fwC[i*3+2]=fwB[i*3+2]*k;if(fwL[i]<=0){fwP[i*3+1]=-100;}}
 fwG.attributes.position.needsUpdate=true;fwG.attributes.color.needsUpdate=true;
}

/* ========== v8：天空廣場 — 台灣美食街 ＋ 休閒遊戲區 ========== */
Object.assign(VIEWS,{plaza:[[0,120,92],[0,0,198]],food:[[-64,30,246],[-64,2,196]],games:[[66,52,134],[66,0,202]],claw:[[25,5.3,212.6],[25,3.1,225]],bball:[[51,5.8,209.5],[51,2.8,223]],mole:[[68,6.5,215],[68,1.4,224]],piano:[[22,11,147],[22,0,160]],merry:[[40,4.6,164.5],[40,2.6,182]],bump:[[95,22,158],[95,1,180]]});
Object.assign(EN,{plaza:'Sky Plaza',stall:'Food Stall',callboard:'Order Pickup Board',vending:'Vending Machine',dish:'Your Meal',claw:'Claw Machine',bball:'Basketball Arcade',molegame:'Whack-a-Mole',mole:'Whack-a-Mole',merry:'Merry-go-round',bumper:'Bumper Cars',piano:'Piano Floor',mtrain:'Mini Train',tokenm:'Token Machine',prizec:'Prize Counter'});
ROLE_EN['廚師']='Chef';ROLE_EN['店員']='Staff';ROLE_EN['小朋友']='Child';
QUOTES['廚師']=['今天的湯頭熬了八個小時！','小心燙口喔！','歡迎光臨，要不要加辣？','剛出爐的最好吃！'];
QUOTES['店員']=['代幣可以在代幣機兌換喔！','彩票可以換機長熊玩偶！','夾娃娃要看準再按！'];
QUOTES['小朋友']=['我要坐旋轉木馬！','我夾到娃娃了！','再玩一次啦～','碰碰車好好玩！'];

/* --- 共用：錢包、代幣、彩票、集點 --- */
const fun={wallet:500,tokens:20,tickets:0,stamps:[],prizes:[],meals:0,games:0};
try{Object.assign(fun,JSON.parse(localStorage.getItem('airport3d.fun')||'{}'));}catch(e){}
let funSaveT=0;function saveFun(){funSaveT=0.5;}
function spendTok(n){if(fun.tokens<n){toast('代幣不足（需要 '+n+' 枚），請到代幣機兌換');return false;}fun.tokens-=n;fun.games++;saveFun();return true;}
function addTickets(n){if(n<=0)return;fun.tickets+=n;saveFun();setTimeout(()=>toast('🎟 獲得 '+n+' 張彩票，共 '+fun.tickets+' 張'),900);}
function poolPts(n,color,size,add){const g=new THREE.BufferGeometry(),p=new Float32Array(n*3).fill(-100),v=new Float32Array(n*3),l=new Float32Array(n);g.setAttribute('position',new THREE.BufferAttribute(p,3));
 const pts=new THREE.Points(g,new THREE.PointsMaterial({color,size,map:puff.t,transparent:true,opacity:add?.9:.5,depthWrite:false,blending:add?THREE.AdditiveBlending:THREE.NormalBlending}));pts.frustumCulled=false;scene.add(pts);let i=0;
 return {emit(x,y,z,vx,vy,vz,life){const k=(i++)%n;p[k*3]=x;p[k*3+1]=y;p[k*3+2]=z;v[k*3]=vx;v[k*3+1]=vy;v[k*3+2]=vz;l[k]=life;},
  step(dt,g8){for(let k=0;k<n;k++){if(l[k]<=0)continue;l[k]-=dt;v[k*3+1]-=g8*dt;p[k*3]+=v[k*3]*dt;p[k*3+1]+=v[k*3+1]*dt;p[k*3+2]+=v[k*3+2]*dt;if(l[k]<=0)p[k*3+1]=-100;}g.attributes.position.needsUpdate=true;}};}
const steam8=poolPts(500,0xffffff,1.1,false),flame8=poolPts(260,0xff8a1f,0.7,true),spark8=poolPts(220,0xffe066,0.6,true);
const bulbM=new THREE.MeshBasicMaterial({color:0x4a4a4a});
function chimeSeq(notes,gap,dur){if(!audio||muted)return;const n=Tone.now();try{notes.forEach((p,i)=>audio.chime.triggerAttackRelease(p,dur||'8n',n+i*(gap||0.15)));}catch(e){}}

/* --- 廣場地面與入口拱門 --- */
const plaza=new THREE.Group();scene.add(plaza);
{const g=add(new THREE.PlaneGeometry(270,92),M(0xd9d2c3,{roughness:.95}),0,0.05,196,plaza,false);g.rotation.x=-Math.PI/2;
 const b=add(new THREE.PlaneGeometry(12,92),M(0xbdb3a0,{roughness:.95}),0,0.055,196,plaza,false);b.rotation.x=-Math.PI/2;
 const f=add(new THREE.PlaneGeometry(124,76),M(0xc9a77c,{roughness:.9}),-68,0.058,196,plaza,false);f.rotation.x=-Math.PI/2;
 const q=add(new THREE.PlaneGeometry(124,76),M(0x6fa8dc,{roughness:.9}),68,0.058,196,plaza,false);q.rotation.x=-Math.PI/2;
 const st=canvasTex(1024,160,(c,w,h)=>{const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'#b03a2e');g.addColorStop(.5,'#14324a');g.addColorStop(1,'#1f7a8c');c.fillStyle=g;c.fillRect(0,0,w,h);
  c.fillStyle='#ffd24a';c.font='900 70px '+FONT;c.textAlign='center';c.textBaseline='middle';c.fillText('天空廣場 SKY PLAZA',w/2,58);c.fillStyle='#fff';c.font='700 38px '+FONT;c.fillText('🍜 美食街   ｜   🎠 遊樂區',w/2,122);});
 [-11,11].forEach(x=>{cyl(0.8,0.9,9,M(0xecf0f1),x,4.5,153,plaza,12);add(new THREE.SphereGeometry(1,12,8),M(0xffd24a,{metalness:.5}),x,9.4,153,plaza);});
 box(24,3.2,1,M(0x14324a),0,10.4,153,plaza);screen(st,22,3.4,0,10.4,152.45,Math.PI,plaza);screen(st,22,3.4,0,10.4,153.55,0,plaza);
 add(new THREE.BoxGeometry(26,13,3),hitMat,0,6,153,plaza,false);
 for(let k=0;k<8;k++){const x=-120+k*34.3;[154,238].forEach(z=>{cyl(0.15,0.2,6,steel,x,3,z,plaza,6,false);add(new THREE.SphereGeometry(0.45,10,8),bulbM,x,6.2,z,plaza,false);});}}
pick(plaza,{kind:'plaza'});

/* --- 美食街：8 個攤位 --- */
const STALLS=[
 {n:'阿嬤牛肉麵',f:'紅燒牛肉麵',p:180,c:'#b03a2e',e:'🍜',k:'noodle',dur:9,m:['紅燒牛肉麵 180','清燉牛肉湯麵 200','滷味拼盤 80']},
 {n:'鼎好小籠包',f:'小籠包（8 顆）',p:160,c:'#d68910',e:'🥟',k:'bao',dur:8,m:['小籠包 160','蝦仁燒賣 180','酸辣湯 60']},
 {n:'波霸奶茶',f:'珍珠奶茶',p:65,c:'#7d5a3c',e:'🧋',k:'tea',dur:5,m:['珍珠奶茶 65','黑糖鮮奶 75','冬瓜檸檬 55']},
 {n:'士林大雞排',f:'香雞排',p:90,c:'#ca6f1e',e:'🍗',k:'chicken',dur:7,m:['香雞排 90','鹽酥雞 70','地瓜球 40']},
 {n:'古早味滷肉飯',f:'滷肉飯＋貢丸湯',p:85,c:'#6e2c00',e:'🍚',k:'rice',dur:5,m:['滷肉飯 50','貢丸湯 35','燙青菜 40']},
 {n:'芒果冰館',f:'芒果雪花冰',p:150,c:'#e0a800',e:'🥭',k:'ice',dur:7,m:['芒果雪花冰 150','紅豆牛奶冰 90','愛玉 50']},
 {n:'夜市蚵仔煎',f:'蚵仔煎',p:80,c:'#1f7a8c',e:'🍳',k:'oyster',dur:8,m:['蚵仔煎 80','蝦仁煎 90','花枝羹 70']},
 {n:'鳳梨酥咖啡',f:'鳳梨酥＋拿鐵',p:120,c:'#145a32',e:'☕',k:'cafe',dur:6,m:['鳳梨酥＋拿鐵 120','太陽餅 45','手沖咖啡 110']}];
const stalls=[];let orderNo=100;const orders=[];
function makeStall(def,i){const north=i<4,x=-112+(i%4)*24,z=north?228:164,ry=north?Math.PI:0;
 const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;scene.add(g);const col=new THREE.Color(def.c).getHex(),wall=M(0xf5efe6);
 box(10,0.15,5.4,M(0x8d6e63),0,0.08,0,g,false);box(10,4.6,0.4,wall,0,2.3,-2.6,g);[-5,5].forEach(sx=>box(0.3,4.6,5.4,wall,sx,2.3,0,g));
 box(9.4,1.1,1.2,M(col),0,0.55,1.9,g);box(9.8,0.1,1.5,M(0xf4f6f8),0,1.15,1.9,g);box(9.4,1,1,M(0xbdc3c7),0,0.5,-1.9,g);
 const aw=stripeTex(def.c,'#ffffff');aw.t.repeat.set(5,1);const a=box(10.8,0.15,3,new THREE.MeshStandardMaterial({map:aw.t}),0,4.45,2.5,g);a.rotation.x=0.28;
 const sg=canvasTex(512,128,(c,w,h)=>{c.fillStyle=def.c;c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 58px '+FONT;c.textBaseline='middle';c.fillText(def.e+' '+def.n,18,h/2+3);});
 box(10,2.3,0.3,M(col),0,5.9,-2.4,g);screen(sg,9.6,2.2,0,5.9,-2.24,0,g);
 const mn=canvasTex(256,256,(c,w,h)=>{c.fillStyle='#1b1b1b';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 30px '+FONT;c.fillText('MENU 菜單',16,40);c.font='700 23px '+FONT;def.m.forEach((s,k)=>{const [a,b]=s.split(' ');c.fillStyle='#f4f6f8';c.fillText(a,16,92+k*52);c.fillStyle='#3ddc84';c.textAlign='right';c.fillText('$'+b,w-14,92+k*52);c.textAlign='left';});});
 screen(mn,2.8,2.8,3.2,3.0,-2.38,0,g);
 const pr=new THREE.Group();g.add(pr);const P={};
 if(def.k==='noodle'){P.pot=cyl(0.75,0.65,0.9,M(0x95a5a6,{metalness:.7,roughness:.3}),2,1.45,-1.9,pr,16);cyl(0.7,0.7,0.06,M(0x8e5b2b),2,1.88,-1.9,pr,16,false);P.e=[2,2,-1.9];for(let k=0;k<4;k++)cyl(0.3,0.2,0.22,M(0xffffff),-3+k*0.75,1.32,1.8,pr,12);}
 if(def.k==='bao'){for(let k=0;k<3;k++)cyl(0.6,0.6,0.3,M(0xd4b483),2,1.15+k*0.32,-1.9,pr,16);P.lid=new THREE.Group();P.lid.position.set(2,2.1,-1.9);pr.add(P.lid);cyl(0.62,0.62,0.12,M(0xc9a66b),0,0,0,P.lid,16);P.e=[2,2.2,-1.9];
  for(let k=0;k<6;k++)add(new THREE.SphereGeometry(0.16,10,8),M(0xfaf6ee),-3+k*0.35,1.32,1.8,pr);}
 if(def.k==='tea'){for(let k=0;k<6;k++){cyl(0.16,0.13,0.5,new THREE.MeshStandardMaterial({color:0xc8a27a,transparent:true,opacity:.85}),-3.6+k*0.45,1.45,1.8,pr,10);cyl(0.13,0.12,0.1,M(0x2b1a10),-3.6+k*0.45,1.25,1.8,pr,10,false);}
  P.shaker=new THREE.Group();P.shaker.position.set(1.6,1.6,-1.9);pr.add(P.shaker);cyl(0.22,0.2,0.8,M(0xdfe6e9,{metalness:.8,roughness:.2}),0,0,0,P.shaker,12);}
 if(def.k==='chicken'){box(1.6,0.8,1,M(0x95a5a6,{metalness:.7}),2,1.4,-1.9,pr);box(1.4,0.05,0.8,M(0xb7950b,{metalness:.3,roughness:.2}),2,1.82,-1.9,pr,false);P.e=[2,1.85,-1.9];P.fire=true;
  for(let k=0;k<4;k++)box(0.5,0.06,0.36,M(0xd68910),-3.4+k*0.7,1.24,1.8,pr);}
 if(def.k==='rice'){cyl(0.55,0.55,0.7,M(0xecf0f1),2,1.35,-1.9,pr,16);cyl(0.5,0.5,0.1,M(0xe74c3c),2,1.75,-1.9,pr,16,false);P.e=[2,1.9,-1.9];for(let k=0;k<5;k++)cyl(0.28,0.2,0.22,M(0xffffff),-3.2+k*0.65,1.32,1.8,pr,12);}
 if(def.k==='ice'){box(0.9,1,0.8,M(0x2e86de),2,1.5,-1.9,pr);P.blade=cyl(0.35,0.35,0.08,M(0xdfe6e9,{metalness:.8}),2,2.1,-1.9,pr,12);P.mound=add(new THREE.ConeGeometry(0.45,0.6,14),M(0xffb627),2,1.3,-1.1,pr);P.mound.scale.setScalar(0.2);}
 if(def.k==='oyster'){box(2.2,0.15,1,M(0x2d3436,{metalness:.5}),1.8,1.08,-1.9,pr);P.pan=cyl(0.45,0.45,0.05,M(0xfaf3dd),1.8,1.18,-1.9,pr,16);P.e=[1.8,0.95,-1.9];P.fire=true;P.under=true;}
 if(def.k==='cafe'){box(0.9,1.1,0.7,M(0x2d3436,{metalness:.5}),2,1.55,-1.9,pr);P.e=[2,2.15,-1.9];for(let r=0;r<2;r++)for(let k=0;k<5;k++)box(0.3,0.15,0.3,M(0xd4a017),-3.6+k*0.45,1.28+r*0.17,1.8,pr);}
 add(new THREE.BoxGeometry(11,7.5,6),hitMat,0,3.5,0,g,false);
 g.updateMatrixWorld(true);const cw=g.localToWorld(V(-1.5,0,0.2));const chef=addAgent({role:'廚師',static:true,x:cw.x,z:cw.z,ry,shirt:0xffffff,pants:0x2d3436});
 cyl(0.16,0.14,0.38,M(0xffffff),0,1.95,0,chef.g,10,false);
 const s={g,def,i,P,chef,queue:[],cur:null,served:Math.floor(rnd(80,260))};pick(g,{kind:'stall',s});stalls.push(s);return s;}
STALLS.forEach(makeStall);

/* 叫號看板 */
const callTex=canvasTex(512,320,(c,w,h)=>{c.fillStyle='#07090c';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 40px '+FONT;c.fillText('取餐叫號 NOW SERVING',18,48);
 const rd=orders.filter(o=>o.st==='ready').slice(-4),ck=orders.filter(o=>o.st==='cook'||o.st==='wait').slice(0,5);
 c.fillStyle='#3ddc84';c.font='700 26px '+FONT;c.fillText('請取餐',18,96);c.fillStyle='#8b96a0';c.fillText('製作中',270,96);
 rd.forEach((o,k)=>{c.fillStyle=o.you?'#ffd24a':'#f4f6f8';c.font='900 44px '+FONT;c.fillText(o.n+(o.you?' ★':''),18,150+k*48);});
 ck.forEach((o,k)=>{c.fillStyle=o.you?'#ffd24a':'#a9b4bf';c.font='700 30px '+FONT;c.fillText(o.n+' '+STALLS[o.s].e,270,140+k*36);});});
const callB=new THREE.Group();callB.position.set(-9,0,196);scene.add(callB);
[-1.6,1.6].forEach(z=>cyl(0.12,0.12,5,steel,0,2.5,z,callB,6));box(0.4,3.4,5.4,M(0x2d3436),0,5.4,0,callB);
screen(callTex,5.2,3.25,-0.21,5.4,0,-Math.PI/2,callB);screen(callTex,5.2,3.25,0.21,5.4,0,Math.PI/2,callB);
add(new THREE.BoxGeometry(1.5,7.5,6),hitMat,0,3.8,0,callB,false);pick(callB,{kind:'callboard'});

/* 用餐區：桌椅、陽傘、串燈、食客 */
const tables=[],umbC=[0xe74c3c,0xf1c40f,0x2ecc71,0x3498db,0x9b59b6];
[-104,-86,-68,-50,-32].forEach((x,ci)=>[184,196,208].forEach((z,ri)=>{const t=new THREE.Group();t.position.set(x,0,z);scene.add(t);
 cyl(1.2,1.2,0.1,M(0xf5efe6),0,1.05,0,t,20);cyl(0.1,0.1,1,steel,0,0.5,0,t,6,false);cyl(0.5,0.5,0.06,steel,0,0.03,0,t,12,false);
 [[1.7,0],[-1.7,0],[0,1.7],[0,-1.7]].forEach(([a,b])=>{cyl(0.38,0.38,0.08,M(0x8d6e63),a,0.75,b,t,12);cyl(0.06,0.06,0.72,steel,a,0.37,b,t,5,false);});
 if((ci+ri)%2===0){cyl(0.05,0.05,2.6,steel,0,2.3,0,t,5,false);add(new THREE.ConeGeometry(2.6,1,10),M(umbC[(ci*3+ri)%5],{side:THREE.DoubleSide}),0,3.6,0,t);}
 tables.push({t,dish:null,x,z});}));
for(let k=0;k<11;k++){const tb=tables[(k*4+1)%tables.length],seat=[[1.7,0,-Math.PI/2],[-1.7,0,Math.PI/2],[0,1.7,Math.PI],[0,-1.7,0]][k%4];
 const a=addAgent({role:'旅客',zone:'plaza',static:true,x:tb.x+seat[0],y:-0.38,z:tb.z+seat[1],ry:seat[2],shirt:pickR(shirtC),bag:false});a.legL.rotation.x=a.legR.rotation.x=-1.4;}
{const pts=[[-124,176],[-12,176],[-12,216],[-124,216]];pts.forEach(([x,z])=>cyl(0.15,0.2,7,M(0x2d3436),x,3.5,z,scene,6));
 for(let s=0;s<4;s++){const a=pts[s],b=pts[(s+1)%4],n=Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/2.6);for(let k=1;k<n;k++){const u=k/n;add(new THREE.SphereGeometry(0.18,6,5),bulbM,a[0]+(b[0]-a[0])*u,6.8-Math.sin(u*Math.PI)*1.6,a[1]+(b[1]-a[1])*u,scene,false);}}
 for(let k=0;k<6;k++){const a=pts[0],b=pts[2],n=6;const x=a[0]+(b[0]-a[0])*(k+0.5)/n;for(let j=1;j<14;j++){const u=j/14;add(new THREE.SphereGeometry(0.16,6,5),bulbM,x,6.8-Math.sin(u*Math.PI)*1.4,176+40*u,scene,false);}}}

/* 自動販賣機 */
const vend=new THREE.Group();vend.position.set(-13,0,165);vend.rotation.y=Math.PI/2;scene.add(vend);
box(2.4,4,1.4,M(0xc0392b),0,2,0,vend);{const vt=canvasTex(256,320,(c,w,h)=>{c.fillStyle='#e8f6ff';c.fillRect(0,0,w,h);const cols=['#e74c3c','#2ecc71','#3498db','#8e5b2b'],nm=['可樂','綠茶','礦泉水','咖啡'];
 for(let r=0;r<3;r++)for(let k=0;k<4;k++){c.fillStyle=cols[k];c.fillRect(16+k*58,22+r*86,40,62);c.fillStyle='#fff';c.fillRect(16+k*58,40+r*86,40,14);c.fillStyle='#2d3436';c.font='700 15px '+FONT;c.fillText(nm[k],14+k*58,100+r*86);}});
 screen(vt,2,2.5,0,2.6,0.71,0,vend);}box(1.2,0.5,0.2,M(0x111111),0,0.6,0.72,vend,false);
const can=cyl(0.12,0.12,0.36,M(0xe74c3c),0,2.4,0.4,vend,10,false);can.visible=false;let canT=0;
add(new THREE.BoxGeometry(3,4.5,2),hitMat,0,2.2,0,vend,false);pick(vend,{kind:'vending'});
function buyDrink(nm,col){if(fun.wallet<25){toast('錢包餘額不足');return;}fun.wallet-=25;saveFun();can.material=M(col);can.visible=true;can.position.y=2.4;canT=1.6;chimeSeq(['C6','G5'],0.12);toast('🥤 叮咚！一瓶'+nm+'掉下來了（NT$25）');}

/* 點餐流程 */
function orderFood(s,opt){if(fun.wallet<s.def.p){toast('錢包餘額不足（需要 NT$'+s.def.p+'），可在樂園分頁重置');return;}
 if(orders.some(o=>o.you&&o.s===s.i&&o.st!=='done')){toast('這攤已經有你的餐點了，請先取餐');return;}
 fun.wallet-=s.def.p;saveFun();const o={n:++orderNo,s:s.i,you:true,st:'wait',opt:opt||''};orders.push(o);s.queue.push(o);callTex.redraw();
 toast('🧾 點餐成功：'+s.def.f+(opt?'（'+opt+'）':'')+'，號碼牌 '+o.n+' 號');sayV('好的，'+s.def.f+(opt?'，'+opt:'')+'，您的號碼是 '+o.n+' 號，請稍候。',{interrupt:true,gender:'female'});}
function npcOrder(){const s=pickR(stalls);if(s.queue.length>1)return;const o={n:++orderNo,s:s.i,you:false,st:'wait'};orders.push(o);s.queue.push(o);}
function pickup(o){const s=stalls[o.s];o.st='done';s.served++;fun.meals++;if(!fun.stamps.includes(o.s))fun.stamps.push(o.s);saveFun();
 const free=tables.filter(t=>!t.dish),t=free.length?pickR(free):pickR(tables);if(t.dish){scene.remove(t.dish.g);const ix=pickables.indexOf(t.dish.g);if(ix>=0)pickables.splice(ix,1);}
 const dg=makeDish(s.def.k);dg.position.set(t.x,1.12,t.z);scene.add(dg);t.dish={g:dg,t:60,eat:-1,k:s.def.k,name:s.def.f};pick(dg,{kind:'dish',t});
 toast('🍽 已取餐：'+s.def.f+'，放在用餐區的桌上，點一下可以開動！');callTex.redraw();
 if(fun.stamps.length===8&&!fun.allStamp){fun.allStamp=1;fun.tokens+=20;saveFun();confetti();sayV('恭喜集滿八枚美食章，獲得二十枚遊戲代幣！',{interrupt:true});}
 else if(fun.stamps.length===5&&!fun.fiveStamp){fun.fiveStamp=1;fun.tokens+=10;saveFun();confetti();sayV('恭喜集滿五枚美食章，獲得十枚遊戲代幣！',{interrupt:true});}}
function makeDish(k){const g=new THREE.Group(),w=M(0xffffff),bowl=(top)=>{cyl(0.36,0.22,0.26,w,0,0.13,0,g,14);g.userData.top=cyl(0.33,0.33,0.04,M(top),0,0.24,0,g,14,false);};
 if(k==='noodle'){bowl(0x8e4b1f);for(let i=0;i<3;i++)box(0.12,0.06,0.12,M(0x6e2c00),-0.1+i*0.1,0.28,0.05,g,false);}
 else if(k==='bao'){cyl(0.4,0.4,0.25,M(0xd4b483),0,0.12,0,g,14);for(let i=0;i<5;i++)add(new THREE.SphereGeometry(0.1,8,6),M(0xfaf6ee),Math.cos(i*1.26)*0.2,0.28,Math.sin(i*1.26)*0.2,g,false);g.userData.top=g.children[g.children.length-1];}
 else if(k==='tea'){cyl(0.14,0.11,0.46,new THREE.MeshStandardMaterial({color:0xc8a27a,transparent:true,opacity:.9}),0,0.23,0,g,12);cyl(0.11,0.1,0.08,M(0x2b1a10),0,0.06,0,g,10,false);cyl(0.02,0.02,0.4,M(0xe74c3c),0.04,0.5,0,g,5,false);g.userData.top=g.children[0];}
 else if(k==='chicken'){box(0.55,0.04,0.45,M(0xf5efe6),0,0.02,0,g,false);g.userData.top=box(0.5,0.08,0.38,M(0xd68910),0,0.08,0,g);}
 else if(k==='rice'){bowl(0x5c2a0a);cyl(0.22,0.16,0.18,w,0.42,0.09,0,g,12,false);}
 else if(k==='ice'){cyl(0.4,0.25,0.18,w,0,0.09,0,g,14);g.userData.top=add(new THREE.ConeGeometry(0.36,0.45,14),M(0xffb627),0,0.4,0,g);}
 else if(k==='oyster'){cyl(0.45,0.45,0.03,w,0,0.02,0,g,16,false);g.userData.top=cyl(0.36,0.36,0.06,M(0xe1c16e),0,0.06,0,g,16);cyl(0.2,0.2,0.065,M(0xd35400),0,0.07,0,g,12,false);}
 else{cyl(0.25,0.25,0.02,w,0,0.01,0,g,14,false);cyl(0.11,0.09,0.2,w,0,0.11,0,g,10);g.userData.top=box(0.18,0.08,0.18,M(0xd4a017),0.3,0.04,0,g);}
 add(new THREE.BoxGeometry(1,1,1),hitMat,0,0.3,0,g,false);return g;}
function eatDish(t){if(!t.dish||t.dish.eat>=0)return;t.dish.eat=0;toast('😋 開動！'+t.dish.name);sayV(pickR(['好好吃！','哇，太美味了！','這就是台灣的味道！']),{interrupt:true});}

/* --- 遊戲區：騎樓、代幣機、獎品櫃台 --- */
box(100,0.4,22,M(0xecf0f1),60,7.2,222,scene);box(100,7.2,0.4,M(0x5f27cd),60,3.6,233.2,scene);
for(let x=12;x<=108;x+=16)cyl(0.2,0.2,7,steel,x,3.5,211.5,scene,8);
const neonM=new THREE.MeshBasicMaterial({color:0xff4fd8});box(98,0.16,0.16,neonM,60,6.95,211.25,scene,false);
{const ns=canvasTex(1024,128,(c,w,h)=>{c.fillStyle='#1b0b2e';c.fillRect(0,0,w,h);c.fillStyle='#ff4fd8';c.font='900 72px '+FONT;c.textAlign='center';c.textBaseline='middle';c.shadowColor='#ff4fd8';c.shadowBlur=18;c.fillText('🕹 遊戲區 GAME ZONE',w/2,h/2+4);});
 box(30,3.6,0.4,M(0x1b0b2e),60,9.2,211.4,scene);screen(ns,29,3.6,60,9.2,211.15,Math.PI);}
const PRIZES=[{n:'機場鑰匙圈',c:20,e:'🔑'},{n:'飛機模型',c:60,e:'✈️'},{n:'機長熊玩偶',c:100,e:'🧸'},{n:'塔台積木',c:150,e:'🗼'}];
const tokm=new THREE.Group();tokm.position.set(81,0,227);tokm.rotation.y=Math.PI;scene.add(tokm);
box(1.8,2.8,1.2,M(0xf39c12),0,1.4,0,tokm);{const t=canvasTex(256,256,(c,w,h)=>{c.fillStyle='#14324a';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 40px '+FONT;c.fillText('代幣機',22,60);c.fillStyle='#fff';c.font='700 26px '+FONT;c.fillText('TOKENS',22,100);c.fillText('NT$100 =',22,160);c.fillStyle='#3ddc84';c.font='900 40px '+FONT;c.fillText('10 枚',22,212);});screen(t,1.4,1.4,0,1.85,0.61,0,tokm);}
add(new THREE.BoxGeometry(2.2,3.2,1.6),hitMat,0,1.5,0,tokm,false);pick(tokm,{kind:'tokenm'});
const prz=new THREE.Group();prz.position.set(95,0,226);prz.rotation.y=Math.PI;scene.add(prz);
box(11,1.1,1.4,M(0x8e44ad),0,0.55,1.6,prz);box(11,4.4,0.6,M(0xdfe6e9),0,2.2,-1.8,prz);[1.3,2.5,3.7].forEach(y=>box(11,0.1,1,M(0xbdc3c7),0,y,-1.3,prz,false));
for(let k=0;k<4;k++){const b=new THREE.Group();b.position.set(-4+k*2.6,3.75,-1.3);prz.add(b);add(new THREE.SphereGeometry(0.42,12,10),M(0xa0522d),0,0.38,0,b);add(new THREE.SphereGeometry(0.3,12,10),M(0xa0522d),0,0.95,0,b);[-1,1].forEach(s=>add(new THREE.SphereGeometry(0.11,8,6),M(0xa0522d),s*0.22,1.18,0,b,false));}
for(let k=0;k<4;k++){const p=new THREE.Group();p.position.set(-4+k*2.6,2.75,-1.3);prz.add(p);const f=cyl(0.12,0.12,1.1,M(0xffffff),0,0,0,p,8);f.rotation.z=Math.PI/2;box(0.3,0.04,1.1,M(0x0a7d6b),0,0,0,p,false);box(0.18,0.32,0.04,M(0x0a7d6b),-0.48,0.15,0,p,false);}
for(let k=0;k<8;k++)box(0.25,0.25,0.12,M(pickR([0xe74c3c,0x3498db,0xf1c40f,0x2ecc71])),-4.6+k*1.3,1.5,-1.3,prz,false);
{const s=canvasTex(512,128,(c,w,h)=>{c.fillStyle='#8e44ad';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 56px '+FONT;c.textBaseline='middle';c.fillText('🎁 獎品兌換 PRIZES',16,h/2+3);});screen(s,8,2,0,5.4,-1.48,0,prz);}
add(new THREE.BoxGeometry(11.5,5.5,4),hitMat,0,2.6,0,prz,false);pick(prz,{kind:'prizec'});
{prz.updateMatrixWorld(true);const w=prz.localToWorld(V(0,0,0.3));addAgent({role:'店員',static:true,x:w.x,z:w.z+0.4,ry:Math.PI,shirt:0x8e44ad,pants:0x1b2838,cap:0x8e44ad});}
function buyTokens(){if(fun.wallet<100){toast('錢包餘額不足');return;}fun.wallet-=100;fun.tokens+=10;saveFun();chimeSeq(['E6','E6','E6'],0.08,'32n');toast('💰 兌換 10 枚代幣，目前 '+fun.tokens+' 枚');}
function redeem(p){if(fun.tickets<p.c){toast('彩票不足：需要 '+p.c+' 張，目前 '+fun.tickets+' 張');return;}fun.tickets-=p.c;fun.prizes.push(p.n);saveFun();confetti();chimeSeq(['C5','E5','G5','C6'],0.12);
 toast('🎁 兌換成功：'+p.e+' '+p.n);sayV('兌換成功，恭喜獲得'+p.n+'！',{interrupt:true});}

/* --- 夾娃娃機 ×3 --- */
const claws=[];
function makeClaw(x,i){const g=new THREE.Group();g.position.set(x,0,225);g.rotation.y=Math.PI;scene.add(g);const col=[0xff6b81,0x5fd3ff,0xa29bfe][i];
 box(3,1.6,3,M(col),0,0.8,0,g);[[-1.45,-1.45],[1.45,-1.45],[-1.45,1.45],[1.45,1.45]].forEach(([a,b])=>box(0.12,4,0.12,M(0xecf0f1,{metalness:.6}),a,3.6,b,g,false));
 box(2.9,0.05,2.9,M(0xfdf2e9),0,1.62,0,g,false);box(2.9,3.9,2.9,glass,0,3.6,0,g,false);box(3.1,0.9,3.1,M(col),0,6,0,g);
 const st=canvasTex(256,64,(c,w,h)=>{c.fillStyle='#14324a';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 32px '+FONT;c.textAlign='center';c.textBaseline='middle';c.fillText('夾娃娃 CLAW',w/2,h/2+2);});screen(st,2.8,0.7,0,6,1.56,0,g);
 box(0.9,0.06,0.9,M(0x111111),1.0,1.66,1.0,g,false);box(0.9,0.5,0.06,M(0x111111),1.0,0.7,1.52,g,false);
 box(3,0.3,0.8,M(0x2d3436),0,1.75,1.75,g);cyl(0.05,0.05,0.35,steel,-0.5,2.05,1.75,g,6,false);add(new THREE.SphereGeometry(0.1,8,6),M(0xe74c3c),-0.5,2.25,1.75,g,false);add(new THREE.SphereGeometry(0.14,8,6),M(0xe74c3c),0.6,1.95,1.75,g,false);
 const plush=[];for(let k=0;k<8;k++){const p=new THREE.Group(),c2=pickR([0xff9ff3,0xfeca57,0x48dbfb,0x1dd1a1,0xff6b6b,0xffffff,0xc8d6e5]);add(new THREE.SphereGeometry(0.26,12,10),M(c2),0,0,0,p);
  [-1,1].forEach(s=>{add(new THREE.SphereGeometry(0.09,8,6),M(c2),s*0.17,0.22,0,p,false);add(new THREE.SphereGeometry(0.04,6,5),M(0x111111),s*0.08,0.06,0.23,p,false);});
  p.position.set(rnd(-1.1,0.4),1.9+(k>5?0.38:0),rnd(-1.1,0.4));p.rotation.y=rnd(0,6);g.add(p);plush.push(p);}
 const car=new THREE.Group();car.position.y=5.45;g.add(car);box(0.5,0.18,0.5,M(0x95a5a6,{metalness:.8}),0,0,0,car,false);
 const cg=new THREE.CylinderGeometry(0.025,0.025,1,5);cg.translate(0,-0.5,0);const cable=new THREE.Mesh(cg,M(0x555555));car.add(cable);
 const head=new THREE.Group();car.add(head);cyl(0.14,0.18,0.22,M(0xd4af37,{metalness:.8}),0,0,0,head,10,false);
 const prongs=[0,1,2].map(k=>{const p=new THREE.Group();p.rotation.y=k*Math.PI*2/3;head.add(p);const q=new THREE.Group();q.position.set(0.14,-0.08,0);p.add(q);const b=new THREE.BoxGeometry(0.05,0.42,0.05);b.translate(0,-0.21,0);q.add(new THREE.Mesh(b,M(0xd4af37,{metalness:.8})));return q;});
 add(new THREE.BoxGeometry(3.4,6.8,3.4),hitMat,0,3.4,0,g,false);
 const c={g,i,plush,car,cable,head,prongs,x:0,z:0,tx:0,tz:0,len:0.35,open:1,ph:'idle',t:0,held:null,drop:null,won:null,wins:0,slip:false};pick(g,{kind:'claw',c});claws.push(c);}
[18,25,32].forEach((x,i)=>makeClaw(x,i));
function clawPlay(c){if(c.ph!=='idle'){toast('這台正在遊戲中');return;}if(!spendTok(2))return;c.ph='play';c.t=20;c.tx=c.tz=0;flyTo([c.g.position.x,5.3,212.6],[c.g.position.x,3.1,225],1.2);
 toast('🧸 用 ◀ ▶ ▲ ▼（或方向鍵）移動夾子，按「抓！」或空白鍵，20 秒內要抓');chimeSeq(['G5','C6'],0.1,'16n');}
function clawMove(c,dx,dz){if(c.ph!=='play')return;c.tx=clamp(c.tx+dx,-1.15,1.15);c.tz=clamp(c.tz+dz,-1.15,1.15);blip(660);}
function clawDrop(c){if(c.ph!=='play')return;c.ph='down';c.slip=false;blip(440);}
function clawStep(c,dt){
 if(c.ph==='play'){c.t-=dt;if(c.t<=0)clawDrop(c);}
 c.x+=clamp(c.tx-c.x,-dt*1.3,dt*1.3);c.z+=clamp(c.tz-c.z,-dt*1.3,dt*1.3);
 if(c.ph==='down'){c.len=Math.min(3.2,c.len+dt*1.5);if(c.len>=3.2){c.ph='grab';c.t=0.7;}}
 else if(c.ph==='grab'){c.open=Math.max(0,c.open-dt*1.8);c.t-=dt;if(c.t<=0){let best=null,bd=9;c.plush.forEach(p=>{if(!p.visible)return;const d=Math.hypot(p.position.x-c.x,p.position.z-c.z);if(d<bd){bd=d;best=p;}});
   if(best&&bd<0.45&&Math.random()<(bd<0.22?0.85:0.55))c.held=best;c.ph='up';}}
 else if(c.ph==='up'){c.len=Math.max(0.35,c.len-dt*1.2);if(c.held&&c.len<1.5&&!c.slip){c.slip=true;if(Math.random()<0.18){c.drop=c.held;c.held=null;toast('哎呀，娃娃滑掉了！');}}if(c.len<=0.35){c.ph='home';c.tx=1;c.tz=1;}}
 else if(c.ph==='home'){if(Math.abs(c.x-1)<0.02&&Math.abs(c.z-1)<0.02){c.ph='rel';c.t=0.9;}}
 else if(c.ph==='rel'){c.open=Math.min(1,c.open+dt*2);c.t-=dt;if(c.held&&c.t<0.6){c.drop=c.held;c.won=c.held;c.held=null;}
  if(c.t<=0){c.ph='idle';c.tx=c.tz=0;if(c.won){c.wins++;fun.prizes.push('夾到的娃娃');saveFun();addTickets(5);confetti();chimeSeq(['C5','E5','G5','C6'],0.1);toast('🎉 夾到娃娃了！');sayV('恭喜！你夾到娃娃了！',{interrupt:true});}
   else toast('沒夾到，再接再厲！');c.won=null;}}
 if(c.ph==='idle'||c.ph==='play'||c.ph==='home')c.open+=(1-c.open)*Math.min(1,dt*3);
 c.car.position.x=c.x;c.car.position.z=c.z;c.cable.scale.y=c.len;c.head.position.y=-c.len;c.prongs.forEach(q=>q.rotation.z=0.12+c.open*0.55);
 if(c.held){c.held.position.set(c.x,5.45-c.len-0.45,c.z);}
 if(c.drop){const p=c.drop,chute=p.position.x>0.55&&p.position.z>0.55;p.position.y-=dt*4.5;
  if(chute&&p.position.y<0.5){p.position.set(rnd(-1.1,0.4),1.9,rnd(-1.1,0.4));c.drop=null;}else if(!chute&&p.position.y<1.9){p.position.y=1.9;c.drop=null;}}}

/* --- 投籃機 ×2 --- */
const bballs=[];
function drawSB(c,w,h,b){c.fillStyle='#07090c';c.fillRect(0,0,w,h);c.fillStyle='#ff6b00';c.font='900 26px '+FONT;c.fillText('SCORE',14,32);c.fillText('TIME',150,32);
 c.fillStyle='#ffd24a';c.font='900 56px '+FONT;c.fillText(String(b.score).padStart(2,'0'),14,96);c.fillStyle=b.t>=0&&b.t<5?'#ff6f59':'#3ddc84';c.fillText(String(Math.max(0,Math.ceil(b.t<0?20:b.t))).padStart(2,'0'),150,96);
 c.fillStyle='#8b96a0';c.font='500 16px '+FONT;c.fillText('最高 '+b.hi,14,120);}
function makeBB(x,i){const g=new THREE.Group();g.position.set(x,0,224);g.rotation.y=Math.PI;scene.add(g);const col=[0xe67e22,0x2980b9][i];
 box(3.2,1,8.4,M(col),0,0.5,0,g);const r=box(2.8,0.1,7.8,M(0xc8913c),0,1.1,0,g);r.rotation.x=0.05;
 [-1.5,1.5].forEach(sx=>box(0.08,2.6,7.8,glass,sx,2.4,0,g,false));box(3.2,0.3,0.6,M(col),0,1.2,3.9,g);
 cyl(0.08,0.08,4.6,steel,0,3.3,-4.1,g,6);box(2.6,1.8,0.1,M(0xffffff),0,4.6,-4,g);box(0.9,0.7,0.12,M(0xe74c3c),0,4.3,-3.94,g,false);
 const hp=add(new THREE.TorusGeometry(0.42,0.04,8,22),M(0xff6b00),0,3.7,-3.45,g,false);hp.rotation.x=Math.PI/2;
 add(new THREE.CylinderGeometry(0.42,0.28,0.5,12,1,true),new THREE.MeshBasicMaterial({color:0xffffff,wireframe:true}),0,3.45,-3.45,g,false);
 const b={g,i,score:0,t:-1,hi:0,balls:[]};b.sb=canvasTex(256,128,(c,w,h)=>drawSB(c,w,h,b));box(2.8,1.4,0.2,M(0x111111),0,6.4,-4,g);screen(b.sb,2.6,1.3,0,6.4,-3.88,0,g);
 b.balls=[0,1,2].map(k=>{const home=V(-0.6+k*0.6,1.42,3.3);const m=add(new THREE.SphereGeometry(0.24,14,10),M(0xe67e22),home.x,home.y,home.z,g);return {m,home,fly:-1,ret:0,ok:false,from:V(0,0,0),to:V(0,0,0)};});
 add(new THREE.BoxGeometry(3.6,7.4,8.8),hitMat,0,3.5,0,g,false);pick(g,{kind:'bball',b});bballs.push(b);}
[46,56].forEach((x,i)=>makeBB(x,i));
function bbPlay(b){if(b.t>=0){shoot(b);return;}if(!spendTok(2))return;b.t=20;b.score=0;b.sb.redraw();flyTo([b.g.position.x,5.8,209.5],[b.g.position.x,2.8,223],1.2);toast('🏀 20 秒投籃挑戰：一直按「投籃！」、點投籃機或空白鍵');chimeSeq(['C5','G5'],0.12,'16n');}
function shoot(b){if(b.t<0){toast('請先投幣開始');return;}const ball=b.balls.find(x=>x.fly<0&&x.ret<=0);if(!ball)return;ball.fly=0;ball.ok=Math.random()<0.62;ball.from.copy(ball.m.position);
 ball.to.set(ball.ok?0:rnd(-0.6,0.6)||0.5,ball.ok?3.75:3.9,ball.ok?-3.45:-3.2);blip(520);}
function bbStep(b,dt){if(b.t>=0){const pt=Math.ceil(b.t);b.t-=dt;if(Math.ceil(b.t)!==pt)b.sb.redraw();
  if(b.t<=0){b.t=-1;const tk=Math.floor(b.score/6)+1;b.hi=Math.max(b.hi,b.score);b.sb.redraw();toast('⏱ 時間到！得分 '+b.score+' 分');sayV('時間到，你得了 '+b.score+' 分！',{interrupt:true});addTickets(tk);}}
 b.balls.forEach(o=>{if(o.fly>=0){o.fly+=dt/0.85;const u=Math.min(1,o.fly);o.m.position.lerpVectors(o.from,o.to,u);o.m.position.y+=Math.sin(u*Math.PI)*2.2;o.m.rotation.x-=dt*10;
   if(u>=1){o.fly=-1;o.ret=1.8;if(o.ok&&b.t>=0){b.score+=b.t<5?3:2;b.sb.redraw();chimeSeq(['G5'],0.1,'32n');}}}
  else if(o.ret>0){o.ret-=dt;const k=1-o.ret/1.8;if(k<0.25)o.m.position.set(o.to.x,o.to.y-(o.to.y-1.4)*(k/0.25),o.to.z);else{o.m.position.lerpVectors(tmpW.set(o.to.x,1.42,-3.3),o.home,sm((k-0.25)/0.75));}o.m.rotation.x+=dt*8;}});}

/* --- 打地鼠 --- */
const mg=new THREE.Group();mg.position.set(68,0,224);mg.rotation.y=Math.PI;scene.add(mg);
box(4.4,1.1,3.4,M(0x27ae60),0,0.55,0,mg);box(4.6,0.12,3.6,M(0x1e8449),0,1.12,0,mg,false);box(4.4,2.8,0.3,M(0xd35400),0,2.5,-1.8,mg);
const moleS={t:-1,score:0,hi:0,next:0};
const moleSB=canvasTex(256,128,(c,w,h)=>{c.fillStyle='#07090c';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 28px '+FONT;c.fillText('打地鼠 🔨',14,34);c.fillStyle='#3ddc84';c.font='900 48px '+FONT;c.fillText(String(moleS.score).padStart(2,'0'),14,96);
 c.fillStyle='#ff6f59';c.fillText(String(Math.max(0,Math.ceil(moleS.t<0?20:moleS.t))),160,96);c.fillStyle='#8b96a0';c.font='500 16px '+FONT;c.fillText('最高 '+moleS.hi,14,120);});
screen(moleSB,2.6,1.3,0,2.9,-1.64,0,mg);
const moles=[];for(let r=0;r<3;r++)for(let k=0;k<3;k++){const x=-1.3+k*1.3,z=-0.9+r*0.95;cyl(0.36,0.36,0.03,M(0x111111),x,1.19,z,mg,14,false);
 const m=new THREE.Group();m.position.set(x,0.3,z);mg.add(m);cyl(0.27,0.3,0.8,M(0x8d5524),0,0,0,m,12);add(new THREE.SphereGeometry(0.3,12,10),M(0x8d5524),0,0.45,0,m);
 [-1,1].forEach(s=>add(new THREE.SphereGeometry(0.05,6,5),M(0x111111),s*0.11,0.55,0.26,m,false));add(new THREE.SphereGeometry(0.07,6,5),M(0xff9ff3),0,0.45,0.3,m,false);
 const o={g:m,up:0,tgt:0,tm:0,sq:0,i:moles.length};moles.push(o);pick(m,{kind:'mole',i:o.i});}
{const h=new THREE.Group();h.position.set(2.5,1.3,1.2);h.rotation.z=0.5;mg.add(h);cyl(0.06,0.06,1.2,M(0x8d6e63),0,0,0,h,6);const hd=cyl(0.22,0.22,0.6,M(0xe74c3c),0,0.6,0,h,10);hd.rotation.z=Math.PI/2;}
add(new THREE.BoxGeometry(4.8,1.3,3.8),hitMat,0,0.6,0,mg,false);pick(mg,{kind:'molegame'});
function molePlay(){if(moleS.t>=0)return;if(!spendTok(2))return;moleS.t=20;moleS.score=0;moleS.next=0.6;moleSB.redraw();flyTo(...VIEWS.mole,1.2);toast('🔨 地鼠冒出來就點牠！20 秒');chimeSeq(['E5','G5'],0.1,'16n');}
function whack(i){const m=moles[i];if(moleS.t<0){toast('先投幣開始打地鼠（2 代幣）');return;}if(m.up>0.45&&m.tgt===1){m.tgt=0;m.sq=0.25;moleS.score++;moleSB.redraw();beepS(true);
 mg.localToWorld(tmpW.set(m.g.position.x,1.6,m.g.position.z));for(let k=0;k<14;k++)spark8.emit(tmpW.x,tmpW.y,tmpW.z,rnd(-3,3),rnd(1,4),rnd(-3,3),0.4);}else beepS(false);}

/* --- 旋轉木馬 --- */
const merry=new THREE.Group();merry.position.set(40,0,182);scene.add(merry);
cyl(9.4,9.8,0.6,M(0xecf0f1),0,0.3,0,merry,32);
const mRot=new THREE.Group();mRot.position.y=0.6;merry.add(mRot);
cyl(9,9,0.3,M(0xd4af37,{metalness:.5,roughness:.4}),0,0.15,0,mRot,32);cyl(1.3,1.3,7,M(0xff6b81),0,3.8,0,mRot,16);
{const st=canvasTex(512,64,(c,w,h)=>{for(let i=0;i<16;i++){c.fillStyle=i%2?'#ffffff':'#e84393';c.fillRect(i*32,0,32,h);}});
 const cone=new THREE.Mesh(new THREE.ConeGeometry(10.5,3.2,32,1,true),new THREE.MeshStandardMaterial({map:st.t,side:THREE.DoubleSide}));cone.position.y=8.9;cone.castShadow=true;mRot.add(cone);
 add(new THREE.SphereGeometry(0.5,12,10),M(0xd4af37,{metalness:.7}),0,10.7,0,mRot);const rim=add(new THREE.CylinderGeometry(10.5,10.5,0.7,32,1,true),M(0x0984e3,{side:THREE.DoubleSide}),0,7.05,0,mRot,false);
 for(let k=0;k<24;k++){const a=k/24*Math.PI*2;add(new THREE.SphereGeometry(0.16,6,5),bulbM,Math.cos(a)*10.55,7.05,Math.sin(a)*10.55,mRot,false);}}
const horses=[],HC8=[0xffffff,0xff9ff3,0x74b9ff,0xffeaa7];
for(let k=0;k<8;k++){const a=k/8*Math.PI*2,x=Math.cos(a)*6.2,z=Math.sin(a)*6.2;cyl(0.07,0.07,6.6,M(0xd4af37,{metalness:.7}),x,3.7,z,mRot,6,false);
 const h=new THREE.Group();h.position.set(x,2,z);h.rotation.y=Math.atan2(Math.cos(a),Math.sin(a));mRot.add(h);const hm=M(HC8[k%4]);
 box(1.7,0.6,0.5,hm,0,0,0,h);const nk=box(0.35,0.75,0.35,hm,0.75,0.45,0,h);nk.rotation.z=-0.5;box(0.65,0.32,0.34,hm,1.1,0.8,0,h);box(0.6,0.12,0.56,M(0xe74c3c),-0.1,0.33,0,h,false);
 box(0.12,0.5,0.4,M(0xfdcb6e),0.85,0.7,0,h,false);const tl=box(0.12,0.6,0.12,M(0xfdcb6e),-0.9,-0.05,0,h,false);tl.rotation.z=0.6;
 [[0.6,0.15],[0.6,-0.15],[-0.6,0.15],[-0.6,-0.15]].forEach(([lx,lz],j)=>{const l=box(0.12,0.75,0.12,hm,lx,-0.6,lz,h,false);l.rotation.z=(j<2?-0.4:0.4);});
 if(k%3===0){const kid=makePerson({shirt:pickR(shirtC),pants:0x2c3e50});kid.g.scale.setScalar(0.75);kid.g.position.set(-0.1,-0.05,0);kid.g.rotation.y=Math.PI/2;kid.legL.rotation.x=-1.3;kid.legR.rotation.x=-1.3;h.add(kid.g);}
 horses.push({h,ph:k*0.8});}
add(new THREE.CylinderGeometry(10,10,11,16),hitMat,0,5.5,0,merry,false);pick(merry,{kind:'merry'});
const merryS={on:true,spin:0,acc:0,mi:0,rides:0};const MEL='C5 E5 G5 E5 F5 A5 G5 E5 D5 F5 E5 C5 D5 B4 C5 -'.split(' ');
function merryRide(){if(funRide==='merry'){stopFun();return;}if(!spendTok(1))return;merryS.on=true;merryS.rides++;startFunRide('merry');toast('🎠 騎上旋轉木馬！（按任一視角按鈕或再點木馬「下馬」）');}

/* --- 碰碰車 --- */
const bc=new THREE.Group();bc.position.set(95,0,180);scene.add(bc);
box(26,0.2,18,M(0x34495e),0,0.1,0,bc,false);{const fs=stripeTex('#f1c40f','#2d3436');fs.t.repeat.set(10,1);const fm=new THREE.MeshStandardMaterial({map:fs.t});
 [-9.2,9.2].forEach(z=>box(26.6,0.8,0.4,fm,0,0.6,z,bc));[-13.2,13.2].forEach(x=>box(0.4,0.8,18.4,fm,x,0.6,0,bc));}
[[-13,-9],[13,-9],[-13,9],[13,9]].forEach(([x,z])=>cyl(0.2,0.2,6.6,steel,x,3.3,z,bc,8));
for(let x=-12;x<=12;x+=3)box(0.05,0.05,18,steel,x,6.5,0,bc,false);for(let z=-8;z<=8;z+=4)box(26,0.05,0.05,steel,0,6.5,z,bc,false);
{const s=canvasTex(512,128,(c,w,h)=>{c.fillStyle='#e17055';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 56px '+FONT;c.textAlign='center';c.textBaseline='middle';c.fillText('🚗 碰碰車 BUMPER CARS',w/2,h/2+3);});
 box(14,2.4,0.3,M(0xe17055),0,7.8,-9.1,bc);screen(s,13.6,2.3,0,7.8,-9.27,Math.PI,bc);}
const bump={on:false,t:0,hits:0,cars:[]},BCOL=[0xffd24a,0xe74c3c,0x3498db,0x2ecc71,0x9b59b6,0xff9ff3];
BCOL.forEach((col,i)=>{const g=new THREE.Group();bc.add(g);cyl(1.15,1.25,0.45,M(0x222222),0,0.32,0,g,18);const t=add(new THREE.TorusGeometry(1.2,0.16,8,24),M(col),0,0.45,0,g);t.rotation.x=Math.PI/2;
 box(1.1,0.8,1,M(col),-0.3,0.85,0,g);box(0.6,0.5,1.2,M(col),0.6,0.7,0,g);cyl(0.04,0.04,5.6,steel,-0.75,3.5,0,g,5,false);const tip=new THREE.MeshBasicMaterial({color:0x553300});add(new THREE.SphereGeometry(0.12,6,5),tip,-0.75,6.3,0,g,false);
 const d=makePerson({shirt:pickR(shirtC),pants:0x2c3e50});d.g.scale.setScalar(0.85);d.g.position.set(-0.25,0.05,0);d.g.rotation.y=Math.PI/2;d.legL.rotation.x=d.legR.rotation.x=-1.3;g.add(d.g);
 const c={g,tip,x:-9+i*3.6,z:rnd(-5,5),hd:rnd(0,6.28),v:3,npc:true};g.position.set(c.x,0,c.z);bump.cars.push(c);});
add(new THREE.BoxGeometry(27,7,19),hitMat,0,3.4,0,bc,false);pick(bc,{kind:'bumper'});
function joinBump(){if(bump.on){endBump();return;}if(!spendTok(2))return;bump.on=true;bump.t=40;bump.hits=0;bump.cars[0].npc=false;bump.cars[0].v=0;startFunRide('bumper');$('#joy').hidden=false;
 toast('🚗 碰碰車開始！WASD／方向鍵或搖桿駕駛黃色車，40 秒');sayV('碰碰車開始，去撞撞看吧！',{interrupt:true});}
function endBump(){if(!bump.on)return;bump.on=false;bump.cars[0].npc=true;bump.cars[0].v=3;$('#joy').hidden=true;Object.keys(keys).forEach(k=>keys[k]=false);
 if(funRide==='bumper'){funRide=null;controls.enabled=true;}const tk=Math.floor(bump.hits/2)+1;toast('碰碰車結束：撞了 '+bump.hits+' 次');addTickets(tk);}

/* --- 鋼琴地板 --- */
const pianoG=new THREE.Group();pianoG.position.set(10,0,156);scene.add(pianoG);
const WN=['C4','D4','E4','F4','G4','A4','B4','C5','D5','E5','F5','G5','A5','B5','C6'],BK=[[0,'C#4'],[1,'D#4'],[3,'F#4'],[4,'G#4'],[5,'A#4'],[7,'C#5'],[8,'D#5'],[10,'F#5'],[11,'G#5'],[12,'A#5']];
const pkeys={},KCOL=[0xff6b6b,0xffa94d,0xffd43b,0x69db7c,0x38d9a9,0x4dabf7,0x9775fa];
box(25.2,0.12,6.6,M(0x2d3436),12.4,0.06,3,pianoG,false);
WN.forEach((n,k)=>{const m=new THREE.MeshStandardMaterial({color:0xfafafa,roughness:.4,emissive:0x000000});const b=box(1.5,0.2,6,m,0.8+k*1.6,0.16,3,pianoG);pkeys[n]={b,m,t:0,y:0.16,glow:KCOL[k%7]};pick(b,{kind:'piano',n});});
BK.forEach(([k,n])=>{const m=new THREE.MeshStandardMaterial({color:0x1b1b1b,roughness:.4,emissive:0x000000});const b=box(0.9,0.3,3.6,m,1.6+k*1.6,0.24,4.2,pianoG);pkeys[n]={b,m,t:0,y:0.24,glow:0xff4fd8};pick(b,{kind:'piano',n});});
{const s=canvasTex(512,128,(c,w,h)=>{c.fillStyle='#14324a';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 50px '+FONT;c.textBaseline='middle';c.fillText('🎹 鋼琴地板 點點看！',18,h/2+3);});
 cyl(0.1,0.1,3.4,steel,-1.2,1.7,0,pianoG,6);screen(s,4,1,-1.2,3.6,-0.05,Math.PI,pianoG);screen(s,4,1,-1.2,3.6,0.05,0,pianoG);}
const SONGS={star:{n:'小星星',s:'C4 C4 G4 G4 A4 A4 G4 - F4 F4 E4 E4 D4 D4 C4 - G4 G4 F4 F4 E4 E4 D4 - G4 G4 F4 F4 E4 E4 D4 - C4 C4 G4 G4 A4 A4 G4 - F4 F4 E4 E4 D4 D4 C4 -'},
 joy:{n:'歡樂頌',s:'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4 - D4 D4 - E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4 - C4 C4 -'},
 bday:{n:'生日快樂',s:'G4 G4 A4 G4 C5 B4 - G4 G4 A4 G4 D5 C5 - G4 G4 G5 E5 C5 B4 A4 - F5 F5 E5 C5 D5 C5 -'}};
const pianoS={song:null,i:0,acc:0,kid:4,plays:0};
function pressKey(n,user){const k=pkeys[n];if(!k)return;k.t=0.35;k.m.emissive.setHex(k.glow);k.b.position.y=k.y-0.08;if(user)pianoS.plays++;
 if(audio&&!muted&&(user||pianoS.song||camera.position.distanceTo(V(22,0,159))<70)){try{audio.chime.triggerAttackRelease(n,'8n');}catch(e){}}}
function playSong(id){pianoS.song=id?SONGS[id].s.split(' '):null;pianoS.i=0;pianoS.acc=0;if(id){toast('🎹 自動演奏《'+SONGS[id].n+'》');if(camera.position.distanceTo(V(22,0,159))>90)flyTo(...VIEWS.piano,1.2);}}

/* --- 小火車 --- */
const TA=54,TB=24,TCX=66,TCZ=182;
function trackPt(u,off){const nx=TB*Math.cos(u),nz=TA*Math.sin(u),l=Math.hypot(nx,nz);return V(TCX+TA*Math.cos(u)+nx/l*(off||0),0.12,TCZ+TB*Math.sin(u)+nz/l*(off||0));}
[-0.55,0.55].forEach(off=>{const pts=[];for(let k=0;k<160;k++)pts.push(trackPt(k/160*Math.PI*2,off));scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts,true),240,0.07,4,true),M(0x95a5a6,{metalness:.7})));});
for(let k=0;k<90;k++){const u=k/90*Math.PI*2,p=trackPt(u),s=box(0.3,0.08,1.7,M(0x6b4a2b),p.x,0.05,p.z,scene,false);s.rotation.y=Math.atan2(-TB*Math.cos(u),-TA*Math.sin(u));}
const mtrain={u:1.2,on:true,cars:[],rides:0};
{const loco=new THREE.Group();scene.add(loco);box(2.6,0.5,1.4,M(0x2d3436),0,0.55,0,loco);const bo=cyl(0.55,0.55,1.8,M(0xc0392b),0.3,1.25,0,loco,14);bo.rotation.z=Math.PI/2;
 box(1,1.5,1.4,M(0xc0392b),-0.9,1.5,0,loco);box(1.3,0.15,1.6,M(0x2d3436),-0.9,2.3,0,loco,false);cyl(0.15,0.22,0.6,M(0x2d3436),1,2,0,loco,10);add(new THREE.SphereGeometry(0.12,8,6),new THREE.MeshBasicMaterial({color:0xfff3c4}),1.25,1.3,0,loco,false);
 [[0.8,0.72],[0.8,-0.72],[-0.8,0.72],[-0.8,-0.72]].forEach(([x,z])=>{const w=cyl(0.35,0.35,0.15,M(0x111111),x,0.35,z,loco,10,false);w.rotation.x=Math.PI/2;});mtrain.cars.push(loco);
 [0xf1c40f,0x3498db,0x2ecc71].forEach((col,i)=>{const c=new THREE.Group();scene.add(c);box(2.2,0.6,1.4,M(col),0,0.7,0,c);box(2.2,0.08,1.4,M(0x8d6e63),0,1.0,0,c,false);box(0.12,0.5,1.4,M(col),1.04,1.25,0,c,false);box(0.12,0.5,1.4,M(col),-1.04,1.25,0,c,false);
  [[0.7,0.72],[0.7,-0.72],[-0.7,0.72],[-0.7,-0.72]].forEach(([x,z])=>{const w=cyl(0.28,0.28,0.12,M(0x111111),x,0.3,z,c,10,false);w.rotation.x=Math.PI/2;});
  if(i!==1){const kid=makePerson({shirt:pickR(shirtC)});kid.g.scale.setScalar(0.75);kid.g.position.set(0,0.65,0);kid.g.rotation.y=Math.PI/2;kid.legL.rotation.x=kid.legR.rotation.x=-1.3;c.add(kid.g);}mtrain.cars.push(c);});
 mtrain.cars.forEach(c=>{add(new THREE.BoxGeometry(3,2.6,2),hitMat,0,1.2,0,c,false);pick(c,{kind:'mtrain'});});}
function trainRide(){if(funRide==='train'){stopFun();return;}if(!spendTok(1))return;mtrain.on=true;mtrain.rides++;startFunRide('train');chimeSeq(['A5','F5'],0.3,'4n');toast('🚂 嘟嘟！搭上小火車（按任一視角按鈕或再點火車「下車」）');}

/* --- 乘坐鏡頭 --- */
let funRide=null;
function startFunRide(t){stopTour();stopDrive();exitScope();povAgent=null;riding=null;followOn=false;tween=null;controls.enabled=false;setRoof(true);funRide=t;}
function stopFun(){if(bump.on)endBump();if(funRide){funRide=null;controls.enabled=true;}}

/* --- 鍵盤：夾娃娃／投籃 --- */
addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||dv.on||bump.on)return;const c=claws.find(x=>x.ph==='play');
 if(c){const m={ArrowLeft:[-0.3,0],ArrowRight:[0.3,0],ArrowUp:[0,-0.3],ArrowDown:[0,0.3]}[e.code];if(m){clawMove(c,m[0],m[1]);e.preventDefault();}else if(e.code==='Space'){clawDrop(c);e.preventDefault();}return;}
 const b=bballs.find(x=>x.t>=0);if(b&&e.code==='Space'){shoot(b);e.preventDefault();}});

/* --- 廣場人潮 --- */
for(let i=0;i<16;i++)addAgent({role:'旅客',zone:'plaza',x:rnd(-110,110),z:rnd(176,214),shirt:pickR(shirtC),pants:pickR([0x2c3e50,0x34495e,0x1e272e]),bag:Math.random()<.4});
for(let i=0;i<7;i++){const a=addAgent({role:'小朋友',zone:'plaza',x:rnd(10,110),z:rnd(208,216),shirt:pickR([0xff6b81,0x48dbfb,0xfeca57,0x1dd1a1,0xff9ff3]),pants:0x34495e});a.g.scale.setScalar(0.95);a.speed=rnd(1.6,2.2);}
{const a=addAgent({role:'店員',static:true,x:44,z:171.5,ry:0,shirt:0xe84393,pants:0x1b2838,cap:0xe84393});}

/* --- 操控面板 --- */
[{l:'前往天空廣場',f:()=>{stopFun();setRoof(true);flyTo(...VIEWS.plaza);}},{l:()=>merryS.on?'旋轉木馬：停止':'旋轉木馬：啟動',f:()=>{merryS.on=!merryS.on;}},
 {l:()=>mtrain.on?'小火車：停車':'小火車：開車',f:()=>{mtrain.on=!mtrain.on;}},{l:()=>pianoS.song?'停止鋼琴演奏':'鋼琴演奏小星星',f:()=>playSong(pianoS.song?null:'star')}]
 .forEach(c=>{CTL.push(c);const b=document.createElement('button');b.className='mini';b.onclick=()=>{c.f();blip(990);syncCtl();};c.b=b;ctlEl.appendChild(b);});

/* --- 資訊卡 --- */
function infoFor8(d){const k=d.kind;
 if(k==='plaza')return {title:'天空廣場 SKY PLAZA',sub:'捷運站北側 · 美食街＋遊樂區',rows:()=>[['錢包','NT$'+fun.wallet],['代幣',fun.tokens+' 枚'],['彩票',fun.tickets+' 張'],['美食章',fun.stamps.length+' / 8']],acts:[{l:'🍜 前往美食區',f:()=>flyTo(...VIEWS.food)},{l:'🎮 前往遊戲區',f:()=>flyTo(...VIEWS.games)},{l:'打開樂園分頁',f:()=>{if(dash.classList.contains('min'))setDashMin(false);openTab('fun');}}]};
 if(k==='stall'){const s=d.s,df=s.def;const mine=()=>orders.find(o=>o.you&&o.s===s.i&&o.st!=='done');
  const acts=[{l:()=>{const m=mine();return m?(m.st==='ready'?'🍽 取餐 #'+m.n:'製作中 #'+m.n+'…'):(df.k==='tea'?'點餐：全糖':'點餐 NT$'+df.p);},f:()=>{const m=mine();if(m){if(m.st==='ready')pickup(m);else toast('還在製作中，請稍候');}else orderFood(s,df.k==='tea'?'全糖':'');}}];
  if(df.k==='tea')acts.push({l:'點餐：半糖少冰',f:()=>{if(!mine())orderFood(s,'半糖少冰');}},{l:'點餐：無糖去冰',f:()=>{if(!mine())orderFood(s,'無糖去冰');}});
  acts.push({l:'鏡頭靠近',f:()=>{const w=s.g.localToWorld(V(0,3,9));const t=s.g.localToWorld(V(0,2,0));flyTo([w.x,w.y,w.z],[t.x,t.y,t.z],1);}});
  return {title:df.e+' '+df.n,sub:df.f+' · NT$'+df.p,quote:pickR(['招牌必點：'+df.f+'！','台灣小吃，一吃就愛上。']),rows:()=>{const m=mine();return [['狀態',s.cur?'製作中 #'+s.cur.n:'等待點餐'],['排隊',s.queue.length+' 份'],['你的餐點',m?(m.st==='ready'?'✅ 可取餐 #'+m.n:'⏳ #'+m.n):'—'],['今日售出',s.served+' 份'],['錢包','NT$'+fun.wallet]];},acts};}
 if(k==='callboard')return {title:'取餐叫號看板',sub:'號碼出現在「請取餐」就可以去攤位取餐',rows:()=>{const my=orders.filter(o=>o.you&&o.st!=='done');return my.length?my.map(o=>['#'+o.n+' '+STALLS[o.s].f,o.st==='ready'?'請取餐':'製作中']):[['你的餐點','尚未點餐']];},
  acts:[{l:'取所有完成的餐點',f:()=>{const r=orders.filter(o=>o.you&&o.st==='ready');if(!r.length)toast('目前沒有可取的餐點');r.forEach(pickup);}}]};
 if(k==='vending')return {title:'自動販賣機',sub:'每瓶 NT$25',rows:()=>[['錢包','NT$'+fun.wallet]],acts:[['可樂',0xe74c3c],['綠茶',0x2ecc71],['礦泉水',0x3498db],['咖啡',0x8e5b2b]].map(([n,c])=>({l:'🥤 '+n,f:()=>buyDrink(n,c)}))};
 if(k==='dish'){const t=d.t;if(!t.dish)return null;return {title:'你的 '+t.dish.name,sub:'用餐區 · 剛出爐',rows:()=>[['狀態',!t.dish?'已吃完':t.dish.eat>=0?'享用中…':'等你開動']],acts:[{l:'😋 開動！',f:()=>eatDish(t)}]};}
 if(k==='claw'){const c=d.c;const play=c.ph==='play';return {title:'夾娃娃機 '+(c.i+1)+' 號',sub:'每次 2 代幣 · 夾中送 5 張彩票',rows:()=>[['狀態',{idle:'待機',play:'遊戲中 '+Math.ceil(c.t)+' 秒',down:'夾子下降',grab:'夾取中',up:'上升中',home:'移到出口',rel:'放開'}[c.ph]],['夾中次數',c.wins+' 次'],['代幣',fun.tokens+' 枚']],
  acts:c.ph==='idle'?[{l:'投幣開始（2 代幣）',f:()=>clawPlay(c)}]:[{l:'◀',f:()=>clawMove(c,-0.3,0)},{l:'▶',f:()=>clawMove(c,0.3,0)},{l:'▲ 往內',f:()=>clawMove(c,0,-0.3)},{l:'▼ 往外',f:()=>clawMove(c,0,0.3)},{l:'⬇ 抓！',f:()=>clawDrop(c)}]};}
 if(k==='bball'){const b=d.b;return {title:'投籃機 '+(b.i+1)+' 號',sub:'20 秒投籃 · 最後 5 秒每球 3 分',rows:()=>[['得分',b.score+' 分'],['剩餘時間',b.t<0?'—':Math.ceil(b.t)+' 秒'],['最高分',b.hi+' 分'],['代幣',fun.tokens+' 枚']],acts:[{l:()=>b.t>=0?'🏀 投籃！':'投幣開始（2 代幣）',f:()=>bbPlay(b)}]};}
 if(k==='molegame'||k==='mole')return {title:'打地鼠',sub:'地鼠冒出來就點牠！一隻 1 張彩票',rows:()=>[['得分',moleS.score],['剩餘時間',moleS.t<0?'—':Math.ceil(moleS.t)+' 秒'],['最高分',moleS.hi],['代幣',fun.tokens+' 枚']],acts:[{l:()=>moleS.t>=0?'遊戲中…':'投幣開始（2 代幣）',f:molePlay}]};
 if(k==='merry')return {title:'旋轉木馬',sub:'8 匹木馬，音樂盒伴奏',rows:()=>[['狀態',merryS.on?'運轉中':'停止'],['今日搭乘',merryS.rides+120+' 人次']],acts:[{l:()=>funRide==='merry'?'下馬':'搭乘（1 代幣）',f:merryRide},{l:()=>merryS.on?'停止':'啟動',f:()=>{merryS.on=!merryS.on;}}]};
 if(k==='bumper')return {title:'碰碰車',sub:'6 台碰碰車 · 每場 40 秒',rows:()=>[['狀態',bump.on?'你在場上，剩 '+Math.ceil(bump.t)+' 秒':'開放中'],['碰撞次數',bump.hits],['操作','WASD／方向鍵／搖桿']],acts:[{l:()=>bump.on?'離開碰碰車':'加入（2 代幣）',f:joinBump}]};
 if(k==='piano')return {title:'鋼琴地板',sub:'點琴鍵就會發出聲音（需開啟音效）',rows:()=>[['正在演奏',pianoS.song?'自動演奏中':'自由彈奏'],['你彈了',pianoS.plays+' 個音']],acts:[{l:'🎵 小星星',f:()=>playSong('star')},{l:'🎵 歡樂頌',f:()=>playSong('joy')},{l:'🎵 生日快樂',f:()=>playSong('bday')},{l:'停止',f:()=>playSong(null)}]};
 if(k==='mtrain')return {title:'小火車',sub:'繞著遊樂區一圈約 50 秒',rows:()=>[['狀態',mtrain.on?'行駛中':'停車'],['今日搭乘',mtrain.rides+86+' 人次']],acts:[{l:()=>funRide==='train'?'下車':'搭乘（1 代幣）',f:trainRide},{l:()=>mtrain.on?'停車':'開車',f:()=>{mtrain.on=!mtrain.on;}}]};
 if(k==='tokenm')return {title:'代幣機',sub:'NT$100 兌換 10 枚代幣',rows:()=>[['錢包','NT$'+fun.wallet],['代幣',fun.tokens+' 枚']],acts:[{l:'💰 兌換 10 枚',f:buyTokens}]};
 if(k==='prizec')return {title:'獎品兌換櫃台',sub:'用彩票換獎品',rows:()=>[['你的彩票',fun.tickets+' 張']].concat(PRIZES.map(p=>[p.e+' '+p.n,p.c+' 張'])),acts:PRIZES.map(p=>({l:'換 '+p.n,f:()=>redeem(p)}))};
 return null;}

/* --- 樂園分頁 --- */
let funSig='';
function renderFun(force){const my=orders.filter(o=>o.you&&o.st!=='done');const sig=JSON.stringify([(fun.gold||[]).length,fun.wallet,fun.tokens,fun.tickets,fun.stamps,fun.prizes.length,my.map(o=>o.n+o.st)]);if(!force&&sig===funSig)return;funSig=sig;
 $('#funBox').innerHTML='<div class="wal"><div><b>$'+fun.wallet+'</b><span>錢包</span></div><div><b>'+fun.tokens+'</b><span>代幣</span></div><div><b>'+fun.tickets+'</b><span>彩票</span></div></div>'+
 '<h4>美食集點卡（5 章送 10 代幣・8 章送 20 代幣）</h4><div class="stamps">'+STALLS.map((s,i)=>'<span class="'+(fun.stamps.includes(i)?'on':'')+'" title="'+esc(s.n)+'">'+s.e+'</span>').join('')+'</div>'+
 '<h4>我的餐點</h4>'+(my.length?'<ul>'+my.map(o=>'<li><span>#'+o.n+' '+esc(STALLS[o.s].f)+'</span>'+(o.st==='ready'?'<button class="mini" data-pick="'+o.n+'">取餐</button>':'<span>'+(o.st==='cook'?'製作中…':'排隊中')+'</span>')+'</li>').join('')+'</ul>':'<div class="pz">還沒點餐，到美食區點一份吧！</div>')+
 '<h4>⭐ 黃金小飛機 '+(fun.gold||[]).length+' / 12</h4><div class="pz">機場各處藏了 12 架，按工具列「⭐ 尋寶」看提示，全部找到送 30 代幣。</div><h4>我的獎品</h4><div class="pz">'+(fun.prizes.length?esc(fun.prizes.join('、')):'尚無，玩遊戲賺彩票來兌換！')+'</div>'+
 '<h4>快速前往</h4><div class="fb"><button class="mini" data-go="food">🍜 美食區</button><button class="mini" data-go="games">🎮 遊戲區</button><button class="mini" data-go="claw">🧸 夾娃娃</button><button class="mini" data-go="bball">🏀 投籃機</button>'+
 '<button class="mini" data-go="mole">🔨 打地鼠</button><button class="mini" data-go="piano">🎹 鋼琴地板</button><button class="mini" data-go="merry">🎠 旋轉木馬</button><button class="mini" data-go="bump">🚗 碰碰車</button>'+
 '<button class="mini" data-f="tok">💰 兌換 10 代幣</button><button class="mini" data-f="reset">↺ 重置錢包</button></div>';}
$('#funBox').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;blip(880);
 if(b.dataset.pick){const o=orders.find(x=>x.n===+b.dataset.pick);if(o&&o.st==='ready')pickup(o);}
 else if(b.dataset.go){const v=b.dataset.go;stopFun();stopTour();setRoof(true);flyTo(...VIEWS[v],1.4);
  const card={claw:{kind:'claw',c:claws[0]},bball:{kind:'bball',b:bballs[0]},mole:{kind:'molegame'},piano:{kind:'piano'},merry:{kind:'merry'},bump:{kind:'bumper'}}[v];if(card)showInfo(infoFor(card));}
 else if(b.dataset.f==='tok')buyTokens();
 else if(b.dataset.f==='reset'){Object.assign(fun,{wallet:500,tokens:20,tickets:0,stamps:[],prizes:[],meals:0,games:0,fiveStamp:0,allStamp:0});saveFun();toast('錢包已重置：NT$500、代幣 20 枚');}
 renderFun(true);});
renderFun(true);
TOUR.splice(TOUR.length-1,0,{t:'天空廣場：美食與遊樂',v:VIEWS.plaza,s:'捷運站北邊的天空廣場，左邊是台灣美食街，有牛肉麵、小籠包、珍珠奶茶、芒果冰等八個攤位；右邊是遊樂區，有夾娃娃機、投籃機、打地鼠、旋轉木馬、碰碰車、鋼琴地板和小火車。',f:()=>playSong('star')});

function onPick8(d){if(d.kind==='mole')whack(d.i);else if(d.kind==='piano')pressKey(d.n,true);else if(d.kind==='bball'&&d.b.t>=0)shoot(d.b);}
/* --- 每幀更新 --- */
let npcT=3,accF8=0;
function update8(dt){
 bulbM.color.setHex(night?0xffe2a0:0xf3e6c4);neonM.color.setHex((simT%2)<1.8?0xff4fd8:0x7a2468);
 // 美食：點餐與烹調
 npcT-=dt;if(npcT<=0&&started){npcT=rnd(4,8);npcOrder();}
 stalls.forEach(s=>{const P=s.P;
  if(!s.cur&&s.queue.length){s.cur=s.queue.shift();s.cur.st='cook';s.ck=0;callTex.redraw();}
  if(s.cur){s.ck+=dt;const k=Math.min(1,s.ck/s.def.dur);s.chef.armR.rotation.z=-(0.5+Math.sin(simT*9)*0.4);s.chef.armL.rotation.z=0.3+Math.sin(simT*7)*0.2;
   if(P.e&&Math.random()<dt*30){s.g.localToWorld(tmpW.set(P.e[0]+rnd(-.3,.3),P.e[1],P.e[2]+rnd(-.3,.3)));if(P.under)flame8.emit(tmpW.x,tmpW.y,tmpW.z,rnd(-.3,.3),rnd(1,2),rnd(-.3,.3),0.4);else steam8.emit(tmpW.x,tmpW.y,tmpW.z,rnd(-.2,.2),rnd(0.6,1.2),rnd(-.2,.2),1.6);}
   if(P.fire&&!P.under&&Math.random()<dt*14){s.g.localToWorld(tmpW.set(P.e[0]+rnd(-.5,.5),P.e[1],P.e[2]+rnd(-.3,.3)));spark8.emit(tmpW.x,tmpW.y,tmpW.z,rnd(-.4,.4),rnd(0.8,1.6),rnd(-.4,.4),0.35);}
   if(P.shaker){P.shaker.position.y=1.6+Math.abs(Math.sin(simT*14))*0.25;P.shaker.rotation.z=Math.sin(simT*14)*0.3;}
   if(P.lid)P.lid.position.y=2.1+(k>0.85?(k-0.85)/0.15*0.6:0);
   if(P.blade)P.blade.rotation.y+=dt*20;if(P.mound)P.mound.scale.setScalar(0.2+0.8*k);
   if(P.pan)P.pan.material=M(k>0.5?0xe1c16e:0xfaf3dd);
   if(s.ck>=s.def.dur){const o=s.cur;s.cur=null;o.st='ready';o.rt=o.you?999:rnd(4,8);s.chef.armR.rotation.z=s.chef.armL.rotation.z=0;callTex.redraw();
    if(o.you){chimeSeq(['E5','C5'],0.4,'4n');toast('🔔 '+o.n+' 號，'+s.def.f+' 好了！點攤位或樂園分頁的「取餐」');sayV('來賓 '+o.n+' 號，您的'+s.def.f+'好了，請到'+s.def.n+'取餐。',{gender:'female'});}else s.served++;}}
  else{if(P.lid)P.lid.position.y=2.1;if(P.mound)P.mound.scale.setScalar(Math.max(0.2,P.mound.scale.x-dt*0.3));if(P.shaker){P.shaker.position.y=1.6;P.shaker.rotation.z=0;}if(P.pan&&P.pan.material!==M(0xfaf3dd))P.pan.material=M(0xfaf3dd);
   if(P.e&&Math.random()<dt*3){s.g.localToWorld(tmpW.set(P.e[0],P.e[1],P.e[2]));if(!P.under)steam8.emit(tmpW.x,tmpW.y,tmpW.z,rnd(-.1,.1),rnd(0.4,0.8),rnd(-.1,.1),1.2);}}});
 for(let i=orders.length-1;i>=0;i--){const o=orders[i];if(o.st==='ready'&&!o.you){o.rt-=dt;if(o.rt<=0){o.st='done';callTex.redraw();}}if(o.st==='done'&&orders.length>40)orders.splice(i,1);}
 tables.forEach(t=>{const d=t.dish;if(!d)return;d.t-=dt;if(d.eat>=0){d.eat+=dt;const top=d.g.userData.top;if(top)top.scale.setScalar(Math.max(0.05,1-d.eat/4));}
  if(d.eat>4.2||d.t<=0){scene.remove(d.g);const ix=pickables.indexOf(d.g);if(ix>=0)pickables.splice(ix,1);t.dish=null;if(d.eat>4.2)toast('吃飽了！'+d.name+' 一掃而空 😋');}});
 if(canT>0){canT-=dt;can.position.y=Math.max(0.55,2.4-(1.6-canT)*5);if(canT<=0)can.visible=false;}
 steam8.step(dt,-0.5);flame8.step(dt,-2);spark8.step(dt,6);
 // 遊戲
 claws.forEach(c=>clawStep(c,dt));bballs.forEach(b=>bbStep(b,dt));
 if(moleS.t>=0){const pt=Math.ceil(moleS.t);moleS.t-=dt;if(Math.ceil(moleS.t)!==pt)moleSB.redraw();moleS.next-=dt;
  if(moleS.next<=0){const idle=moles.filter(m=>m.tgt===0&&m.up<0.1);if(idle.length){const m=pickR(idle);m.tgt=1;m.tm=rnd(0.75,1.15);}moleS.next=rnd(0.4,0.8);}
  if(moleS.t<=0){moleS.t=-1;moles.forEach(m=>m.tgt=0);moleS.hi=Math.max(moleS.hi,moleS.score);moleSB.redraw();toast('⏱ 時間到！打到 '+moleS.score+' 隻地鼠');sayV('時間到，你打到了 '+moleS.score+' 隻地鼠！',{interrupt:true});addTickets(moleS.score);}}
 moles.forEach(m=>{if(m.tgt&&m.tm>0){m.tm-=dt;if(m.tm<=0)m.tgt=0;}m.up+=(m.tgt-m.up)*Math.min(1,dt*14);m.g.position.y=0.3+m.up*0.85;if(m.sq>0){m.sq-=dt;m.g.scale.set(1.15,0.7,1.15);}else m.g.scale.set(1,1,1);});
 // 旋轉木馬
 merryS.spin+=((merryS.on?0.45:0)-merryS.spin)*Math.min(1,dt*0.8);mRot.rotation.y+=merryS.spin*dt;horses.forEach(o=>o.h.position.y=2+Math.sin(simT*2+o.ph)*0.45*(merryS.spin/0.45));
 if(merryS.spin>0.3&&audio&&!muted&&(funRide==='merry'||camera.position.distanceTo(merry.position)<75)){merryS.acc+=dt;if(merryS.acc>0.3){merryS.acc=0;const n=MEL[merryS.mi++%MEL.length];if(n!=='-'){try{audio.chime.triggerAttackRelease(n,'8n');}catch(e){}}}}
 // 碰碰車
 {const C=bump.cars;
  C.forEach(c=>{if(c.npc){c.hd+=rnd(-1,1)*dt*1.2;c.v+=(3.2-c.v)*Math.min(1,dt);}
   else{const up=keys.KeyW||keys.ArrowUp,dn=keys.KeyS||keys.ArrowDown,lf=keys.KeyA||keys.ArrowLeft,rt=keys.KeyD||keys.ArrowRight;const thr=clamp((up?1:0)-(dn?1:0)-joy.y,-1,1),st=clamp((lf?1:0)-(rt?1:0)-joy.x,-1,1);
    c.v=clamp(c.v+thr*9*dt-c.v*dt*0.8,-3,7);c.hd+=st*clamp(c.v/3,-1,1)*2*dt;}
   c.x+=Math.cos(c.hd)*c.v*dt;c.z-=Math.sin(c.hd)*c.v*dt;
   if(Math.abs(c.x)>11.7){c.x=Math.sign(c.x)*11.7;c.hd=Math.PI-c.hd;if(!c.npc)c.v*=-0.4;}if(Math.abs(c.z)>7.7){c.z=Math.sign(c.z)*7.7;c.hd=-c.hd;if(!c.npc)c.v*=-0.4;}});
  for(let a=0;a<C.length;a++)for(let b=a+1;b<C.length;b++){const p=C[a],q=C[b],dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz);if(d<2.5&&d>0.001){const nx=dx/d,nz=dz/d,o=(2.5-d)/2;p.x-=nx*o;p.z-=nz*o;q.x+=nx*o;q.z+=nz*o;
   if(p.npc)p.hd=Math.atan2(nz,-nx);if(q.npc)q.hd=Math.atan2(-nz,nx);if(!p.npc||!q.npc){bump.hits++;if(!p.npc)p.v*=-0.5;if(!q.npc)q.v*=-0.5;}
   bc.localToWorld(tmpW.set(p.x+nx*1.25,0.7,p.z+nz*1.25));for(let k=0;k<10;k++)spark8.emit(tmpW.x,tmpW.y,tmpW.z,rnd(-3,3),rnd(1,3),rnd(-3,3),0.35);
   if(audio&&!muted&&camera.position.distanceTo(bc.position)<70){try{audio.syn.triggerAttackRelease(110+Math.random()*40,'32n');}catch(e){}}}}
  C.forEach(c=>{c.g.position.set(c.x,0,c.z);c.g.rotation.y=c.hd;c.tip.color.setHex(Math.random()<0.3?0xffe066:0x553300);});
  if(bump.on){bump.t-=dt;const p=C[0];bc.localToWorld(tmpW.set(p.x,0,p.z));const fx=Math.cos(p.hd),fz=-Math.sin(p.hd);
   camera.position.lerp(V(tmpW.x-fx*9,9,tmpW.z-fz*9),Math.min(1,dt*3));controls.target.lerp(V(tmpW.x+fx*4,0.8,tmpW.z+fz*4),Math.min(1,dt*4));if(bump.t<=0)endBump();}}
 // 鋼琴
 Object.values(pkeys).forEach(k=>{if(k.t>0){k.t-=dt;if(k.t<=0){k.m.emissive.setHex(0);k.b.position.y=k.y;}}});
 if(pianoS.song){pianoS.acc+=dt;if(pianoS.acc>0.4){pianoS.acc=0;const n=pianoS.song[pianoS.i++];if(n&&n!=='-')pressKey(n,false);if(pianoS.i>=pianoS.song.length)pianoS.song=null;}}
 else{pianoS.kid-=dt;if(pianoS.kid<=0){pianoS.kid=rnd(3,7);let j=Math.floor(rnd(0,10));for(let q=0;q<4;q++)setTimeout(()=>pressKey(WN[Math.min(14,j+q)],false),q*260);}}
 // 小火車
 if(mtrain.on)mtrain.u+=dt*0.12;mtrain.cars.forEach((c,i)=>{const u=mtrain.u-i*0.075,p=trackPt(u);c.position.set(p.x,0.12,p.z);c.rotation.y=Math.atan2(-TB*Math.cos(u),-TA*Math.sin(u));});
 if(mtrain.on&&Math.random()<dt*8){mtrain.cars[0].localToWorld(tmpW.set(1,2.4,0));steam8.emit(tmpW.x,tmpW.y,tmpW.z,rnd(-.3,.3),rnd(1,2),rnd(-.3,.3),1.8);}
 // 乘坐鏡頭
 if(funRide==='merry'){const h=horses[0].h;h.localToWorld(tmpW.set(-0.3,2.4,0));camera.position.lerp(tmpW,Math.min(1,dt*8));h.localToWorld(tmpW.set(6,1.4,0));controls.target.lerp(tmpW,Math.min(1,dt*8));}
 else if(funRide==='train'){const l=mtrain.cars[0];l.localToWorld(tmpW.set(-5.5,3.6,0));camera.position.lerp(tmpW,Math.min(1,dt*5));l.localToWorld(tmpW.set(8,1.2,0));controls.target.lerp(tmpW,Math.min(1,dt*5));}
 // 存檔與分頁
 if(funSaveT>0){funSaveT-=dt;if(funSaveT<=0){try{localStorage.setItem('airport3d.fun',JSON.stringify(fun));}catch(e){}}}
 accF8+=dt;if(accF8>0.5){accF8=0;if($('#p-fun').classList.contains('on'))renderFun();}
}

/* ========== v9：航空科學館、飛行體驗、塔式吊車工地、探空氣球、黃金小飛機尋寶、雨後彩虹 ========== */
Object.assign(VIEWS,{museum:[[240,52,92],[292,1,92]],site:[[236,72,146],[304,20,204]],engine:[[268,7,92],[276,2.5,100]],paint:[[290,9,70],[302,2,84]],sorter:[[268,9,66],[276,1,80]],quizk:[[306,5,100],[314,2,106]]});
Object.assign(EN,{museum:'Aviation Science Museum',wright:'Wright Flyer Replica',engine:'Jet Engine Cutaway',quiz:'Aviation Quiz Kiosk',paint:'Livery Paint Studio',sorter:'Baggage Sorting Challenge',cockpit:'Flight Simulator',crane:'Tower Crane',beam:'Steel Beam',balloon:'Weather Balloon',gold:'Golden Plane'});
ROLE_EN['導覽員']='Museum Guide';QUOTES['導覽員']=['萊特兄弟在 1903 年完成第一次動力飛行！','試試看噴射引擎的分解展示吧！','答對問答題可以拿彩票喔！'];
ROLE_EN['工人']='Construction Worker';QUOTES['工人']=['安全帽要戴好！','第二航廈預計明年完工。','吊車作業中，請勿靠近！'];
fun.gold=fun.gold||[];

/* --- 東側園區地面 --- */
{const g=add(new THREE.PlaneGeometry(100,212),M(0xcfd3cc,{roughness:.95}),290,0.04,146,scene,false);g.rotation.x=-Math.PI/2;
 const p=add(new THREE.PlaneGeometry(14,60),M(0xbdb3a0,{roughness:.95}),247,0.045,92,scene,false);p.rotation.x=-Math.PI/2;}

/* --- 航空科學館建築 --- */
const museum=new THREE.Group();scene.add(museum);
{const wm=M(0xeef1f4),fl=add(new THREE.PlaneGeometry(60,40),M(0xd6cfc2,{roughness:.6}),290,0.06,92,museum,false);fl.rotation.x=-Math.PI/2;
 box(0.6,13,40,wm,320,6.5,92,museum);[72,112].forEach(z=>box(60,13,0.6,wm,290,6.5,z,museum));
 box(0.3,13,40,glass,260,6.5,92,museum,false);for(let z=74;z<=110;z+=6)box(0.4,13,0.4,steel,260,6.5,z,museum);box(0.6,0.6,40,steel,260,13,92,museum);
 const rf=box(62,0.6,42,M(0xf0f2f4,{roughness:.5}),290,13.3,92,roof);for(let x=264;x<=316;x+=8)box(0.4,0.6,40,steel,x,12.7,92,roof,false);
 const st=canvasTex(1024,128,(c,w,h)=>{c.fillStyle='#14324a';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 64px '+FONT;c.textBaseline='middle';c.fillText('航空科學館',28,h/2+3);c.fillStyle='#fff';c.font='700 40px '+FONT;c.textAlign='right';c.fillText('AVIATION MUSEUM',w-28,h/2+5);});
 box(0.6,4,34,M(0x14324a),259.6,15.8,92,roof);screen(st,32,4,259.25,15.8,92,-Math.PI/2,roof);
 }
pick(museum,{kind:'museum'});
addAgent({role:'導覽員',static:true,x:264,z:92,ry:-Math.PI/2,shirt:0x14324a,pants:0x1b2838,cap:0x14324a});
for(let i=0;i<8;i++)addAgent({role:'旅客',zone:'museum',x:rnd(266,314),z:rnd(76,108),shirt:pickR(shirtC),bag:Math.random()<.3});

/* 萊特飛行者號（吊掛） */
const wright=new THREE.Group();wright.position.set(290,10,98);scene.add(wright);
{const cloth=M(0xf3e9d2,{roughness:.9}),wood=M(0x8d6e63);[0,1.8].forEach(y=>box(1.8,0.08,12.3,cloth,0,y,0,wright));
 for(let z=-5.5;z<=5.5;z+=2.2){[0.8,-0.8].forEach(x=>box(0.06,1.8,0.06,wood,x,0.9,z,wright,false));}
 box(0.8,0.06,3,cloth,3.6,0.9,0,wright);box(2.4,0.06,0.06,wood,2.4,0.9,0,wright,false);box(0.06,1.4,1,cloth,-3.4,0.9,0,wright);box(2.4,0.06,0.06,wood,-2.2,0.9,0,wright,false);
 wright.userData.props=[-1.6,1.6].map(z=>{const p=new THREE.Group();p.position.set(-1.2,0.9,z);wright.add(p);const b=box(0.06,2.2,0.18,wood,0,0,0,p,false);return p;});
 const pil=makePerson({shirt:0x2d3436,pants:0x2d3436});pil.g.scale.setScalar(1);pil.g.rotation.z=-Math.PI/2;pil.g.position.set(0.6,0.25,0);wright.add(pil.g);
 [-5,5].forEach(z=>cyl(0.02,0.02,3,steel,0,3.3,z,wright,4,false));add(new THREE.BoxGeometry(5,3,13),hitMat,0,0.9,0,wright,false);}
pick(wright,{kind:'wright'});let wrightSpin=false;

/* 噴射引擎剖面 */
const engine=new THREE.Group();engine.position.set(276,2.6,100);scene.add(engine);
box(9,0.4,2.4,M(0x2d3436),0,-2.3,0,engine);[-3,3].forEach(x=>box(0.3,2,0.3,steel,x,-1.2,0,engine,false));
const esg=new THREE.CylinderGeometry(1.9,1.6,8.4,28,1,true,0,Math.PI*1.25);esg.rotateY(-202.5*Math.PI/180+0.5);esg.rotateZ(Math.PI/2);const engShell=new THREE.Mesh(esg,new THREE.MeshStandardMaterial({color:0xc7cdd3,metalness:.7,roughness:.3,side:THREE.DoubleSide}));engine.add(engShell);
const engStages=[];function stage(name,x,col){const g=new THREE.Group();g.position.x=x;engine.add(g);const m=new THREE.MeshStandardMaterial({color:col,metalness:.6,roughness:.35,emissive:0x000000});const s={g,m,base:x,name};engStages.push(s);return s;}
{const f=stage('進氣風扇',-3.4,0x95a5a6);const hub=add(new THREE.ConeGeometry(0.5,0.9,16),f.m,-0.3,0,0,f.g);hub.rotation.z=Math.PI/2;
 for(let k=0;k<16;k++){const b=new THREE.Mesh(new THREE.BoxGeometry(0.08,1.45,0.32),f.m);b.geometry.translate(0,0.85,0);b.rotation.x=k/16*Math.PI*2;b.rotation.y=0.35;f.g.add(b);}f.spin=true;
 const c=stage('壓縮機',-1.6,0x74b9ff);for(let i=0;i<4;i++){const d=cyl(1.1-i*0.12,1.1-i*0.12,0.16,c.m,i*0.45,0,0,c.g,18);d.rotation.z=Math.PI/2;}c.spin=true;
 const b=stage('燃燒室',0.6,0xe17055);const ring=cyl(0.85,0.85,1.2,b.m,0,0,0,b.g,18);ring.rotation.z=Math.PI/2;b.glow=true;
 const t=stage('渦輪',1.9,0xfdcb6e);for(let i=0;i<2;i++){const d=cyl(0.8,0.8,0.18,t.m,i*0.4,0,0,t.g,18);d.rotation.z=Math.PI/2;}t.spin=true;
 const n=stage('尾噴口',3.4,0x636e72);const cone=add(new THREE.ConeGeometry(0.45,1.4,14),n.m,0.2,0,0,n.g);cone.rotation.z=-Math.PI/2;}
{const sg=canvasTex(512,96,(c,w,h)=>{c.fillStyle='#14324a';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 40px '+FONT;c.textBaseline='middle';c.fillText('渦輪扇引擎剖面 TURBOFAN',16,h/2+2);});box(5,1,0.15,M(0x14324a),0,-1.6,-2.15,engine,false);screen(sg,4.8,0.9,0,-1.6,-2.23,Math.PI,engine);}
add(new THREE.BoxGeometry(10,5,4),hitMat,0,-0.5,0,engine,false);pick(engine,{kind:'engine'});
const engS={on:true,spin:0,ex:0,exT:0,tour:false};
const ENG_TXT=['第一步，進氣：前方的大風扇把空氣吸進來，大部分空氣從外側繞過，提供主要的推力。','第二步，壓縮：一級一級的壓縮機葉片，把空氣擠壓到原本的三十倍以上。','第三步，燃燒：燃料噴進高壓空氣裡點火，溫度超過攝氏一千五百度。','第四步，排氣：高溫氣體推動渦輪，再從尾噴口高速噴出，產生向前的推力。'];
async function engineTour(){if(engS.tour)return;engS.tour=true;engS.exT=1;const groups=[[0],[1],[2],[3,4]];
 for(let i=0;i<4;i++){if(!engS.tour)break;engStages.forEach((s,k)=>s.m.emissive.setHex(groups[i].includes(k)?0x3a6ea5:0));toast('🔧 '+ENG_TXT[i].split('：')[0]);await speakOrWait(ENG_TXT[i]);}
 engStages.forEach(s=>s.m.emissive.setHex(0));engS.tour=false;}

/* 航空知識問答機 */
const QZ=[['跑道編號「09」代表什麼？',['跑道方向約 090 度','第 9 條跑道','跑道長 9 公里','9 號登機門'],'跑道編號是磁方位除以 10，09 代表朝東約 90 度。'],
 ['隨身行李中的液體，每瓶上限是多少？',['100 毫升','500 毫升','1 公升','沒有限制'],'每瓶不超過 100 毫升，並裝在約 1 公升的透明夾鏈袋。'],
 ['行動電源可以放在託運行李嗎？',['不行，只能隨身帶','可以','只有小的可以','看心情'],'鋰電池有起火風險，只能隨身攜帶。'],
 ['飛機通常順風還是逆風起飛？',['逆風','順風','側風','沒差別'],'逆風起飛可以用較短的距離得到足夠升力。'],
 ['ILS 是什麼？',['儀器降落系統','國際行李系統','機上娛樂系統','免稅商店'],'ILS 用無線電波束引導飛機對準跑道與下滑角度。'],
 ['噴射引擎的四個步驟順序是？',['進氣、壓縮、燃燒、排氣','燃燒、進氣、排氣、壓縮','壓縮、進氣、排氣、燃燒','排氣、燃燒、壓縮、進氣'],'記住口訣：吸、壓、燃、排。'],
 ['為什麼起飛前要幫機翼除冰？',['冰霜會降低升力','讓飛機比較好看','清潔機翼','降低溫度'],'薄薄一層霜就會破壞機翼上的氣流，讓升力下降。'],
 ['萊特兄弟第一次動力飛行是哪一年？',['1903 年','1853 年','1927 年','1969 年'],'1903 年 12 月 17 日，飛行 12 秒、約 37 公尺。'],
 ['FOD 指的是什麼？',['跑道上的外來異物','航班延誤','飛機零件型號','機上餐點'],'FOD 可能被吸進引擎，所以要定期巡檢跑道。'],
 ['PAPI 燈號告訴飛行員什麼？',['下滑角是否正確','跑道長度','風向','油量'],'兩白兩紅代表角度剛好。'],
 ['機場消防車要在多久內抵達跑道任何位置？',['3 分鐘','10 分鐘','30 分鐘','1 小時'],'這是國際民航組織的建議標準。'],
 ['塔台管制員主要用什麼指揮飛機？',['無線電','手機簡訊','旗子','擴音喇叭'],'塔台和機師用無線電通話，並且要複誦指令。']];
const quiz={on:false,list:[],i:0,score:0,ans:null,opts:[],ok:0,hi:0};
const qTex=canvasTex(512,384,(c,w,h)=>{c.fillStyle='#0d1b24';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 30px '+FONT;c.fillText('✈ 航空知識王',18,42);
 if(!quiz.on){c.fillStyle='#f4f6f8';c.font='700 26px '+FONT;c.fillText(quiz.list.length?'挑戰結束！答對 '+quiz.score+' / 5':'答對一題得 2 張彩票',18,110);c.fillStyle='#5fd3ff';c.fillText('點我開始挑戰',18,170);return;}
 const q=quiz.list[quiz.i];c.fillStyle='#a9b4bf';c.font='500 20px '+FONT;c.fillText('第 '+(quiz.i+1)+' / 5 題　得分 '+quiz.score,18,76);c.fillStyle='#f4f6f8';c.font='700 24px '+FONT;
 const t=q[0];c.fillText(t.slice(0,18),18,118);if(t.length>18)c.fillText(t.slice(18),18,150);
 quiz.opts.forEach((o,k)=>{const sel=quiz.ans!=null;c.fillStyle=sel?(k===quiz.ok?'#3ddc84':k===quiz.ans?'#ff6f59':'#33414d'):'#1f3442';c.fillRect(18,176+k*48,w-36,40);c.fillStyle='#fff';c.font='700 22px '+FONT;c.fillText('ABCD'[k]+'. '+o,30,204+k*48);});});
const qk=new THREE.Group();qk.position.set(314,0,106);qk.rotation.y=-Math.PI/2;scene.add(qk);
box(2.6,1,1.2,M(0x14324a),0,0.5,0,qk);box(2.6,3.4,0.4,M(0x14324a),0,2.7,-0.5,qk);screen(qTex,2.3,1.72,0,2.9,-0.28,0,qk);
add(new THREE.BoxGeometry(3,4.6,2),hitMat,0,2.2,0,qk,false);pick(qk,{kind:'quiz'});
function quizStart(){quiz.list=QZ.slice().sort(()=>Math.random()-.5).slice(0,5);quiz.on=true;quiz.i=0;quiz.score=0;quizShow();}
function quizShow(){const q=quiz.list[quiz.i];const idx=[0,1,2,3].sort(()=>Math.random()-.5);quiz.opts=idx.map(k=>q[1][k]);quiz.ok=idx.indexOf(0);quiz.ans=null;qTex.redraw();
 sayV('第 '+(quiz.i+1)+' 題，'+q[0]+'，A，'+quiz.opts[0]+'；B，'+quiz.opts[1]+'；C，'+quiz.opts[2]+'；D，'+quiz.opts[3]+'。',{interrupt:true,gender:'female'});}
function quizAnswer(k){if(!quiz.on||quiz.ans!=null)return;quiz.ans=k;const q=quiz.list[quiz.i],ok=k===quiz.ok;if(ok){quiz.score++;chimeSeq(['C5','E5','G5'],0.1,'16n');}else beepS(false);qTex.redraw();
 toast((ok?'⭕ 答對了！':'❌ 答錯了，正確答案是 '+'ABCD'[quiz.ok]+'。')+q[2]);sayV((ok?'答對了！':'答錯了，正確答案是 '+quiz.opts[quiz.ok]+'。')+q[2],{interrupt:true});
 setTimeout(()=>{if(!quiz.on)return;if(quiz.i<4){quiz.i++;quizShow();}else{quiz.on=false;quiz.hi=Math.max(quiz.hi,quiz.score);qTex.redraw();addTickets(quiz.score*2);if(quiz.score===5)confetti();
  sayV('挑戰結束，你答對了 '+quiz.score+' 題！'+(quiz.score===5?'太厲害了，你是航空知識王！':''),{interrupt:true});}},3800);}

/* 飛機彩繪工坊 */
const paintG=new THREE.Group();paintG.position.set(302,0,84);scene.add(paintG);
const ptable=new THREE.Group();paintG.add(ptable);cyl(8.6,8.8,0.5,M(0x2d3436),0,0.25,0,paintG,40);cyl(8.3,8.3,0.1,M(0xdfe6e9),0,0.52,0,ptable,40);
const pplane=makePlane(0x123457,0x654322,0.42);scene.remove(pplane);pplane.position.y=0.55;ptable.add(pplane);
const pBody=new THREE.MeshStandardMaterial({color:0xf6f8fa,metalness:.25,roughness:.38}),pStripe=M(0x123457),pTail=M(0x654322);
pplane.traverse(o=>{if(o.isMesh&&o.material===M(0xf6f8fa,{metalness:.25,roughness:.38}))o.material=pBody;});
{const s=canvasTex(512,96,(c,w,h)=>{c.fillStyle='#8e44ad';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 42px '+FONT;c.textBaseline='middle';c.fillText('🎨 飛機彩繪工坊 PAINT',16,h/2+2);});box(6,1.2,0.2,M(0x8e44ad),0,5.6,-8.6,paintG);screen(s,5.8,1.1,0,5.6,-8.48,0,paintG);cyl(0.1,0.1,5,steel,0,2.5,-8.6,paintG,6);}
add(new THREE.CylinderGeometry(8.8,8.8,8,16),hitMat,0,4,0,paintG,false);pick(paintG,{kind:'paint'});
const LIVERY=[{n:'福爾摩沙綠',b:0xf6f8fa,s:0x0a7d6b,t:0x0a7d6b},{n:'藍鵲藍',b:0xf6f8fa,s:0x1e4fd8,t:0x1e4fd8},{n:'夕陽橘',b:0xfff4e6,s:0xff7a1a,t:0xd63031},{n:'櫻花粉',b:0xfff0f6,s:0xff6b9d,t:0xe84393},{n:'太空黑金',b:0x1b1f24,s:0xd4af37,t:0xd4af37},{n:'台灣藍鵲彩',b:0xf6f8fa,s:0x0984e3,t:0xfdcb6e}];
let liv=0;function paintPlane(i){liv=(i+LIVERY.length)%LIVERY.length;const L=LIVERY[liv];pBody.color.setHex(L.b);pStripe.color.setHex(L.s);pTail.color.setHex(L.t);chimeSeq(['E5','A5'],0.1,'16n');toast('🎨 套用彩繪：'+L.n);}
function paintRandom(){const r=()=>new THREE.Color().setHSL(Math.random(),rnd(.5,.9),rnd(.35,.6)).getHex();pBody.color.setHex(Math.random()<.6?0xf6f8fa:r());pStripe.color.setHex(r());pTail.color.setHex(r());liv=-1;chimeSeq(['G5','C6'],0.1,'16n');toast('🎨 隨機配色！');}
let moverMats=null;function paintMover(){if(!moverMats){moverMats={};mover.traverse(o=>{if(!o.isMesh||!o.material||!o.material.color)return;const h=o.material.color.getHex();const key=h===0xf6f8fa?'b':h===0x0a7d6b?'s':h===0xd94a2b?'t':null;if(!key)return;if(!moverMats[key])moverMats[key]=o.material.clone();o.material=moverMats[key];});}
 if(moverMats.b)moverMats.b.color.copy(pBody.color);if(moverMats.s)moverMats.s.color.copy(pStripe.color);if(moverMats.t)moverMats.t.color.copy(pTail.color);
 toast('✈ 已把彩繪套用到 FA 288！');sayV('已經把你設計的彩繪套用到 FA 288，等它降落時抬頭看看吧！',{interrupt:true});}

/* 行李分揀挑戰 */
const sorter=new THREE.Group();sorter.position.set(266,0,80);scene.add(sorter);
const LANES=[{z:-4.5,c:0xe74c3c,n:'東京',e:'🔴'},{z:0,c:0x3498db,n:'新加坡',e:'🔵'},{z:4.5,c:0x2ecc71,n:'洛杉磯',e:'🟢'}];
{const bt=stripeTex('#22272d','#3b434c');bt.t.repeat.set(12,1);const bm=new THREE.MeshStandardMaterial({map:bt.t});sorter.userData.bt=bt;
 box(12,0.8,1.4,M(0x5a6570),6,0.4,0,sorter);box(12,0.06,1.2,bm,6,0.83,0,sorter,false);
 LANES.forEach(l=>{const len=Math.hypot(5,l.z),a=Math.atan2(-l.z,5);const r=box(len,0.7,1.2,M(0x5a6570),12+2.5,0.35,l.z/2,sorter);r.rotation.y=a;
  const cart=new THREE.Group();cart.position.set(18.6,0,l.z);sorter.add(cart);box(2.4,0.2,2,M(0x7f8c8d),0,0.5,0,cart);box(2.4,1,0.08,M(l.c),0,1.1,1,cart,false);box(2.4,1,0.08,M(l.c),0,1.1,-1,cart,false);box(0.08,1,2,M(l.c),1.2,1.1,0,cart,false);
  [[1,0.8],[1,-0.8],[-1,0.8],[-1,-0.8]].forEach(([x,z])=>{const w=cyl(0.25,0.25,0.15,M(0x111111),x,0.25,z,cart,8,false);w.rotation.x=Math.PI/2;});
  const s=canvasTex(256,96,(c,w,h)=>{c.fillStyle='#'+new THREE.Color(l.c).getHexString();c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='900 46px '+FONT;c.textBaseline='middle';c.fillText(l.n,16,h/2+3);});screen(s,1.8,0.68,0,2.2,-1.05,Math.PI,cart);l.cart=cart;});}
const divArm=new THREE.Group();divArm.position.set(12,1.0,0);sorter.add(divArm);box(0.4,0.6,0.4,M(0xf1c40f),0,0,0,divArm);{const a=box(2.4,0.18,0.18,M(0xf1c40f),1.2,0,0,divArm,false);}
const sortS={t:-1,score:0,miss:0,lane:1,next:0,bags:[],hi:0};
const sScreen=canvasTex(256,128,(c,w,h)=>{c.fillStyle='#07090c';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 24px '+FONT;c.fillText('行李分揀 SORTING',12,30);c.fillStyle='#3ddc84';c.font='900 40px '+FONT;c.fillText('✔ '+sortS.score,12,80);c.fillStyle='#ff6f59';c.fillText('✖ '+sortS.miss,130,80);c.fillStyle='#a9b4bf';c.font='500 20px '+FONT;c.fillText(sortS.t<0?'按 1/2/3 切換軌道':'剩 '+Math.ceil(sortS.t)+' 秒',12,116);});
sScreen.redraw();
box(2.8,1.5,0.2,M(0x111111),3,2.4,-1.4,sorter);screen(sScreen,2.6,1.3,3,2.4,-1.28,0,sorter);cyl(0.08,0.08,1.6,steel,3,0.8,-1.4,sorter,6,false);
for(let k=0;k<6;k++){const g=new THREE.Group();g.visible=false;sorter.add(g);add(new THREE.BoxGeometry(0.9,0.55,0.6),M(pickR(bagColors)),0,0.28,0,g);const tm=new THREE.MeshBasicMaterial({color:0xffffff});box(0.08,0.3,0.26,tm,0.48,0.35,0,g,false);sortS.bags.push({g,tm,ph:'off',x:0,lane:0,from:0,dest:0});}
add(new THREE.BoxGeometry(21,3,12),hitMat,10,1.2,0,sorter,false);pick(sorter,{kind:'sorter'});
function sortPlay(){if(sortS.t>=0)return;if(!spendTok(1))return;sortS.t=40;sortS.score=0;sortS.miss=0;sortS.next=0.5;sortS.bags.forEach(b=>{b.ph='off';b.g.visible=false;});sScreen.redraw();flyTo(...VIEWS.sorter,1.2);
 toast('🧳 看行李吊牌顏色，按「紅／藍／綠」或數字鍵 1 2 3 把轉轍器切到正確的車');sayV('行李分揀挑戰開始，看吊牌顏色，把行李送到正確的行李車。',{interrupt:true});}
function setLane(i){sortS.lane=i;blip(600+i*150);}

/* 駕駛艙模擬器 */
const sim=new THREE.Group();sim.position.set(314,0,94);sim.rotation.y=-Math.PI/2;scene.add(sim);
box(3.6,3.2,3,M(0x2c3e50),0,1.6,0,sim);{const s=canvasTex(256,128,(c,w,h)=>{const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#5fb3ff');g.addColorStop(.55,'#cfe8ff');g.addColorStop(.56,'#6f9258');g.addColorStop(1,'#3e5a2c');c.fillStyle=g;c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 22px '+FONT;c.fillText('FLIGHT SIM',10,26);c.strokeStyle='#ffd24a';c.lineWidth=3;c.beginPath();c.moveTo(w/2-40,h*0.55);c.lineTo(w/2+40,h*0.55);c.moveTo(w/2,h*0.45);c.lineTo(w/2,h*0.65);c.stroke();});screen(s,3,1.5,0,2.3,1.52,0,sim);}
box(3,0.2,0.5,M(0x111111),0,1.2,1.7,sim);add(new THREE.BoxGeometry(4,3.6,4),hitMat,0,1.7,0,sim,false);pick(sim,{kind:'cockpit'});

/* --- 飛行體驗 --- */
const flyP=makePlane(0xffd24a,0x14324a,0.55);flyP.visible=false;
const FRINGS=[[-60,25,-120],[120,40,-170],[270,60,-70],[250,75,130],[60,85,235],[-160,65,225],[-290,50,60],[-280,32,-110]];
const fRings=FRINGS.map((p,i)=>{const pr=i?FRINGS[i-1]:[-215,0,-120];const m=new THREE.MeshBasicMaterial({color:0x5fd3ff,transparent:true,opacity:.6,fog:false});
 const r=new THREE.Mesh(new THREE.TorusGeometry(8,0.6,8,40),m);r.position.set(p[0],p[1],p[2]);r.rotation.y=Math.atan2(p[0]-pr[0],p[2]-pr[2]);r.visible=false;scene.add(r);return {r,m};});
const flt={on:false,ph:'roll',x:-215,z:-120,alt:0,hd:0,pitch:0,roll:0,spd:0,cp:0,t:0,run:false,best:0,hint:0,done:0};try{flt.best=+localStorage.getItem('airport3d.flyBest')||0;}catch(e){}
function syncRings(){fRings.forEach((o,i)=>{o.r.visible=flt.on;if(i<flt.cp){o.m.color.setHex(0x3ddc84);o.m.opacity=.25;}else if(i===flt.cp){o.m.color.setHex(0xffd24a);o.m.opacity=1;}else{o.m.color.setHex(0x5fd3ff);o.m.opacity=.55;}});$('#flCp').textContent=flt.cp+'/'+FRINGS.length;}
function flyReset(){Object.assign(flt,{ph:'roll',x:-215,z:-120,alt:0,hd:0,pitch:0,roll:0,spd:0,cp:0,t:0,run:true,hint:0});syncRings();}
function flyStart(){stopTour();stopDrive();stopFun();stop9();exitScope();povAgent=null;riding=null;followOn=false;tween=null;controls.enabled=false;setRoof(true);$('#card').hidden=true;cardLive=null;
 if(misOn){misOn=false;renderMis();}flt.on=true;flyP.visible=true;$('#flyHud').hidden=false;$('#joy').hidden=false;$('#dash').style.visibility='hidden';$('#bFly').classList.add('on');$('#bFly').textContent='結束飛行';
 $('#flBest').textContent=flt.best?flt.best.toFixed(1):'--';flyReset();toast('✈ 飛行體驗：在 09 跑道加速，按 W／↑ 拉起，穿過 8 個光環再降落！');guideSay('飛行體驗開始，速度夠了就拉起機頭，依序穿過八個黃色光環，最後降落在跑道上。');}
function flyStop(){if(!flt.on)return;flt.on=false;flyP.visible=false;syncRings();$('#flyHud').hidden=true;$('#joy').hidden=true;$('#dash').style.visibility='';$('#bFly').classList.remove('on');$('#bFly').textContent='飛行體驗';
 controls.enabled=true;Object.keys(keys).forEach(k=>keys[k]=false);controls.target.set(flt.x,flt.alt,flt.z);}
$('#bFly').onclick=()=>{flt.on?flyStop():flyStart();blip(740);};$('#flExit').onclick=flyStop;$('#flReset').onclick=()=>{flyReset();blip(600);};

/* --- 建設工地與塔式吊車 --- */
const site=new THREE.Group();scene.add(site);
{const fs=stripeTex('#ff7a1a','#ffffff');fs.t.repeat.set(20,1);const fm=new THREE.MeshStandardMaterial({map:fs.t});
 [[295,160,86,0.3],[295,244,86,0.3]].forEach(([x,z,w,d])=>box(w,1.4,d,fm,x,0.7,z,site));[[252,202,0.3,84],[338,202,0.3,84]].forEach(([x,z,w,d])=>box(w,1.4,d,fm,x,0.7,z,site));
 const g=add(new THREE.PlaneGeometry(86,84),M(0xa1887f,{roughness:1}),295,0.045,202,site,false);g.rotation.x=-Math.PI/2;
 const cm=M(0xbdc3c7);[309,318,327].forEach(x=>[182,188,194].forEach(z=>box(0.6,12,0.6,cm,x,6,z,site)));[4,8].forEach(y=>box(20,0.35,14,cm,318,y,188,site));
 [[318,182],[318,194]].forEach(([x,z])=>box(20,0.4,0.4,cm,x,12,z,site));[[308,188],[328,188]].forEach(([x,z])=>box(0.4,0.4,14,cm,x,12,z,site));
 const s=canvasTex(512,128,(c,w,h)=>{c.fillStyle='#f1c40f';c.fillRect(0,0,w,h);c.fillStyle='#14110a';c.font='900 46px '+FONT;c.textBaseline='middle';c.fillText('🏗 第二航廈 施工中',16,44);c.font='700 28px '+FONT;c.fillText('TERMINAL 2 UNDER CONSTRUCTION',16,98);});
 box(10,2.5,0.2,M(0xf1c40f),266,3.6,160.3,site);screen(s,9.8,2.45,266,3.6,160.15,Math.PI,site);[262,270].forEach(x=>cyl(0.12,0.12,3,steel,x,1.5,160.3,site,6,false));
 for(let k=0;k<3;k++){const c=box(6,2.6,2.4,M(pickR([0x2e86de,0xe67e22,0x16a085])),262,1.3,230-k*3.2,site);}}
const CR={x:300,z:204,H:42};
const crane=new THREE.Group();crane.position.set(CR.x,0,CR.z);scene.add(crane);
{const ym=M(0xf1c40f);box(5,1.2,5,concrete,0,0.6,0,crane);[[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([a,b])=>box(0.25,CR.H,0.25,ym,a,CR.H/2+1,b,crane));
 for(let y=4;y<CR.H;y+=3){box(2.2,0.15,0.15,ym,0,y,1,crane,false);box(2.2,0.15,0.15,ym,0,y,-1,crane,false);box(0.15,0.15,2.2,ym,1,y,0,crane,false);box(0.15,0.15,2.2,ym,-1,y,0,crane,false);}}
const slew=new THREE.Group();slew.position.y=CR.H+1;crane.add(slew);
{const ym=M(0xf1c40f);box(2.6,0.8,2.6,ym,0,0,0,slew);const jg=new THREE.BoxGeometry(40,0.9,1);jg.translate(20,0,0);slew.add(new THREE.Mesh(jg,ym));
 for(let x=2;x<40;x+=2.5){const d=box(0.1,0.9,1.02,M(0xc9a400),x,0,0,slew,false);}
 const cj=new THREE.BoxGeometry(12,0.9,1);cj.translate(-6,0,0);slew.add(new THREE.Mesh(cj,ym));box(3,2.4,2,concrete,-10,-1,0,slew);
 box(0.6,6,0.6,ym,0,3.4,0,slew);box(2,1.8,1.8,M(0x2d3436),1.5,-1.4,1.4,slew);box(1.9,1,0.05,M(0x5fd3ff,{metalness:.6,roughness:.1}),1.5,-1.2,2.31,slew,false);
 const tie=new THREE.BufferGeometry().setFromPoints([V(40,0.4,0),V(0,6.4,0),V(-12,0.4,0)]);slew.add(new THREE.Line(tie,new THREE.LineBasicMaterial({color:0x7f8c8d})));
 const sg=canvasTex(256,64,(c,w,h)=>{c.fillStyle='#14324a';c.fillRect(0,0,w,h);c.fillStyle='#ffd24a';c.font='900 34px '+FONT;c.textBaseline='middle';c.fillText('FORMOSA',16,h/2+2);});
 const sp=new THREE.Mesh(new THREE.PlaneGeometry(9,2.2),new THREE.MeshBasicMaterial({map:sg.t,side:THREE.DoubleSide}));sp.position.set(-6,1.7,0);slew.add(sp);}
const trolley=new THREE.Group();slew.add(trolley);box(1.4,0.5,1.2,M(0x2d3436),0,-0.7,0,trolley,false);
const ccg=new THREE.CylinderGeometry(0.04,0.04,1,5);ccg.translate(0,-0.5,0);const crCable=new THREE.Mesh(ccg,M(0x333333));crCable.position.y=-0.9;trolley.add(crCable);
const hookG=new THREE.Group();trolley.add(hookG);box(0.8,0.7,0.5,M(0xe74c3c),0,0,0,hookG,false);{const hk=add(new THREE.TorusGeometry(0.28,0.07,6,12,Math.PI*1.4),M(0x95a5a6,{metalness:.8}),0,-0.55,0,hookG,false);hk.rotation.z=Math.PI*0.8;}
add(new THREE.BoxGeometry(4,CR.H+6,4),hitMat,0,CR.H/2,0,crane,false);pick(crane,{kind:'crane'});
const SPOTS=[[313,12.55,185],[323,12.55,185],[313,12.55,191],[323,12.55,191]];
const ghostM=new THREE.MeshBasicMaterial({color:0xffd24a,transparent:true,opacity:.35,depthWrite:false});
const ghosts=SPOTS.map(p=>{const g=box(8,0.5,0.6,ghostM,p[0],p[1],p[2],scene,false);return g;});
const beams=[0,1,2,3].map(k=>{const m=box(8,0.5,0.6,M(0xc0392b,{metalness:.5,roughness:.4}),280,0.3+k*0.55,222,scene);pick(m,{kind:'beam'});return {m,state:'stack',spot:-1,vy:0};});
const crn={th:0.9,r:24,L:16,tth:0.9,tr:24,tL:16,held:null,placed:0,ctrl:false,idle:0};
function hookPos(o){o=o||V(0,0,0);return o.set(CR.x+Math.cos(crn.th)*crn.r,CR.H+1-0.9-crn.L-0.35,CR.z-Math.sin(crn.th)*crn.r);}
function crMove(dth,dr,dL){crn.tth+=dth;crn.tr=clamp(crn.tr+dr,6,38);crn.tL=clamp(crn.tL+dL,2,41);crn.idle=0;blip(520);}
function crHook(){crn.idle=0;const h=hookPos(V(0,0,0));
 if(crn.held){const b=crn.held;let si=-1;SPOTS.forEach((p,i)=>{if(beams.some(x=>x.spot===i))return;if(Math.hypot(b.m.position.x-p[0],b.m.position.z-p[2])<2.6&&Math.abs(b.m.position.y-p[1])<2.2)si=i;});
  crn.held=null;if(si>=0){b.state='placed';b.spot=si;b.m.position.set(...SPOTS[si]);b.m.rotation.y=0;ghosts[si].visible=false;crn.placed++;chimeSeq(['C5','G5'],0.12,'16n');toast('✔ 鋼樑就定位 '+crn.placed+' / 4');
   if(crn.placed===4){confetti();addTickets(15);sayV('太棒了，四根鋼樑全部吊裝完成，第二航廈結構封頂！',{interrupt:true});}}
  else{b.state='fall';b.vy=0;toast('鋼樑放下了（不在黃色位置上）');}}
}
function crHookTry(){crn.idle=0;if(crn.held){crHook();return;}const h=hookPos(V(0,0,0));let best=null,bd=3;
 beams.forEach(b=>{if(b.state==='placed'||b.state==='fall')return;const d=h.distanceTo(V(b.m.position.x,b.m.position.y+1.2,b.m.position.z));if(d<bd){bd=d;best=b;}});
 if(best){crn.held=best;best.state='held';blip(880);toast('🪝 掛上鋼樑！把它吊到工地頂樓的黃色位置');}else toast('吊鉤離鋼樑太遠：把吊鉤移到鋼樑正上方並放低（距離 3 公尺內）');}
function crReset(){crn.placed=0;crn.held=null;beams.forEach((b,k)=>{b.state='stack';b.spot=-1;b.m.position.set(280,0.3+k*0.55,222);b.m.rotation.y=0;});ghosts.forEach(g=>g.visible=true);toast('工地已重置');}
for(let i=0;i<3;i++){const a=addAgent({role:'工人',static:true,x:[284,312,270][i],z:[220,198,206][i],ry:rnd(0,6),shirt:0xff7a1a,pants:0x34495e,vest:true,cap:0xf1c40f});}
const k9={};
addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;k9[e.code]=true;
 if(crn.ctrl&&/Arrow|Space|KeyW|KeyA|KeyS|KeyD/.test(e.code)){e.preventDefault();if(e.code==='Space')crHookTry();}
 if(sortS.t>=0&&/Digit[123]/.test(e.code))setLane(+e.code.slice(-1)-1);});
addEventListener('keyup',e=>{k9[e.code]=false;});

/* --- 探空氣球 --- */
const bal=new THREE.Group();scene.add(bal);const BAL0=V(-184,1.8,-162);bal.position.copy(BAL0);
const balB=add(new THREE.SphereGeometry(1,16,12),new THREE.MeshStandardMaterial({color:0xf5f5f5,roughness:.5,transparent:true,opacity:.95}),0,1.2,0,bal);
{const lg=new THREE.BufferGeometry().setFromPoints([V(0,0.2,0),V(0,-2.5,0)]);bal.add(new THREE.Line(lg,new THREE.LineBasicMaterial({color:0xdddddd})));box(0.35,0.3,0.25,M(0xff7a1a),0,-2.7,0,bal,false);}
box(1.4,0.9,1.4,M(0x7f8c8d),-184,0.45,-162,scene);add(new THREE.BoxGeometry(3,6,3),hitMat,0,0,0,bal,false);pick(bal,{kind:'balloon'});
const balS={t:-1,alt:0,follow:false,n:3};
function launchBalloon(){if(balS.t>=0){toast('探空氣球已經升空了');return;}balS.t=0;balS.alt=0;balS.n++;toast('🎈 施放探空氣球！它會一路升高、膨脹，直到爆破');guideSay('探空氣球升空了，它會測量高空的氣溫、氣壓和風。高度越高，氣球會越膨脹，最後爆破。');}
function followBalloon(){balS.follow=!balS.follow;controls.enabled=!balS.follow;if(balS.follow)toast('鏡頭跟隨探空氣球（按任一視角按鈕離開）');}

/* --- 黃金小飛機尋寶 --- */
const GOLD=[{p:[-150,1.8,-12],h:'維修機庫裡的公務機旁'},{p:[130,59.6,-20],h:'塔台最高的地方'},{p:[-222,1.6,18],h:'貨運站門口'},{p:[214,1.6,31],h:'直升機停機坪旁邊'},
 {p:[-196,1.6,122],h:'觀景公園的大樹下'},{p:[221,46,112],h:'機場旅館的旋轉餐廳屋頂'},{p:[0,13,153],h:'天空廣場的入口拱門上'},{p:[-62,5.4,40],h:'航廈大廳的 LED 地球儀下方'},
 {p:[48,1.6,-160],h:'跑道南邊的油庫油槽之間'},{p:[252,4.4,-112],h:'跑道盡頭的 ILS 天線陣上'},{p:[286,13.2,97],h:'科學館裡萊特飛行者號的上翼'},{p:[300,46.2,204],h:'建設工地塔式吊車的頂端'}];
const goldM=new THREE.MeshStandardMaterial({color:0xffcc33,metalness:.9,roughness:.22,emissive:0x7a5200,emissiveIntensity:.55});
const golds=GOLD.map((o,i)=>{const g=new THREE.Group();g.position.set(...o.p);scene.add(g);const f=cyl(0.22,0.15,1.6,goldM,0,0,0,g,10);f.rotation.z=Math.PI/2;box(0.45,0.05,1.8,goldM,0.1,0,0,g);
 const t=box(0.3,0.4,0.05,goldM,-0.7,0.2,0,g);box(0.25,0.04,0.7,goldM,-0.7,0.02,0,g);add(new THREE.BoxGeometry(2.4,2.4,2.4),hitMat,0,0,0,g,false);g.scale.setScalar(1.1);
 const s={g,i,base:o.p[1],got:fun.gold.includes(i),anim:0};g.visible=!s.got;pick(g,{kind:'gold',s});return s;});
function collectGold(s){if(s.got)return;s.got=true;s.anim=1;fun.gold.push(s.i);saveFun();chimeSeq(['E6','G6','C7'],0.08,'16n');const n=fun.gold.length;
 toast('⭐ 找到黃金小飛機 '+n+' / 12！'+(n<12?'':'全部找到了！'));
 if(n===12){fun.tokens+=30;saveFun();confetti();sayV('恭喜你找到全部十二架黃金小飛機，獲得三十枚遊戲代幣！',{interrupt:true});}else sayV('找到第 '+n+' 架黃金小飛機！',{interrupt:true});}
function goldHint(){const left=golds.filter(s=>!s.got);if(!left.length){toast('⭐ 12 架黃金小飛機都找到了！');return;}const s=pickR(left);toast('⭐ 尋寶提示（'+fun.gold.length+'/12）：'+GOLD[s.i].h);sayV('尋寶提示：去看看'+GOLD[s.i].h+'。',{interrupt:true});}
$('#bHunt').onclick=()=>{goldHint();blip(880);};

/* --- 雨後彩虹 --- */
const rainbow=new THREE.Group();rainbow.position.set(-260,-40,880);rainbow.rotation.y=0.35;scene.add(rainbow);const rbMs=[];
['#ff3b30','#ff9500','#ffcc00','#34c759','#007aff','#5856d6','#af52de'].forEach((c,k)=>{const m=new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:0,fog:false,depthWrite:false});rbMs.push(m);
 rainbow.add(new THREE.Mesh(new THREE.TorusGeometry(430-k*9,4.6,6,80,Math.PI),m));});rainbow.visible=false;
const rbS={k:0,t:0,prev:false};function showRainbow(){rbS.t=50;toast('🌈 雨停了，天空出現彩虹！');}

/* --- 操控面板 --- */
[{l:()=>flt.on?'結束飛行':'飛行體驗',f:()=>flt.on?flyStop():flyStart()},{l:'⭐ 尋寶提示',f:goldHint},{l:()=>balS.t>=0?'氣球升空中…':'施放探空氣球',f:launchBalloon},{l:'🌈 彩虹',f:showRainbow},
 {l:'前往科學館',f:()=>{setRoof(false);flyTo(...VIEWS.museum);}},{l:'前往建設工地',f:()=>flyTo(...VIEWS.site)}]
 .forEach(c=>{CTL.push(c);const b=document.createElement('button');b.className='mini';b.onclick=()=>{c.f();blip(990);syncCtl();};c.b=b;ctlEl.appendChild(b);});

/* --- 資訊卡 --- */
function infoFor9(d){const k=d.kind;
 if(k==='museum')return {title:'航空科學館',sub:'萊特飛行者號、引擎剖面、知識問答、彩繪工坊、行李分揀、飛行模擬',rows:()=>[['展區','6 個互動展區'],['開放時間','09:00 – 18:00']],acts:[{l:'掀開屋頂看展區',f:()=>{setRoof(false);flyTo(...VIEWS.museum);}}]};
 if(k==='wright')return {title:'萊特飛行者號（複製品）',sub:'1903 年 12 月 17 日 · 人類第一次持續動力飛行',quote:'第一次飛行只有 12 秒、距離約 37 公尺，比現代客機的翼展還短！',rows:()=>[['翼展','12.3 公尺'],['引擎','12 匹馬力'],['螺旋槳',wrightSpin?'轉動中':'靜止']],acts:[{l:()=>wrightSpin?'停止螺旋槳':'轉動螺旋槳',f:()=>{wrightSpin=!wrightSpin;}}]};
 if(k==='engine')return {title:'渦輪扇引擎剖面',sub:'看懂噴射引擎：進氣、壓縮、燃燒、排氣',rows:()=>[['狀態',engS.on?'運轉中':'停止'],['展示',engS.exT>0.5?'分解':'組合'],['推力','約 30 噸']],acts:[{l:'🔊 四步驟語音解說',f:engineTour},{l:()=>engS.exT>0.5?'組合回去':'分解展示',f:()=>{engS.exT=engS.exT>0.5?0:1;}},{l:()=>engS.on?'停止運轉':'啟動運轉',f:()=>{engS.on=!engS.on;}},{l:'鏡頭靠近',f:()=>{setRoof(false);flyTo(...VIEWS.engine);}}]};
 if(k==='quiz')return {title:'航空知識王',sub:'5 題選擇題，答對一題 2 張彩票',rows:()=>[['進度',quiz.on?'第 '+(quiz.i+1)+' / 5 題':'尚未開始'],['得分',quiz.score],['最高',quiz.hi+' / 5']],
  acts:quiz.on?[0,1,2,3].map(i=>({l:()=>'ABCD'[i]+'. '+(quiz.opts[i]||''),f:()=>quizAnswer(i)})):[{l:'開始挑戰',f:quizStart},{l:'鏡頭靠近',f:()=>{setRoof(false);flyTo(...VIEWS.quizk);}}]};
 if(k==='paint')return {title:'飛機彩繪工坊',sub:'幫飛機換塗裝，還能套用到真的 FA 288！',rows:()=>[['目前塗裝',liv>=0?LIVERY[liv].n:'自訂配色']],acts:LIVERY.map((L,i)=>({l:'🎨 '+L.n,f:()=>paintPlane(i)})).concat([{l:'🎲 隨機',f:paintRandom},{l:'✈ 套用到 FA 288',f:paintMover},{l:'鏡頭靠近',f:()=>{setRoof(false);flyTo(...VIEWS.paint);}}])};
 if(k==='sorter')return {title:'行李分揀挑戰',sub:'看吊牌顏色，把行李送到正確的行李車（1 代幣，40 秒）',rows:()=>[['正確',sortS.score],['錯誤',sortS.miss],['剩餘',sortS.t<0?'—':Math.ceil(sortS.t)+' 秒'],['轉轍器',LANES[sortS.lane].e+' '+LANES[sortS.lane].n]],
  acts:sortS.t<0?[{l:'開始挑戰（1 代幣）',f:sortPlay}]:LANES.map((l,i)=>({l:l.e+' '+l.n+'（'+(i+1)+'）',f:()=>setLane(i)}))};
 if(k==='cockpit')return {title:'飛行模擬艙',sub:'坐進駕駛艙，駕駛黃色小飛機穿越 8 個空中光環',rows:()=>[['最佳成績',flt.best?flt.best.toFixed(1)+' 秒':'尚無'],['完成次數',flt.done]],acts:[{l:'✈ 開始飛行',f:flyStart}]};
 if(k==='crane'||k==='beam')return {title:'塔式吊車',sub:'把 4 根鋼樑吊到第二航廈頂樓的黃色位置',quote:'先把吊鉤移到鋼樑正上方放低，按「掛勾」，再吊到黃色位置放下。',rows:()=>[['迴轉角',Math.round(((crn.th*180/Math.PI)%360+360)%360)+'°'],['小車距離',crn.r.toFixed(1)+' m'],['吊鉤高度',Math.max(0,hookPos(tmpW).y).toFixed(1)+' m'],['吊掛',crn.held?'鋼樑':'空鉤'],['完成',crn.placed+' / 4']],
  acts:[{l:'↺ 左轉',f:()=>crMove(0.15,0,0)},{l:'↻ 右轉',f:()=>crMove(-0.15,0,0)},{l:'⇠ 小車內收',f:()=>crMove(0,-3,0)},{l:'⇢ 小車外伸',f:()=>crMove(0,3,0)},{l:'⬆ 吊鉤上升',f:()=>crMove(0,0,-3)},{l:'⬇ 吊鉤下降',f:()=>crMove(0,0,3)},
   {l:()=>crn.held?'🪝 放下鋼樑':'🪝 掛勾',f:crHookTry},{l:()=>crn.ctrl?'⌨ 鍵盤操作：開':'⌨ 鍵盤操作：關',f:()=>{crn.ctrl=!crn.ctrl;if(crn.ctrl)toast('鍵盤：A／D 迴轉、W／S 小車、↑／↓ 吊鉤、空白鍵掛勾／放下');}},{l:'重置工地',f:crReset}]};
 if(k==='balloon')return {title:'探空氣球',sub:'測量高空氣溫、氣壓、濕度與風',rows:()=>[['狀態',balS.t<0?'待命':'上升中'],['高度',Math.round(balS.alt*10)+' m（示意）'],['氣溫',(wind.temp-balS.alt*10*0.0065).toFixed(1)+' °C'],['氣壓',Math.round(1013*Math.exp(-balS.alt*10/8400))+' hPa'],['今日施放',balS.n+' 次']],
  acts:[{l:()=>balS.t>=0?'上升中…':'🎈 施放',f:launchBalloon},{l:()=>balS.follow?'停止跟隨':'鏡頭跟隨',f:followBalloon}]};
 if(k==='gold')return {title:'⭐ 黃金小飛機',sub:'機場各處藏了 12 架，全部找到送 30 代幣',rows:()=>[['已找到',fun.gold.length+' / 12']],acts:[{l:'下一個提示',f:goldHint}]};
 return null;}
function onPick9(d){if(d.kind==='gold')collectGold(d.s);}
function stop9(){flyStop();if(balS.follow){balS.follow=false;controls.enabled=true;}crn.ctrl=false;}
TOUR.splice(TOUR.length-1,0,
 {t:'航空科學館',v:VIEWS.museum,roof:false,s:'旅館東邊的航空科學館，天花板吊著萊特飛行者號，還有可以分解的噴射引擎、航空知識問答、飛機彩繪工坊、行李分揀挑戰和飛行模擬艙。',f:()=>{engS.exT=1;wrightSpin=true;}},
 {t:'第二航廈建設工地',v:VIEWS.site,s:'旁邊是第二航廈的建設工地，你可以操作塔式吊車，把鋼樑吊到頂樓。機場各處還藏著十二架黃金小飛機，記得按尋寶找找看！'});

/* --- 每幀更新 --- */
const _hv=V(0,0,0);
function update9(dt){
 // 飛行
 if(flt.on){const up=keys.KeyW||keys.ArrowUp,dn=keys.KeyS||keys.ArrowDown,lf=keys.KeyA||keys.ArrowLeft,rt=keys.KeyD||keys.ArrowRight;
  const py=clamp((up?1:0)-(dn?1:0)-joy.y,-1,1),st=clamp((lf?1:0)-(rt?1:0)-joy.x,-1,1);
  if(flt.ph==='roll'){flt.spd=Math.min(62,flt.spd+dt*14);const want=py>0.2&&flt.spd>38?0.2:0;flt.pitch+=(want-flt.pitch)*Math.min(1,dt*3);flt.roll*=0.9;
   if((flt.pitch>0.12&&flt.spd>38)||flt.x>215){flt.ph='air';flt.pitch=Math.max(flt.pitch,0.18);toast('🛫 起飛！');}if(flt.spd>=62&&!flt.hint){flt.hint=1;toast('速度夠了，按 W／↑ 拉起機頭！');}}
  else if(flt.ph==='air'){flt.spd+=(60-flt.spd)*dt*0.5;flt.pitch+=(py*0.42-flt.pitch)*Math.min(1,dt*2.2);flt.roll+=(st*0.8-flt.roll)*Math.min(1,dt*2.5);flt.hd+=flt.roll*0.85*dt;}
  else if(flt.ph==='land'){flt.spd=Math.max(0,flt.spd-dt*26);flt.pitch*=0.9;flt.roll*=0.85;
   if(flt.spd<=0&&flt.run){flt.run=false;flt.done++;const t=flt.t,nb=!flt.best||t<flt.best;if(nb){flt.best=t;try{localStorage.setItem('airport3d.flyBest',String(t));}catch(e){}$('#flBest').textContent=t.toFixed(1);}
    addTickets(10);confetti();toast('🛬 完美降落！成績 '+t.toFixed(1)+' 秒'+(nb?'（新紀錄）':''));sayV('完美降落！飛行時間 '+t.toFixed(1)+' 秒。'+(nb?'刷新最佳紀錄！':''),{interrupt:true});}}
  const h=flt.spd*Math.cos(flt.pitch);flt.x+=Math.cos(flt.hd)*h*dt;flt.z-=Math.sin(flt.hd)*h*dt;
  if(flt.ph==='air'){flt.alt=Math.min(420,flt.alt+flt.spd*Math.sin(flt.pitch)*dt);
   if(flt.alt<1.2){const onR=Math.abs(flt.z+120)<15&&Math.abs(flt.x)<232;
    if(onR&&flt.cp>=FRINGS.length&&flt.pitch>-0.25){flt.ph='land';flt.alt=0;toast('🛬 著陸！');}
    else{flt.alt=1.2;flt.pitch=0.28;toast(onR?'還有光環沒穿過，重飛！':'⚠ 太低了！拉起！');}}
   const R=Math.hypot(flt.x,flt.z);if(R>900)flt.hd+=angDiff(flt.hd,Math.atan2(flt.z,-flt.x))*Math.min(1,dt*1.2);}
  flyP.position.set(flt.x,flt.alt,flt.z);flyP.rotation.set(-flt.roll,flt.hd,flt.pitch);flyP.userData.gear.visible=flt.alt<25;
  const c=FRINGS[flt.cp];if(c&&flt.ph==='air'&&Math.hypot(flt.x-c[0],flt.alt-c[1],flt.z-c[2])<9){flt.cp++;chimeSeq(['C6','E6'],0.08,'16n');syncRings();
   if(flt.cp===FRINGS.length){toast('✨ 8 個光環全部完成！對準 09／27 跑道降落');sayV('全部光環完成，請對準跑道降落。',{interrupt:true});}}
  fRings.forEach((o,i)=>{if(i===flt.cp)o.r.rotation.z+=dt;});
  if(flt.run)flt.t+=dt;const fx=Math.cos(flt.hd),fz=-Math.sin(flt.hd);
  camera.position.lerp(_hv.set(flt.x-fx*24,flt.alt+8,flt.z-fz*24),Math.min(1,dt*3));controls.target.lerp(V(flt.x+fx*14,flt.alt+2,flt.z+fz*14),Math.min(1,dt*4));
  $('#flTime').textContent=flt.t.toFixed(1);$('#flSpd').textContent=Math.round(flt.spd*1.94*1.6);$('#flAlt').textContent=Math.round(flt.alt*3.28*3);}
 // 科學館
 if(wrightSpin)wright.userData.props.forEach(p=>p.rotation.x+=dt*14);
 engS.spin+=((engS.on?1:0)-engS.spin)*Math.min(1,dt);engS.ex+=(engS.exT-engS.ex)*Math.min(1,dt*2);
 engStages.forEach((s,k)=>{s.g.position.x=s.base+engS.ex*(k-2)*1.7;if(s.spin)s.g.rotation.x+=dt*engS.spin*(k===0?10:k===1?16:20);if(s.glow&&!engS.tour)s.m.emissive.setHex(engS.on?(Math.sin(simT*12)>0?0x8a2a00:0x5a1a00):0);});
 if(engS.on&&Math.random()<dt*20){engine.localToWorld(_hv.set(4.4+engS.ex*3.4,rnd(-.3,.3),rnd(-.3,.3)));flame8.emit(_hv.x,_hv.y,_hv.z,rnd(1,2),rnd(-.2,.2),rnd(-.2,.2),0.4);}
 ptable.rotation.y+=dt*0.25;
 // 行李分揀
 if(sortS.t>=0){const pt=Math.ceil(sortS.t);sortS.t-=dt;if(Math.ceil(sortS.t)!==pt)sScreen.redraw();sortS.next-=dt;sorter.userData.bt.t.offset.x-=dt*1.2;
  if(sortS.next<=0){const b=sortS.bags.find(x=>x.ph==='off');if(b){b.ph='belt';b.x=0;b.dest=Math.floor(Math.random()*3);b.tm.color.setHex(LANES[b.dest].c);b.g.visible=true;}sortS.next=rnd(1.3,2.1);}
  if(sortS.t<=0){sortS.t=-1;sortS.hi=Math.max(sortS.hi,sortS.score);sScreen.redraw();toast('⏱ 分揀結束：正確 '+sortS.score+' 件、錯誤 '+sortS.miss+' 件');sayV('時間到，你正確分揀了 '+sortS.score+' 件行李！',{interrupt:true});addTickets(Math.max(1,sortS.score-sortS.miss));}}
 divArm.rotation.y+=angDiff(divArm.rotation.y,Math.atan2(-LANES[sortS.lane].z,5))*Math.min(1,dt*10);
 sortS.bags.forEach(b=>{if(b.ph==='belt'){b.x+=dt*3;b.g.position.set(b.x,0.86,0);if(b.x>=12){b.ph='lane';b.lane=sortS.lane;b.u=0;}}
  else if(b.ph==='lane'){b.u+=dt/1.6;const L=LANES[b.lane].z;b.g.position.set(12+6.6*b.u,0.86-0.1*b.u,L*b.u);if(b.u>=1){b.ph='cart';b.tt=1.2;const ok=b.lane===b.dest;ok?sortS.score++:sortS.miss++;beepS(ok);sScreen.redraw();
   if(!ok)toast('✖ 送錯了！這件要去 '+LANES[b.dest].n);}}
  else if(b.ph==='cart'){b.tt-=dt;if(b.tt<=0||sortS.t<0){b.ph='off';b.g.visible=false;}}});
 // 吊車
 if(crn.ctrl){if(k9.KeyA)crn.tth+=dt*0.5;if(k9.KeyD)crn.tth-=dt*0.5;if(k9.KeyW)crn.tr=clamp(crn.tr+dt*6,6,38);if(k9.KeyS)crn.tr=clamp(crn.tr-dt*6,6,38);if(k9.ArrowUp)crn.tL=clamp(crn.tL-dt*6,2,41);if(k9.ArrowDown)crn.tL=clamp(crn.tL+dt*6,2,41);
  if(k9.KeyA||k9.KeyD||k9.KeyW||k9.KeyS||k9.ArrowUp||k9.ArrowDown)crn.idle=0;}
 crn.idle+=dt;if(crn.idle>40&&!crn.held)crn.tth+=dt*0.04;
 crn.th+=clamp(crn.tth-crn.th,-dt*0.35,dt*0.35);crn.r+=clamp(crn.tr-crn.r,-dt*4,dt*4);crn.L+=clamp(crn.tL-crn.L,-dt*4,dt*4);
 slew.rotation.y=crn.th;trolley.position.x=crn.r;crCable.scale.y=crn.L;hookG.position.y=-0.9-crn.L-0.35;
 if(crn.held){hookPos(_hv);crn.held.m.position.set(_hv.x,_hv.y-1.25,_hv.z);crn.held.m.rotation.y=crn.th+Math.sin(simT*0.8)*0.05;}
 beams.forEach(b=>{if(b.state==='fall'){b.vy-=20*dt;b.m.position.y+=b.vy*dt;const floor=(b.m.position.x>308&&b.m.position.x<328&&b.m.position.z>181&&b.m.position.z<195)?(b.m.position.y>8.2?8.45:b.m.position.y>4.2?4.45:0.3):0.3;
  if(b.m.position.y<=floor){b.m.position.y=floor;b.state='ground';}}});
 // 探空氣球
 if(balS.t>=0){balS.t+=dt;balS.alt+=dt*5.5;const to=(wind.dir+180)*Math.PI/180;bal.position.set(BAL0.x+Math.sin(to)*balS.alt*0.6,BAL0.y+balS.alt,BAL0.z-Math.cos(to)*balS.alt*0.6);balB.scale.setScalar(1+balS.alt/160);
  if(balS.alt>=420){for(let k=0;k<40;k++)steam8.emit(bal.position.x,bal.position.y+1,bal.position.z,rnd(-6,6),rnd(-6,6),rnd(-6,6),1.4);toast('💥 探空氣球在高空爆破，探空儀打開降落傘緩緩落下');beepS(false);balS.t=-1;bal.visible=false;
   setTimeout(()=>{bal.position.copy(BAL0);balB.scale.setScalar(1);bal.visible=true;balS.alt=0;if(balS.follow){balS.follow=false;controls.enabled=true;}},2500);}}
 if(balS.follow){camera.position.lerp(_hv.set(bal.position.x+26,bal.position.y-4,bal.position.z+26),Math.min(1,dt*2));controls.target.lerp(bal.position,Math.min(1,dt*3));}
 // 黃金小飛機
 golds.forEach(s=>{if(!s.g.visible)return;if(s.anim>0){s.anim-=dt*0.9;s.g.position.y+=dt*3;s.g.scale.setScalar(1.1*Math.max(0.01,s.anim));s.g.rotation.y+=dt*12;if(s.anim<=0)s.g.visible=false;return;}
  s.g.rotation.y+=dt*1.6;s.g.position.y=s.base+Math.sin(simT*2+s.i)*0.25;if(Math.random()<dt*3&&camera.position.distanceTo(s.g.position)<140)spark8.emit(s.g.position.x+rnd(-.8,.8),s.g.position.y+rnd(-.4,.6),s.g.position.z+rnd(-.8,.8),0,rnd(.2,.8),0,0.6);});
 // 彩虹
 if(rbS.prev&&!raining)showRainbow();rbS.prev=raining;if(rbS.t>0)rbS.t-=dt;rbS.k+=((rbS.t>0&&!night?1:0)-rbS.k)*Math.min(1,dt*0.5);rainbow.visible=rbS.k>0.01;rbMs.forEach(m=>m.opacity=0.34*rbS.k);
}

/* 開發者主控台 API：Airport.go('remote')、Airport.fly([x,y,z],[tx,ty,tz]) */
window.Airport={views:Object.keys(VIEWS),go:v=>VIEWS[v]&&flyTo(...VIEWS[v]),fly:(p,t,d)=>flyTo(p,t,d||1.2),roof:on=>setRoof(!!on),open:k=>showInfo(infoFor({kind:k})),status:()=>({simT:+simT.toFixed(1),hour,v9:{fly:flt.on,ph:flt.ph,cp:flt.cp,alt:Math.round(flt.alt),pos:[+flt.x.toFixed(1),+flt.alt.toFixed(1),+flt.z.toFixed(1),+flt.hd.toFixed(3)],t:+flt.t.toFixed(1),gold:fun.gold.length,crane:crn.placed,held:!!crn.held,hook:hookPos(V(0,0,0)).toArray().map(Math.round),quiz:quiz.on,sort:sortS.score,bal:Math.round(balS.alt)},fun:{wallet:fun.wallet,tokens:fun.tokens,tickets:fun.tickets,stamps:fun.stamps.length,ride:funRide,bump:bump.on,claw:claws.map(c=>c.ph).join(','),mole:+moleS.t.toFixed(1)},drive:dv.on,car:[+dcar.position.x.toFixed(1),+dcar.position.z.toFixed(1),+dv.hd.toFixed(2)],cp:dv.cp,fire:+fireLv.toFixed(2),fireTruck:fire.state,fireworks:fwShow.t,weather:fogOn?'fog':snowing?'snow':raining?'rain':'clear',show:show.t,jet:jets[1].position.toArray().map(Math.round),bus:busS.state,sweeper:sw.state,taxi:tx.state,parking:pc.state})};
/* ---------- main loop ---------- */
let simT=0,last=performance.now(),acc1=0,acc8=0,accA=0,accD=0;
const camWorld=V(0,0,0),bubbleV=V(0,0,0);
function update(dt){simT+=dt;update2(dt);update3(dt);update4(dt);update5(dt);update6(dt);update7(dt);update8(dt);update9(dt);
 updateMover(dt);updateHolder();
 spinners.forEach(s=>s.rotation.x+=dt*18);
 const flash=(simT%1.2)<0.08;strobes.forEach(s=>s.visible=flash);
 beacon.color.setHex((simT%1.5)<0.75?0xff2222:0x330000);
 // approach lights "rabbit"
 const ai=Math.floor((simT*14)%14);approach.forEach((m,i)=>m.color.setHex(11-i===ai?0xffffff:night?0x777766:0x555555));
 if(radarOn)dish.rotation.y+=dt*1.25;
 // windsock
 wind.dir=85+Math.sin(simT/37)*18+Math.sin(simT/7)*3;wind.kt=10+Math.sin(simT/23)*4;wind.temp=24+Math.sin(simT/60);wind.qnh=1013+Math.sin(simT/90)*2;
 const to=(wind.dir+180)*Math.PI/180,vx=Math.sin(to),vz=-Math.cos(to);sockPivot.rotation.y=Math.atan2(-vz,vx)+Math.sin(simT*3)*0.06;sockPivot.rotation.z=-0.5+wind.kt/30+Math.sin(simT*5)*0.03;
 // belts & bags
 if(beltsOn){beltTex.t.offset.x-=dt*0.5;belt2Tex.offset.y+=dt*0.6;
  secBags.forEach(b=>{b.m.position.z-=dt*1.4;if(b.m.position.z<-6){b.m.position.z+=13;bagsDone++;b.m.material=M(pickR(bagColors));}});}
 secLanes.forEach((l,i)=>{const any=secBags.some(b=>b.lane===i&&Math.abs(b.m.position.z)<1.7);l.lt.material.color.setHex(any&&beltsOn?0xff4444:0x33ff66);});
 if(carouselOn)ring.rotation.y+=dt*0.25;
 // jet bridge A2
 if(bridgeMove){const b=bridges[1];b.len=10+Math.sin(simT*0.35)*3.5;b.tun.scale.z=b.win.scale.z=b.len;b.end.position.z=-b.len;b.g.rotation.y=Math.sin(simT*0.2)*0.08;}
 // hangar doors
 doorK+=((hangarOpen?1:0)-doorK)*Math.min(1,dt*0.8);doorL.position.x=-15-doorK*14;doorR.position.x=15+doorK*14;
 // catering lift
 if(caterOn){const h=1.2+(Math.sin(simT*0.4)*0.5+0.5)*3.4;cbox.position.y=h;scissor.forEach(s=>{s.scale.y=h/3;s.position.y=0.8+h/2;});}
 // parked planes boarding / fuel
 flightA.board=Math.min(100,flightA.board+dt*0.35);if(flightA.board>=100)flightA.board=20;flightB.board=Math.min(100,flightB.board+dt*0.5);if(flightB.board>=100)flightB.board=8;
 flightB.fuel=flightB.fuel>=99?40:flightB.fuel+dt*0.6;fuelLight.color.setHex((simT%0.8)<0.4?0x33ff66:0x0a3318);
 // baggage tug train loop around plane A
 const ta=simT*0.16,tx=(u)=>-40+Math.cos(u)*13,tz=(u)=>-6+Math.sin(u)*18;
 [tug,...carts].forEach((o,i)=>{const u=ta-i*0.22;o.position.set(tx(u),0,tz(u));const du=0.01;o.rotation.y=Math.atan2(-(tz(u+du)-tz(u)),tx(u+du)-tx(u));});
 beaconT.material.color.setHex((simT%0.6)<0.3?0xffaa00:0x442200);
 // follow-me car rectangle
 {const per=80,u=(simT%per)/per,pts=[[-130,-60],[130,-60],[130,-40],[-130,-40]];const seg=[260,20,260,20],tot=560;let d=u*tot,k=0;while(d>seg[k]){d-=seg[k];k++;}
  const a=pts[k],b=pts[(k+1)%4],f=d/seg[k];follow.position.set(a[0]+(b[0]-a[0])*f,0,a[1]+(b[1]-a[1])*f);follow.rotation.y=Math.atan2(-(b[1]-a[1]),b[0]-a[0]);fmLight.color.setHex((simT%0.5)<0.25?0xffaa00:0x442200);}
 // traffic
 traffic.forEach(t=>{t.c.position.x+=t.dir*t.v*dt;if(t.c.position.x>250)t.c.position.x=-250;if(t.c.position.x<-250)t.c.position.x=250;t.c.children.forEach(ch=>{if(ch.geometry&&ch.geometry.type==='CylinderGeometry')ch.rotation.y+=t.v*dt;});});
 // people
 agents.forEach(a=>{const g=a.g;
  if(a.marshal){const s=Math.sin(simT*3);a.armL.rotation.z=2.2+s*0.7;a.armR.rotation.z=-2.2+s*0.7;return;}
  if(a.wave>0){a.wave-=dt;a.armR.rotation.z=-(2.5+Math.sin(simT*12)*0.4);a.armR.rotation.x=0;a.legL.rotation.x=a.legR.rotation.x=0;if(a.wave<=0)a.armR.rotation.z=0;return;}
  if(a.static){a.armL.rotation.x=Math.sin(simT*1.3+a.phase)*0.15;a.armR.rotation.x=-Math.sin(simT*1.1+a.phase)*0.25;return;}
  if(a.wait>0){a.wait-=dt;a.legL.rotation.x*=0.85;a.legR.rotation.x*=0.85;a.armL.rotation.x*=0.85;a.armR.rotation.x*=0.85;return;}
  if(!a.target)a.target=a.path.length?a.path.shift():nextTarget(a);
  const dx=a.target.x-g.position.x,dz=a.target.z-g.position.z,d=Math.hypot(dx,dz);
  if(d<0.4){a.target=null;if(!a.path.length)a.wait=Math.random()<.5?rnd(1,6):0;return;}
  const st=Math.min(d,a.speed*dt);g.position.x+=dx/d*st;g.position.z+=dz/d*st;
  g.rotation.y+=angDiff(g.rotation.y,Math.atan2(dx,dz))*Math.min(1,dt*6);
  a.phase+=dt*a.speed*5.2;const s=Math.sin(a.phase);a.legL.rotation.x=s*0.55;a.legR.rotation.x=-s*0.55;a.armL.rotation.x=-s*0.45;a.armR.rotation.x=s*0.45;
  if(a.zone==='in'){g.position.x=clamp(g.position.x,-83,83);g.position.z=clamp(g.position.z,19.5,60.5);}
 });
 // metal detector arches
 arches.forEach(ar=>{agents.forEach(a=>{if(a.zone!=='in'||a.static)return;const p=a.g.position;if(Math.abs(p.x-ar.x)<0.6&&Math.abs(p.z-ar.z)<0.35&&ar.t<=0){const ok=Math.random()>.12;ar.t=1.2;ar.mat.color.setHex(ok?0x33ff66:0xff3333);beepS(ok);}});if(ar.t>0){ar.t-=dt;if(ar.t<=0)ar.mat.color.setHex(0x444444);}});
 // timed redraws
 acc1+=dt;acc8+=dt;accA+=dt;accD+=dt;
 if(acc1>1){acc1=0;fidsTex.redraw();gateTex.forEach((t,i)=>drawGate(t,i));vdgs.forEach((t,i)=>drawVdgs(t,i));secLanes.forEach(l=>{const x=l.mon.x;x.fillStyle='#03151a';x.fillRect(0,0,256,192);for(let k=0;k<5;k++){x.fillStyle=['#ff9f43','#54a0ff','#10ac84','#ee5253','#c8d6e5'][(k+Math.floor(simT))%5];x.globalAlpha=.75;x.fillRect(20+k*44,40+((k*37+Math.floor(simT*3))%90),36,40);}x.globalAlpha=1;x.fillStyle='#3ddc84';x.font='700 22px '+FONT;x.fillText('X-RAY '+(beltsOn?'掃描中':'暫停'),12,178);l.mon.t.needsUpdate=true;});
  $('#clock').textContent=nowStr(true);}
 if(acc8>8){acc8=0;stepFlights();}
 if(accD>0.25){accD=0;drawWx();updateDash();if(cardLive&&!$('#card').hidden){const fb=document.activeElement;if(!fb||!fb.closest||!fb.closest('#card'))renderCard();}}
 if(radarOn)sweep+=dt*1.25;drawRadar();
 if(started&&simT>annNext)announce();
 // audio
 accA+=0;if(audio&&!muted&&(simT*10|0)%1===0){const dist=camera.position.distanceTo(mover.position),att=mover.visible?clamp(160/Math.max(dist,1),0,1):0,lv=(mover.userData.level||0)*att;
  audio.engG.gain.rampTo(0.32*lv,0.15);audio.engF.frequency.rampTo(250+1800*lv,0.15);audio.whG.gain.rampTo(0.025*lv,0.15);audio.wh.frequency.rampTo(700+900*lv,0.15);
  const sd=camera.position.distanceTo(V(23,3,83-40));audio.beltG.gain.rampTo(beltsOn?clamp(25/sd,0,1)*0.04:0,0.2);}
 // camera tween / follow
 if(tween){tween.k=Math.min(1,tween.k+dt/tween.d);const e=tween.k<.5?2*tween.k*tween.k:1-Math.pow(-2*tween.k+2,2)/2;camera.position.lerpVectors(tween.fp,tween.tp,e);controls.target.lerpVectors(tween.ft,tween.tt,e);if(tween.k>=1)tween=null;}
 if(followOn){if(!followInit){followPrev.copy(mover.position);followInit=true;}const d=mover.position.clone().sub(followPrev);if(d.length()<50){camera.position.add(d);controls.target.add(d);if(tween){tween.tp.add(d);tween.tt.add(d);}}followPrev.copy(mover.position);}else followInit=false;
 // speech bubble
 const bb=$('#bubble');if(selected&&selected.bubbleT>0){selected.bubbleT-=dt;bubbleV.copy(selected.g.position);bubbleV.y+=3.1;bubbleV.project(camera);if(bubbleV.z<1){bb.style.display='block';bb.style.left=((bubbleV.x+1)/2*innerWidth)+'px';bb.style.top=((1-bubbleV.y)/2*innerHeight-8)+'px';}else bb.style.display='none';}else bb.style.display='none';
 if(toastT>0){toastT-=dt;if(toastT<=0)$('#toast').style.display='none';}
}
function loop(now){requestAnimationFrame(loop);const dt=clamp((now-last)/1000,0,0.05);last=now;update(dt);controls.update();renderer.render(scene,camera);if(snapReq){snapReq=false;doSnap();}}
let rzT=0;function onResize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();applyQual();}
addEventListener('resize',()=>{clearTimeout(rzT);rzT=setTimeout(onResize,80);});
addEventListener('orientationchange',()=>setTimeout(onResize,300));
document.addEventListener('visibilitychange',()=>{last=performance.now();});
gateTex.forEach((t,i)=>drawGate(t,i));vdgs.forEach((t,i)=>drawVdgs(t,i));drawWx();updateDash();
requestAnimationFrame(loop);
}
