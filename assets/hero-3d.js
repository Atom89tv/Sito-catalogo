import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';

const canvas=document.getElementById('pcCanvas');
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const journey=()=>window.HeroJourney||{progress:0,sceneCount:4};
/* ---------- procedural textures ---------- */
function makeTex(w,h,draw,rx=1,ry=1){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=8;t.colorSpace=THREE.SRGBColorSpace;return t}
const rnd=(a,b)=>a+Math.random()*(b-a);
const pcbTex=makeTex(2048,1024,(g,w,h)=>{
 g.fillStyle='#1a2a3a';g.fillRect(0,0,w,h);
 for(let i=0;i<26000;i++){g.fillStyle=`rgba(${42+Math.random()*42},${62+Math.random()*48},${84+Math.random()*52},.3)`;g.fillRect(Math.random()*w,Math.random()*h,2,2)}
 // traces: orthogonal runs with 45° bends, copper + teal
 for(let i=0;i<420;i++){let x=Math.random()*w,y=Math.random()*h;const copper=Math.random()<.55;
  g.strokeStyle=copper?'rgba(224,150,70,.95)':'rgba(64,190,198,.9)';g.lineWidth=rnd(1.4,3.4);g.beginPath();g.moveTo(x,y);
  const steps=2+(Math.random()*4|0);for(let s=0;s<steps;s++){const len=rnd(50,300),dir=Math.random();
   if(dir<.4)x+=len*(Math.random()<.5?-1:1);else if(dir<.8)y+=len*(Math.random()<.5?-1:1);else{x+=len*.7*(Math.random()<.5?-1:1);y+=len*.7*(Math.random()<.5?-1:1)}
   g.lineTo(x,y)}g.stroke();
  g.fillStyle='rgba(212,175,55,.95)';g.beginPath();g.arc(x,y,rnd(2.5,5),0,7);g.fill();
  g.fillStyle='#1a2a3a';g.beginPath();g.arc(x,y,1.6,0,7);g.fill()}
 // via fields + pads
 for(let i=0;i<900;i++){const x=Math.random()*w,y=Math.random()*h;g.fillStyle='rgba(198,158,64,.8)';g.beginPath();g.arc(x,y,2.2,0,7);g.fill()}
 for(let i=0;i<160;i++){g.fillStyle='rgba(150,160,175,.5)';g.fillRect(Math.random()*w,Math.random()*h,rnd(6,22),rnd(3,7))}
 // silkscreen outlines (no words)
 g.strokeStyle='rgba(230,238,250,.65)';g.lineWidth=2;
 for(let i=0;i<70;i++){g.strokeRect(Math.random()*w,Math.random()*h,rnd(30,150),rnd(18,80))}
});
const brushedTex=makeTex(512,512,(g,w,h)=>{g.fillStyle='#2a2f38';g.fillRect(0,0,w,h);
 for(let i=0;i<2600;i++){const y=Math.random()*h;g.strokeStyle=`rgba(${140+Math.random()*90},${150+Math.random()*90},${170+Math.random()*80},${rnd(.04,.16)})`;g.beginPath();g.moveTo(0,y);g.lineTo(w,y+rnd(-2,2));g.stroke()}},2,2);
const grainTex=makeTex(512,512,(g,w,h)=>{g.fillStyle='#15181f';g.fillRect(0,0,w,h);
 for(let i=0;i<30000;i++){g.fillStyle=`rgba(${40+Math.random()*50},${46+Math.random()*54},${58+Math.random()*60},.35)`;g.fillRect(Math.random()*w,Math.random()*h,1.6,1.6)}},3,3);
const braidTex=makeTex(256,256,(g,w,h)=>{g.fillStyle='#101318';g.fillRect(0,0,w,h);g.lineWidth=7;
 for(let i=-h;i<w+h;i+=16){g.strokeStyle='rgba(90,100,118,.85)';g.beginPath();g.moveTo(i,0);g.lineTo(i+h,h);g.stroke();
  g.strokeStyle='rgba(52,60,76,.9)';g.beginPath();g.moveTo(i+h,0);g.lineTo(i,h);g.stroke()}},6,1);
const finTex=makeTex(512,256,(g,w,h)=>{g.fillStyle='#1b1f27';g.fillRect(0,0,w,h);
 for(let x=0;x<w;x+=7){const gr=g.createLinearGradient(x,0,x+7,0);gr.addColorStop(0,'#0c0e13');gr.addColorStop(.5,'#7d8798');gr.addColorStop(1,'#14171e');g.fillStyle=gr;g.fillRect(x,0,7,h)}},4,1);

/* ---------- materials ---------- */
const M={
 pcb:new THREE.MeshStandardMaterial({map:pcbTex,roughness:.55,metalness:.35}),
 darkMetal:new THREE.MeshStandardMaterial({map:brushedTex,color:0x9aa4b5,roughness:.38,metalness:.9}),
 steel:new THREE.MeshStandardMaterial({color:0xc7cedb,roughness:.24,metalness:1}),
 alu:new THREE.MeshStandardMaterial({map:brushedTex,color:0xb8c0cf,roughness:.42,metalness:.92}),
 plastic:new THREE.MeshStandardMaterial({map:grainTex,color:0x8b94a5,roughness:.72,metalness:.15}),
 blackPlastic:new THREE.MeshStandardMaterial({map:grainTex,color:0x565e6e,roughness:.62,metalness:.2}),
 copper:new THREE.MeshStandardMaterial({color:0xc47a3d,roughness:.3,metalness:1}),
 gold:new THREE.MeshStandardMaterial({color:0xd9a83c,roughness:.28,metalness:1}),
 fins:new THREE.MeshStandardMaterial({map:finTex,roughness:.45,metalness:.9}),
 braid:new THREE.MeshStandardMaterial({map:braidTex,roughness:.8,metalness:.25}),
 chip:new THREE.MeshStandardMaterial({color:0x11141b,roughness:.35,metalness:.55}),
 glass:new THREE.MeshPhysicalMaterial({color:0x2a3550,roughness:.08,metalness:.1,transparent:true,opacity:.55,clearcoat:1}),
 led:new THREE.MeshStandardMaterial({color:0x10131c,emissive:0x6d7cff,emissiveIntensity:2.2,roughness:.4}),
 ledTeal:new THREE.MeshStandardMaterial({color:0x0c1414,emissive:0x2fe6c0,emissiveIntensity:1.8,roughness:.4}),
};
function mesh(geo,mat,x=0,y=0,z=0,parent){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;if(parent)parent.add(m);return m}
const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
const cyl=(rt,rb,h,s=28)=>new THREE.CylinderGeometry(rt,rb,h,s);
function tube(points,r,mat,parent,seg=64){const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
 const m=mesh(new THREE.TubeGeometry(curve,seg,r,12,false),mat,0,0,0,parent);return m}
function screw(parent,x,y,z,r=.09){const s=mesh(cyl(r,r,.07,20),M.steel,x,y,z,parent);
 mesh(box(r*1.5,.02,r*.32),M.chip,x,y+.04,z,parent);return s}
function finStack(parent,w,h,d,count,mat=M.fins){const g=new THREE.Group();parent.add(g);
 for(let i=0;i<count;i++){mesh(box(w/count*.55,h,d),mat,-w/2+w*(i+.5)/count,0,0,g)}return g}

/* fan mounted in square frame: frame, corner screws, ring, hub, 9 swept blades */
const fans=[];
function makeFan(size,parent,x,y,z,ry=0){
 const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=ry;parent.add(g);
 const t=size*.09;
 // square frame from 4 rails with rounded feel
 mesh(box(size,t,t*1.4),M.blackPlastic,0,size/2-t/2,0,g);mesh(box(size,t,t*1.4),M.blackPlastic,0,-size/2+t/2,0,g);
 mesh(box(t,size,t*1.4),M.blackPlastic,-size/2+t/2,0,0,g);mesh(box(t,size,t*1.4),M.blackPlastic,size/2-t/2,0,0,g);
 const ring=mesh(new THREE.TorusGeometry(size*.44,size*.035,12,48),M.plastic,0,0,0,g);
 // dark cavity + motor struts
 mesh(cyl(size*.43,size*.43,.05,40),M.chip,0,0,-t*.55,g).rotation.x=Math.PI/2;
 for(let i=0;i<4;i++){const a=i*Math.PI/2+.4;const st=mesh(box(size*.42,size*.05,.05),M.blackPlastic,Math.cos(a)*size*.22,Math.sin(a)*size*.22,-t*.4,g);st.rotation.z=a}
 const rotor=new THREE.Group();g.add(rotor);
 for(let i=0;i<9;i++){const a=i/9*Math.PI*2;
  const shape=new THREE.Shape();shape.moveTo(0,0);
  shape.quadraticCurveTo(size*.16,size*.05,size*.3,size*.2);
  shape.quadraticCurveTo(size*.34,size*.34,size*.18,size*.4);
  shape.quadraticCurveTo(size*.02,size*.3,0,0);
  const blade=mesh(new THREE.ExtrudeGeometry(shape,{depth:.035,bevelEnabled:true,bevelThickness:.012,bevelSize:.012,bevelSegments:1}),M.plastic,0,0,0,rotor);
  blade.rotation.z=a;blade.rotation.y=.5;}
 const hub=mesh(cyl(size*.17,size*.19,t*1.1,32),M.darkMetal,0,0,.02,rotor);hub.rotation.x=Math.PI/2;
 const cap=mesh(cyl(size*.1,size*.1,.04,32),M.led,0,0,t*.62,rotor);cap.rotation.x=Math.PI/2;
 [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx,sy])=>{const s=screw(g,sx*(size/2-t*.55),sy*(size/2-t*.55),t*.75,size*.035);s.rotation.x=Math.PI/2});
 fans.push(rotor);return g;
}

/* ---------- scene ---------- */
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})}catch(e){renderer=null}
if(renderer){
renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.5;
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene3d=new THREE.Scene();scene3d.background=new THREE.Color(0x0b1322);
scene3d.fog=new THREE.FogExp2(0x0b1322,.0055);
const camera=new THREE.PerspectiveCamera(42,1,.1,120);

scene3d.add(new THREE.HemisphereLight(0xc4d4ff,0x2a2118,1.7));
const key=new THREE.DirectionalLight(0xffffff,3.8);key.position.set(-8,16,9);key.castShadow=true;
key.shadow.mapSize.set(2048,2048);key.shadow.camera.left=-28;key.shadow.camera.right=28;key.shadow.camera.top=20;key.shadow.camera.bottom=-20;scene3d.add(key);
const rim=new THREE.DirectionalLight(0x8fa0ff,2.1);rim.position.set(14,7,-12);scene3d.add(rim);
const fill=new THREE.DirectionalLight(0xdfe8ff,1.15);fill.position.set(6,10,18);scene3d.add(fill);
const warm=new THREE.PointLight(0xffb36b,95,46,1.8);warm.position.set(-20,6,12);scene3d.add(warm);
const headLight=new THREE.PointLight(0x9d8cff,0,13,1.6);scene3d.add(headLight);

const world=new THREE.Group();scene3d.add(world);

/* case floor + glass side hint */
mesh(box(54,.5,32),M.darkMetal,0,-.55,0,world);
const glass=mesh(box(54,9,.12),M.glass,0,4,-14.8,world);glass.castShadow=false;
mesh(box(54,.35,.35),M.alu,0,8.4,-14.8,world);

/* motherboard */
const board=mesh(box(47,.32,27),M.pcb,0,0,0,world);
[[-22.6,-12.6],[22.6,-12.6],[-22.6,12.6],[22.6,12.6],[0,-12.6],[0,12.6]].forEach(([x,z])=>screw(world,x,.2,z,.13));
/* rear IO block + ports */
const io=new THREE.Group();io.position.set(-21.5,.9,-8.5);world.add(io);
mesh(box(2.2,1.7,4.6),M.darkMetal,0,0,0,io);
for(let i=0;i<3;i++)mesh(box(.25,.55,1.1),M.chip,-1.15,-.35,-1.5+i*1.5,io);
for(let i=0;i<2;i++){const p=mesh(cyl(.3,.3,.25,24),M.steel,-1.15,.45,-.8+i*1.6,io);p.rotation.z=Math.PI/2}
/* capacitors rows */
function caps(x0,z0,n,dx,dz){for(let i=0;i<n;i++){const x=x0+dx*i,z=z0+dz*i;
 const c=mesh(cyl(.24,.24,.85,24),M.darkMetal,x,.58,z,world);
 mesh(cyl(.235,.235,.06,24),M.steel,x,1.03,z,world);
 mesh(box(.34,.02,.05),M.chip,x,1.07,z,world);mesh(box(.05,.02,.34),M.chip,x,1.07,z,world)}}
caps(-16,-7,7,0,.9);caps(-16,2,6,0,.9);caps(9,11,8,.9,0);caps(-20,5,7,.9,0);caps(15,-11,7,.9,0);
/* small chips / resistors field */
for(let i=0;i<90;i++){const x=rnd(-22,22),z=rnd(-12.4,12.4);
 if(Math.abs(x+11)<4&&Math.abs(z+3)<3.6)continue;if(x>-2&&x<13&&z>2&&z<8)continue;if(x>11&&x<22&&z>-11&&z<-3)continue;
 mesh(box(rnd(.3,1.1),rnd(.14,.4),rnd(.3,.9)),Math.random()<.7?M.chip:M.darkMetal,x,.3,z,world)}
/* PCIe slots */
[-.2,1.1].forEach((z,i)=>{mesh(box(13,.42,.5),M.blackPlastic,5,.38,7.2+z,world);
 mesh(box(12.6,.1,.18),M.gold,5,.62,7.2+z,world)});
/* M.2 heatsink */
const m2=new THREE.Group();m2.position.set(-7,.45,9);m2.rotation.y=.0;world.add(m2);
mesh(box(5.6,.28,1.15),M.alu,0,0,0,m2);finStack(m2,5.4,.34,.95,26).position.y=.3;
screw(m2,-2.6,.22,0,.1);screw(m2,2.6,.22,0,.1);
/* chipset heatsink */
const chipHs=new THREE.Group();chipHs.position.set(14,.5,9.5);world.add(chipHs);
mesh(box(2.6,.5,2.6),M.darkMetal,0,0,0,chipHs);
for(let i=0;i<7;i++)mesh(box(2.4,.55,.16),M.alu,0,.5,-1.05+i*.35,chipHs);
mesh(cyl(.55,.55,.1,32),M.ledTeal,0,.85,0,chipHs);

/* ---- STOP 1: CPU socket + liquid pump block ---- */
const cpu=new THREE.Group();cpu.position.set(-11,0,-3);world.add(cpu);
mesh(box(4.6,.35,4.6),M.plastic,0,.33,0,cpu);                       // socket base
mesh(box(3.5,.22,3.5),M.darkMetal,0,.6,0,cpu);                      // retention frame
mesh(box(2.7,.3,2.7),M.steel,0,.78,0,cpu);                          // IHS heat spreader
mesh(box(2.2,.06,2.2),M.alu,0,.96,0,cpu);
const lever=tube([[2.45,.5,-1.9],[2.75,.75,-.6],[2.75,.9,1.2]],.07,M.steel,cpu,24);
[[-2,-2],[2,-2],[-2,2],[2,2]].forEach(([x,z])=>screw(cpu,x,.55,z,.11));
/* VRM heatsinks flanking socket */
[[-3.6,0],[0,-3.6]].forEach(([x,z],i)=>{const v=new THREE.Group();v.position.set(x,.75,z);v.rotation.y=i?Math.PI/2:0;cpu.add(v);
 mesh(box(1.1,1.1,4.4),M.darkMetal,0,0,0,v);
 for(let f=0;f<9;f++)mesh(box(1.25,.28,.3),M.alu,0,-.45+f*.13,-1.95+f*.49,v).rotation.x=.5});
/* pump block mounted over CPU with bracket arms + screws */
const pump=new THREE.Group();pump.position.set(0,1.55,0);cpu.add(pump);
mesh(cyl(1.55,1.7,.95,40),M.blackPlastic,0,0,0,pump);
mesh(cyl(1.25,1.25,.18,40),M.glass,0,.55,0,pump);
const pumpRing=mesh(new THREE.TorusGeometry(1.02,.09,12,48),M.led,0,.66,0,pump);pumpRing.rotation.x=Math.PI/2;
mesh(cyl(.42,.42,.14,32),M.darkMetal,0,.68,0,pump);
[[45],[135],[225],[315]].forEach(([deg])=>{const a=deg*Math.PI/180;
 const arm=mesh(box(1.5,.16,.5),M.darkMetal,Math.cos(a)*1.85,-.62,Math.sin(a)*1.85,pump);arm.rotation.y=-a;
 screw(pump,Math.cos(a)*2.35,-.5,Math.sin(a)*2.35,.11)});
/* pump fittings */
[[.95,-.7],[.95,.7]].forEach(([x,z])=>{const f=mesh(cyl(.3,.34,.7,20),M.steel,x,.35,z,pump);f.rotation.z=-.7});

/* ---- STOP 4 (built early for tube routing): RAM ---- */
const ram=new THREE.Group();ram.position.set(-1,0,-8.5);world.add(ram);
for(let i=0;i<4;i++){const x=i*.95;
 mesh(box(.62,.5,5.6),M.blackPlastic,x,.4,0,ram);                  // slot
 mesh(box(.2,.12,5.2),M.gold,x,.68,0,ram);                         // contacts
 const mod=new THREE.Group();mod.position.set(x,.65,0);ram.add(mod);
 mesh(box(.16,2.5,5.3),M.chip,0,1.25,0,mod);                       // PCB stick
 [-1,1].forEach(s=>{const hs=mesh(box(.14,2.15,5.05),i%2?M.darkMetal:M.alu,s*.16,1.35,0,mod);
   for(let f=0;f<8;f++)mesh(box(.06,.16,4.7),M.chip,s*.25,.55+f*.24,0,mod)});
 mesh(box(.3,.22,5.3),M.led,0,2.62,0,mod);                          // RGB diffuser bar
 mesh(box(.7,.55,.4),M.plastic,x,.75,2.95,ram);mesh(box(.7,.55,.4),M.plastic,x,.75,-2.95,ram)} // clips

/* ---- STOP 2: GPU, mounted in slot, bracket + power cables ---- */
const gpu=new THREE.Group();gpu.position.set(5,.55,5);world.add(gpu);
mesh(box(11.6,.3,.5),M.gold,-.4,-.25,0,gpu);                        // edge connector into slot
mesh(box(12.2,3.1,.22),M.pcb,0,1.55,-.75,gpu);                      // backplate PCB
mesh(box(12.2,3.1,.14),M.darkMetal,0,1.55,-.95,gpu);                // metal backplate
const shroudShape=new THREE.Shape();
shroudShape.moveTo(-6.1,-1.55);shroudShape.lineTo(5.4,-1.55);shroudShape.lineTo(6.1,-.7);
shroudShape.lineTo(6.1,1.1);shroudShape.lineTo(5.2,1.55);shroudShape.lineTo(-6.1,1.55);shroudShape.closePath();
const shroud=mesh(new THREE.ExtrudeGeometry(shroudShape,{depth:1.15,bevelEnabled:true,bevelThickness:.14,bevelSize:.14,bevelSegments:2}),M.plastic,0,1.62,-.55,gpu);
/* exposed fin stack between shroud and backplate */
const gpuFins=finStack(gpu,11.6,2.7,.5,64);gpuFins.position.set(0,1.55,-.35);
/* heatpipes sweeping across */
tube([[-5.6,.7,.75],[-2,1.1,.85],[2,.8,.85],[5.6,1.5,.7]],.13,M.copper,gpu,48);
tube([[-5.6,2.5,.7],[-1,2.1,.85],[3,2.6,.8],[5.7,2.2,.6]],.13,M.copper,gpu,48);
tube([[5.7,.5,.4],[6.15,1.6,.2],[5.7,2.7,.35]],.12,M.copper,gpu,32);
/* two fans recessed into shroud face */
[-3.1,2.9].forEach(x=>{const recess=mesh(cyl(1.52,1.52,.22,44),M.chip,x,1.62,.62,gpu);recess.rotation.x=Math.PI/2;
 const lip=mesh(new THREE.TorusGeometry(1.52,.1,12,48),M.darkMetal,x,1.62,.74,gpu);
 makeFan(2.85,gpu,x,1.62,.78)});
/* LED strip + screws on shroud */
mesh(box(11.4,.12,.08),M.led,0,.28,.72,gpu);
[[-5.8,.35],[5.8,.35],[-5.8,2.95],[5.8,2.95],[0,2.95]].forEach(([x,y])=>{const s=screw(gpu,x,y,.74,.09);s.rotation.x=Math.PI/2});
/* IO bracket + display ports at left end */
mesh(box(.18,3.4,1.7),M.steel,-6.35,1.55,-.1,gpu);
for(let i=0;i<3;i++)mesh(box(.3,.42,1.05),M.chip,-6.5,.75+i*.85,-.1,gpu);
/* support strut down to board */
mesh(box(.35,1.1,.35),M.darkMetal,5.5,-.1,.3,gpu);screw(gpu,5.5,-.55,.3,.12);
/* braided power cables from top edge curving away */
tube([[4.6,3.25,-.3],[5.6,4.6,-1.2],[8.2,5.2,-3.4],[11.5,4.4,-5.5]],.3,M.braid,gpu,48);
tube([[3.7,3.25,-.3],[4.7,4.4,-1.5],[7.6,4.9,-3.8],[11.2,4.1,-5.9]],.3,M.braid,gpu,48);
mesh(box(1.7,.5,.8),M.blackPlastic,4.15,3.3,-.3,gpu);

/* ---- STOP 3: liquid radiator with mounted fans + tubes from pump ---- */
const rad=new THREE.Group();rad.position.set(16.5,0,-7);rad.rotation.y=-.32;world.add(rad);
mesh(box(7.6,4.1,.85),M.fins,0,2.45,0,rad);                          // fin core
mesh(box(7.9,.5,1.05),M.darkMetal,0,4.72,0,rad);                     // top tank
mesh(box(7.9,.5,1.05),M.darkMetal,0,.18,0,rad);                      // bottom tank / feet rail
[-3.4,3.4].forEach(x=>{mesh(box(.55,4.9,1.05),M.darkMetal,x,2.45,0,rad);
 mesh(box(1.1,.3,1.7),M.blackPlastic,x,.02,.25,rad);screw(rad,x,.22,.85,.11)});
makeFan(3.55,rad,-1.85,2.5,.72);makeFan(3.55,rad,1.85,2.5,.72);
/* radiator fittings */
[[-3.1],[ -2.2]].forEach(([x])=>{const f=mesh(cyl(.3,.34,.75,20),M.steel,x,4.55,-.75,rad);f.rotation.x=.8});
/* braided tubes pump -> radiator (world space) */
tube([[-9.9,2.5,-3.7],[-4,5,-7.5],[4,6.2,-10.5],[12,5.6,-10],[15.2,4.6,-8.2]],.34,M.braid,world,96);
tube([[-9.9,2.5,-2.3],[-3.5,4.4,-6],[5,5.4,-9],[12.8,5,-8.8],[16.1,4.4,-8]],.34,M.braid,world,96);
/* coolant glow line inside one tube */
const coolantMat=new THREE.MeshStandardMaterial({color:0x0a1420,emissive:0x2fe6c0,emissiveIntensity:1.1,roughness:.4});
tube([[-9.9,2.62,-3.7],[-4,5.12,-7.5],[4,6.32,-10.5],[12,5.72,-10]],.1,coolantMat,world,96);

/* extra future stops hardware: NVMe tower + PSU shroud corner */
const nvme=new THREE.Group();nvme.position.set(-17.5,0,7.5);world.add(nvme);
mesh(box(4.6,.4,1.6),M.blackPlastic,0,.35,0,nvme);
mesh(box(4.3,1.5,.16),M.pcb,0,1.25,0,nvme);mesh(box(4.3,.9,.3),M.alu,0,1.35,.25,nvme);
const psu=new THREE.Group();psu.position.set(19.5,0,9.5);world.add(psu);
mesh(box(4.6,2.6,3.4),M.darkMetal,0,1.3,0,psu);
makeFan(2.2,psu,0,1.35,1.78);
tube([[17.8,2.2,8.4],[13,3.8,7],[9.5,3.8,5.4]],.32,M.braid,world,64);

/* dust in the air */
const dustGeo=new THREE.BufferGeometry();const dn=650,dp=new Float32Array(dn*3);
for(let i=0;i<dn;i++){dp[i*3]=rnd(-25,25);dp[i*3+1]=rnd(.3,11);dp[i*3+2]=rnd(-14,14)}
dustGeo.setAttribute('position',new THREE.BufferAttribute(dp,3));
const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xaFC4ff,size:.055,transparent:true,opacity:.55,depthWrite:false}));
scene3d.add(dust);

/* ---------- current path: filament that lights as you scroll ---------- */
const stops=[
 {at:new THREE.Vector3(-11,1.7,-3),cam:new THREE.Vector3(-16.5,4.2,3.5)},
 {at:new THREE.Vector3(5,2.1,5),cam:new THREE.Vector3(10.5,3.4,13.5)},
 {at:new THREE.Vector3(16.5,2.7,-7),cam:new THREE.Vector3(10.5,4.6,1.5)},
 {at:new THREE.Vector3(.4,2.2,-8.5),cam:new THREE.Vector3(-5.5,4.8,-1.5)},
 {at:new THREE.Vector3(-17.5,1.3,7.5),cam:new THREE.Vector3(-22,4,14)},
 {at:new THREE.Vector3(19.5,1.4,9.5),cam:new THREE.Vector3(14,4.2,16.5)},
 {at:new THREE.Vector3(14,.9,9.5),cam:new THREE.Vector3(9,5,16)},
 {at:new THREE.Vector3(-7,.8,9),cam:new THREE.Vector3(-12,4.5,15.5)},
];
/* Broad, sinuous route: long sweeping curves, no right-angle zig-zags. */
const pathPts=[[-22,.45,11],[-20,.45,6],[-16.5,.5,0],[-11,1.15,-3],
 [-6.5,.55,.5],[-1.5,.75,4.6],[5,1.5,5.9],
 [9.5,.6,2],[13,.6,-2.8],[16.5,2.2,-6.8],
 [12.5,.55,-10.6],[6.5,.7,-10.2],[.4,1.7,-8.5],
 [-6,.5,-11.2],[-12.5,.45,-8.5],[-18,.5,-2],[-19.5,.6,3.5],[-17.5,.9,7.5],
 [-11,.45,11.3],[-2,.45,11.8],[7,.55,11],[14,.8,9.5],[19.5,1.3,9.5]];
const pathCurve=new THREE.CatmullRomCurve3(pathPts.map(p=>new THREE.Vector3(...p)),false,'centripetal');
const pathLen=pathCurve.getLength();
/* dim unlit trace bed */
const bed=mesh(new THREE.TubeGeometry(pathCurve,360,.085,8,false),
 new THREE.MeshStandardMaterial({color:0x1a2030,roughness:.4,metalness:.7,emissive:0x232c55,emissiveIntensity:.35}),0,0,0,world);
bed.castShadow=false;
/* lit filament: shader reveals up to uProgress, hot head */
const filamentMat=new THREE.ShaderMaterial({
 transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
 uniforms:{uP:{value:0},uTime:{value:0}},
 vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 vUv;uniform float uP;uniform float uTime;
  void main(){if(vUv.x>uP)discard;
   float head=smoothstep(.045,0.,uP-vUv.x);
   float pulse=.75+.25*sin(uTime*7.-vUv.x*220.);
   vec3 col=mix(vec3(.32,.38,1.),vec3(.75,.95,1.),head);
   float a=(.55+.45*pulse)+head*1.6;
   gl_FragColor=vec4(col*a,a);}`});
const filament=new THREE.Mesh(new THREE.TubeGeometry(pathCurve,420,.06,8,false),filamentMat);
world.add(filament);
const haloMat=filamentMat.clone();haloMat.uniforms={uP:filamentMat.uniforms.uP,uTime:filamentMat.uniforms.uTime};
const halo=new THREE.Mesh(new THREE.TubeGeometry(pathCurve,300,.17,8,false),haloMat);
halo.material.opacity=.35;world.add(halo);
/* branching arcs near the head */
const arcMat=new THREE.LineBasicMaterial({color:0xbdc9ff,transparent:true,opacity:.9,blending:THREE.AdditiveBlending});
const arcs=[];
for(let i=0;i<5;i++){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(7*3),3));
 const l=new THREE.Line(g,arcMat);l.frustumCulled=false;scene3d.add(l);arcs.push(l)}
function updateArcs(head,t){arcs.forEach((l,ai)=>{const pos=l.geometry.attributes.position;
 for(let i=0;i<7;i++){const f=i/6;const a=t*3+ai*1.7+f*4;
  pos.setXYZ(i,head.x+Math.cos(a)*f*.85,head.y+Math.sin(a*1.3)*f*.5+.12*f,head.z+Math.sin(a)*f*.85)}
 pos.needsUpdate=true})}

/* ---------- camera choreography: anchored to the current head ---------- */
/* Find each component's exact fraction along the filament path (monotonic). */
const stopFractions=[];{let last=0;const tmp=new THREE.Vector3();
 for(const stop of stops){let best=last,bd=1e9;
  for(let i=0;i<=1200;i++){const f=i/1200;if(f<last)continue;pathCurve.getPointAt(f,tmp);
   const d=tmp.distanceToSquared(stop.at);if(d<bd){bd=d;best=f}}
  stopFractions.push(best);last=best}}
/* Timeline: one phase per app + outro. In each app phase the current travels
   to the component (68% of the phase), then dwells on it (32%) while the
   camera slowly orbits. The outro lets the current finish the path. */
function timeline(p,n){
 const phases=n+1,seg=THREE.MathUtils.clamp(p,0,1)*phases;
 const phase=Math.min(phases-1,Math.floor(seg)),local=THREE.MathUtils.clamp(seg-phase,0,1);
 const frac=i=>stopFractions[i%stopFractions.length];
 if(phase<n){
  const from=phase===0?0:frac(phase-1),to=frac(phase);
  if(local<.8)return{travel:THREE.MathUtils.lerp(from,to,smooth(local/.8)),phase,local,dwell:0,stop:phase};
  return{travel:to,phase,local,dwell:(local-.8)/.2,stop:phase};
 }
 const from=frac(n-1);
 if(local<.78)return{travel:THREE.MathUtils.lerp(from,1,smooth(local/.78)),phase,local,dwell:0,stop:n-1};
 return{travel:1,phase,local,dwell:(local-.78)/.22,stop:n-1};
}
const smooth=x=>{x=THREE.MathUtils.clamp(x,0,1);return x*x*x*(x*(x*6-15)+10)};
const _head=new THREE.Vector3(),_tan=new THREE.Vector3(),_side=new THREE.Vector3(),_orbit=new THREE.Vector3(),_aim=new THREE.Vector3();
function poseAt(p,out){
 const n=journey().sceneCount||4;
 const tl=timeline(p,n);
 pathCurve.getPointAt(Math.min(tl.travel,.999),_head);
 pathCurve.getTangentAt(Math.min(tl.travel,.999),_tan);_tan.y=0;
 if(_tan.lengthSq()<.001)_tan.set(1,0,0);_tan.normalize();
 _side.set(-_tan.z,0,_tan.x);
 /* Camera rides with the impulse: behind + beside + above the head, with a
    continuously varying azimuth so angles change without jumps. Distance
    tightens on component dwells (slow orbit), widens only for intro/outro. */
 const introW=tl.phase===0?1-smooth(Math.min(1,tl.local/.8)):0;
 const outroW=tl.phase===n?smooth(tl.local):0;
 /* Close to the light while travelling; approaching a component the camera
    zooms BACK and orbits around it (never through it), then picks the
    current up again on the other side. */
 const approach=tl.phase<n
   ? (tl.dwell>0?1:smooth(THREE.MathUtils.clamp((tl.local-.55)/.25,0,1)))
   : 0;
 const dist=6.1+introW*4.5+outroW*11;
 const az=.38*Math.sin(p*Math.PI*1.35+.4);
 const back=Math.cos(az)*dist*.72,side=Math.sin(az)*dist*.72;
 out.cam.copy(_head)
  .addScaledVector(_tan,-back)
  .addScaledVector(_side,side);
 out.cam.y=_head.y+dist*.42+introW*2+outroW*5.5;
 out.cam.y+=Math.sin(performance.now()*.0004)*.1;
 out.at.copy(_head);
 if(approach>0){
  const stop=stops[tl.stop%stops.length];
  /* orbit pose: wide radius around the component, sweeping from the arrival
     side to the far side during the dwell, always outside the hardware */
  const dwellSweep=smooth(tl.dwell)*.95;
  const baseAng=Math.atan2(out.cam.z-stop.at.z,out.cam.x-stop.at.x);
  const ang=baseAng+dwellSweep*(tl.stop%2?-1:1);
  const radius=12.5;
  _orbit.set(stop.at.x+Math.cos(ang)*radius,stop.at.y+5.6,stop.at.z+Math.sin(ang)*radius);
  out.cam.lerp(_orbit,approach);
  /* keep the light head in frame: aim between head and component centre */
  _aim.copy(_head).lerp(stop.at,.45);
  out.at.lerp(_aim,approach);
 }
 return tl;
}
const pose={cam:new THREE.Vector3(),at:new THREE.Vector3()};
poseAt(0,pose);
const camPos=pose.cam.clone(),camAt=pose.at.clone();

function resize(){const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;
 renderer.setSize(w,h,false);camera.aspect=w/h;
 camera.fov=w<700?48:34;camera.updateProjectionMatrix()}
addEventListener('resize',resize);resize();

const clock=new THREE.Clock();
function frame(){
 requestAnimationFrame(frame);
 const t=clock.getElapsedTime();
 const p=journey().progress||0;
 const tl=poseAt(p,pose);
 camPos.lerp(pose.cam,reduced?1:.065);camAt.lerp(pose.at,reduced?1:.09);
 camera.position.copy(camPos);camera.lookAt(camAt);
 const travel=tl.travel;
 filamentMat.uniforms.uP.value=travel;filamentMat.uniforms.uTime.value=t;
 const head=pathCurve.getPointAt(Math.min(travel,.999));
 headLight.position.copy(head);headLight.position.y+=.7;
 headLight.intensity=travel>0&&travel<1?42:20;
 updateArcs(head,t);
 fans.forEach((f,i)=>{f.rotation.z-=(reduced?.004:.16+i*.012)});
 pumpRing.material.emissiveIntensity=2+Math.sin(t*3.2)*.8;
 coolantMat.emissiveIntensity=1+Math.sin(t*4.5)*.45;
 dust.rotation.y=t*.008;dust.position.y=Math.sin(t*.25)*.25;
 renderer.render(scene3d,camera);
 if(!canvas.classList.contains('on'))canvas.classList.add('on');
}
frame();
}else{canvas.classList.remove('on')}
