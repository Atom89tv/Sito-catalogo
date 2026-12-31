/* Loader 3D v25 — particelle campionate dal logo GC che si compongono in spazio 3D */
(function(){
'use strict';
var loader=document.getElementById('fxLoader');
if(!loader)return;
var root=document.documentElement;
var reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
var coarse=matchMedia('(pointer: coarse)').matches;
var lowPower=(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=2)||(navigator.deviceMemory&&navigator.deviceMemory<=2);
var force=location.search.indexOf('loader=1')>-1;
var seen=false;
try{seen=!!sessionStorage.getItem('fxLoaderSeen');}catch(e){}
if(reduced||(seen&&!force)){loader.remove();root.classList.add('fx-loader-skip');return;}
try{sessionStorage.setItem('fxLoaderSeen','1');}catch(e){}

var pct=document.getElementById('fxLoaderPct');
var skip=document.getElementById('fxLoaderSkip');
var canvas=document.getElementById('fxLoaderCanvas');
var finalImg=loader.querySelector('.fx-loader__final');
var DURATION=4500;
var finished=false,raf=0,start=performance.now(),pausedAt=0,pauseTotal=0,lastAudioEmit=0;
try{window.dispatchEvent(new CustomEvent('fx-loader-start'));}catch(e){}
var particles=[],links=[],ctx=null,W=0,H=0,dpr=1,ready=false;

function finish(){
  if(finished)return;finished=true;
  loader.style.setProperty('--load','1');
  loader.classList.add('fx-loader--assembled');
  if(pct)pct.textContent='100%';
  try{window.dispatchEvent(new CustomEvent('fx-loader-complete'));}catch(e){}
  setTimeout(function(){
    loader.classList.add('fx-loader--done');
    setTimeout(cleanup,720);
  },420);
}
function cleanup(){
  cancelAnimationFrame(raf);
  document.removeEventListener('visibilitychange',onVis);
  removeEventListener('resize',resize);
  if(loader.parentNode)loader.remove();
}
function onVis(){
  if(document.hidden){pausedAt=performance.now();}
  else if(pausedAt){pauseTotal+=performance.now()-pausedAt;pausedAt=0;}
}
document.addEventListener('visibilitychange',onVis);
if(skip)skip.addEventListener('click',finish);
setTimeout(finish,DURATION+1800); /* fallback anti-blocco */

function resize(){
  if(!canvas||!ctx)return;
  var r=canvas.getBoundingClientRect();
  dpr=Math.min(devicePixelRatio||1,lowPower?1:1.5);
  W=Math.max(280,r.width);H=Math.max(280,r.height);
  canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);
}
addEventListener('resize',resize,{passive:true});

function easeOutCubic(x){return 1-Math.pow(1-x,3);}
function easeInOut(x){return x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;}
function clamp01(x){return Math.max(0,Math.min(1,x));}

function buildParticles(img){
  var S=260;
  var off=document.createElement('canvas');off.width=S;off.height=S;
  var octx=off.getContext('2d',{willReadFrequently:true});
  if(!octx)throw new Error('no 2d');
  octx.drawImage(img,0,0,S,S);
  var data=octx.getImageData(0,0,S,S).data;
  var candidates=[];
  for(var y=0;y<S;y+=2){
    for(var x=0;x<S;x+=2){
      var i=(y*S+x)*4,r=data[i],g=data[i+1],b=data[i+2];
      var lum=(r*0.2126+g*0.7152+b*0.0722);
      var mx=Math.max(r,g,b);
      if(lum>42&&mx>72){
        candidates.push({x:x,y:y,r:r,g:g,b:b,lum:lum});
      }
    }
  }
  if(candidates.length<80)throw new Error('logo sample empty');
  var target=lowPower?750:(coarse?1450:2400);
  var step=Math.max(1,candidates.length/target);
  particles=[];
  for(var k=0;k<candidates.length&&particles.length<target;k+=step){
    var c=candidates[Math.floor(k)];
    var tx=(c.x/S-0.5)*2,ty=(c.y/S-0.5)*2;
    var depth=(c.lum/255-0.45)*0.55+(Math.random()-0.5)*0.22;
    var ang=Math.random()*Math.PI*2;
    var rad=1.25+Math.random()*1.55;
    particles.push({
      tx:tx,ty:ty,tz:depth,
      sx:Math.cos(ang)*rad,sy:(Math.random()-0.5)*2.6,sz:(Math.random()-0.5)*2.8,
      delay:Math.random()*0.34,
      size:0.75+(c.lum/255)*1.85,
      r:Math.min(255,Math.round(c.r*1.25+28)),
      g:Math.min(255,Math.round(c.g*1.18+34)),
      b:Math.min(255,Math.round(c.b*1.12+42)),
      phase:Math.random()*Math.PI*2,
      px:0,py:0,scale:1,alpha:0
    });
  }
  /* Collegamenti circuito: coppie vicine nel logo, disegnate quando quasi composto */
  links=[];
  for(var a=0;a<particles.length;a+=7){
    var best=-1,bestD=0.018;
    for(var j=a+1;j<Math.min(particles.length,a+90);j++){
      var dx=particles[a].tx-particles[j].tx,dy=particles[a].ty-particles[j].ty;
      var d=dx*dx+dy*dy;
      if(d>0.0008&&d<bestD){bestD=d;best=j;}
    }
    if(best>-1)links.push([a,best]);
  }
  ready=true;
}

function draw(now){
  if(finished)return;
  raf=requestAnimationFrame(draw);
  if(document.hidden)return;
  var elapsed=now-start-pauseTotal;
  var t=clamp01(elapsed/DURATION);
  var pctVal=Math.round(t*100);
  loader.style.setProperty('--load',t.toFixed(4));
  if(pct)pct.textContent=pctVal+'%';
  if(now-lastAudioEmit>=110){lastAudioEmit=now;
    try{window.dispatchEvent(new CustomEvent('fx-loader-progress',{detail:{t:t}}));}catch(e){}}
  if(t>=1){drawFrame(1,now);finish();return;}
  drawFrame(t,now);
}

function drawFrame(t,now){
  if(!ctx||!ready)return;
  ctx.clearRect(0,0,W,H);
  var cx=W/2,cy=H/2;
  var base=Math.min(W,H)*0.39;
  /* alone centrale che cresce con la composizione */
  var glowR=base*(0.55+t*1.05);
  var grad=ctx.createRadialGradient(cx,cy,0,cx,cy,glowR);
  grad.addColorStop(0,'rgba(125,249,255,'+(0.05+t*0.20)+')');
  grad.addColorStop(0.42,'rgba(56,189,248,'+(0.03+t*0.10)+')');
  grad.addColorStop(1,'rgba(56,189,248,0)');
  ctx.fillStyle=grad;ctx.beginPath();ctx.arc(cx,cy,glowR,0,6.283);ctx.fill();

  var settle=easeInOut(clamp01((t-0.62)/0.34));
  var yaw=Math.sin(t*Math.PI*1.15)*0.52*(1-settle)+Math.sin(now*0.00045)*0.05*(1-t);
  var pitch=Math.cos(t*Math.PI*0.9)*0.20*(1-settle);
  var cyaw=Math.cos(yaw),syaw=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  var pulse=t>0.84?Math.sin((t-0.84)/0.16*Math.PI):0;

  ctx.globalCompositeOperation='lighter';
  for(var i=0;i<particles.length;i++){
    var p=particles[i];
    var local=clamp01((t-p.delay*0.72)/(0.78-p.delay*0.35));
    var e=easeOutCubic(local);
    var swirl=(1-e)*0.55;
    var sx=p.sx*Math.cos(swirl+now*0.00012)-p.sz*Math.sin(swirl);
    var sz=p.sx*Math.sin(swirl)+p.sz*Math.cos(swirl+now*0.00012);
    var x=sx+(p.tx-sx)*e;
    var y=p.sy+(p.ty-p.sy)*e+Math.sin(now*0.0012+p.phase)*0.012*(1-e*0.6);
    var z=sz+(p.tz-sz)*e;
    /* rotazione camera 3D */
    var x1=x*cyaw+z*syaw;
    var z1=-x*syaw+z*cyaw;
    var y1=y*cp-z1*sp;
    var z2=y*sp+z1*cp;
    var persp=2.65/(2.65+z2);
    p.px=cx+x1*base*persp;
    p.py=cy+y1*base*persp;
    p.scale=persp;
    p.alpha=(0.18+0.82*e)*(0.55+0.45*persp);
    p.e=e;
  }
  /* linee circuito */
  if(t>0.42){
    ctx.lineWidth=1;
    for(var l=0;l<links.length;l++){
      var A=particles[links[l][0]],B=particles[links[l][1]];
      var la=Math.min(A.e,B.e);
      if(la<0.72)continue;
      ctx.strokeStyle='rgba(57,230,195,'+((la-0.72)*0.55)+')';
      ctx.beginPath();ctx.moveTo(A.px,A.py);ctx.lineTo(B.px,B.py);ctx.stroke();
    }
  }
  /* particelle, ordinate grossolanamente per profondita tramite scale */
  for(var n=0;n<particles.length;n++){
    var q=particles[n];
    var rad=q.size*q.scale*(0.82+q.e*0.42+pulse*0.35);
    ctx.fillStyle='rgba('+q.r+','+q.g+','+q.b+','+Math.min(1,q.alpha)+')';
    ctx.beginPath();ctx.arc(q.px,q.py,Math.max(0.45,rad),0,6.283);ctx.fill();
  }
  /* impulso centrale finale */
  if(pulse>0){
    var ir=8+pulse*base*0.72;
    var ig=ctx.createRadialGradient(cx,cy,0,cx,cy,ir);
    ig.addColorStop(0,'rgba(255,255,255,'+(0.75*pulse)+')');
    ig.addColorStop(0.25,'rgba(125,249,255,'+(0.42*pulse)+')');
    ig.addColorStop(1,'rgba(57,230,195,0)');
    ctx.fillStyle=ig;ctx.beginPath();ctx.arc(cx,cy,ir,0,6.283);ctx.fill();
    ctx.strokeStyle='rgba(165,243,252,'+(0.55*pulse)+')';
    ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(cx,cy,ir*0.82,0,6.283);ctx.stroke();
  }
  ctx.globalCompositeOperation='source-over';
  if(finalImg){
    var fo=clamp01((t-0.88)/0.12);
    finalImg.style.opacity=(fo*0.96).toFixed(3);
    finalImg.style.transform='scale('+(0.965+fo*0.035)+')';
    canvas.style.opacity=(1-fo*0.72).toFixed(3);
  }
}

try{
  if(!canvas)throw new Error('no canvas');
  ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('no ctx');
  resize();
  var img=new Image();
  img.onload=function(){
    try{
      buildParticles(img);
      loader.classList.add('fx-loader--3d');
      start=performance.now();pauseTotal=0;
      raf=requestAnimationFrame(draw);
    }catch(err){
      loader.classList.add('fx-loader--fallback');
      start=performance.now();
      raf=requestAnimationFrame(function tick(now){
        if(finished)return;
        var t=clamp01((now-start)/DURATION);
        loader.style.setProperty('--load',t.toFixed(4));
        if(pct)pct.textContent=Math.round(t*100)+'%';
        if(t<1)raf=requestAnimationFrame(tick);else finish();
      });
    }
  };
  img.onerror=function(){
    loader.classList.add('fx-loader--fallback');
    start=performance.now();
    raf=requestAnimationFrame(function tick(now){
      if(finished)return;
      var t=clamp01((now-start)/DURATION);
      loader.style.setProperty('--load',t.toFixed(4));
      if(pct)pct.textContent=Math.round(t*100)+'%';
      if(t<1)raf=requestAnimationFrame(tick);else finish();
    });
  };
  img.src='assets/logo-gc.webp?v=25';
}catch(err){
  loader.classList.add('fx-loader--fallback');
}
})();
