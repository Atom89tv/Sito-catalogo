const sec=document.getElementById('pcScroll'),art=document.querySelector('.pc-art'),title=document.getElementById('pcTitle'),sub=document.getElementById('pcSub'),bar=document.querySelector('.pc-progress'),cta=document.getElementById('pcCta'),hint=document.querySelector('.pc-hint');
let scenes=[['Giovanni’s Portfolio.','App locali, senza account. Scorri per scoprirle.']],target=0,current=0,scene=-1;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function setHeight(){const n=scenes.length;sec.style.height=reduced?'100svh':((n+1)*190)+'svh';measure()}
fetch('data/projects.json?v=11',{cache:'no-store'}).then(r=>r.json()).then(d=>{scenes=d.map(p=>[p.name+'.',p.description]);setHeight()}).catch(setHeight);
function measure(){const r=sec.getBoundingClientRect();target=Math.min(1,Math.max(0,-r.top/Math.max(1,sec.offsetHeight-innerHeight)))}
addEventListener('scroll',measure,{passive:true});addEventListener('resize',measure);
function frame(){current+=(target-current)*(reduced?1:.035);const p=current,n=scenes.length;
 art.style.transform=`scale(${1.06+p*.38}) translate3d(${-p*5}%,${p*2.4}%,0)`;
 art.style.filter=`brightness(${.9+p*.25}) saturate(${1+p*.2})`;
 bar.style.transform=`scaleX(${p})`;

 const next=Math.min(n-1,Math.floor(p*n));if(next!==scene){scene=next;title.textContent=scenes[scene][0];sub.textContent=scenes[scene][1];}
 const end=p>.965;cta.classList.toggle('on',end);hint.textContent=end?'Fine del viaggio':'Scorri · '+(scene+1)+' di '+n;
 requestAnimationFrame(frame)}setHeight();requestAnimationFrame(frame);
