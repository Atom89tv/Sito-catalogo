(function(){
'use strict';
var reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
var coarse=matchMedia('(pointer: coarse)').matches;
var lowPower=(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=2)||(navigator.deviceMemory&&navigator.deviceMemory<=2);
var root=document.documentElement;
/* Audio opt-in v25 — sound design cinematico, default off, nessun autoplay.
   La scossa si SENTE mentre viaggia: rumore filtrato + oscillatori detuned
   modulati da velocita' di scroll e progresso, pan stereo, decay a scroll
   fermo. Arrivo tappa = chime pentatonico, loader = shimmer crescente. */
var audioOn=false,audioCtx=null,masterGain=null,wetGain=null,noiseBuf=null;
var engine=null,shimmer=null,scrollIntensity=0,lastScrollSound=0,lastCrackle=0;
var heroProgress=0,loaderT=0,loaderActive=false,loaderSparkle=0,offTimer=0;
try{audioOn=localStorage.getItem('fxAudio')==='1';}catch(e){}
var btn=document.getElementById('fxAudioBtn');
function paintBtn(){if(!btn)return;btn.setAttribute('aria-pressed',audioOn?'true':'false');btn.textContent=audioOn?'🔊 Audio on':'🔇 Audio off';}
function clamp01(x){return Math.max(0,Math.min(1,x));}
function ensureCtx(){
  if(!audioCtx){
    var AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return Promise.resolve(null);
    audioCtx=new AC();
    masterGain=audioCtx.createGain();masterGain.gain.value=0.55;
    var comp=null;
    try{comp=audioCtx.createDynamicsCompressor();
      comp.threshold.value=-18;comp.ratio.value=6;comp.attack.value=0.004;comp.release.value=0.24;}catch(e){}
    if(comp){masterGain.connect(comp);comp.connect(audioCtx.destination);}
    else masterGain.connect(audioCtx.destination);
    /* Riverbero generato: impulso di rumore con decay esponenziale */
    try{
      var conv=audioCtx.createConvolver();
      var len=Math.floor(audioCtx.sampleRate*1.9),imp=audioCtx.createBuffer(2,len,audioCtx.sampleRate);
      for(var ch=0;ch<2;ch++){var d=imp.getChannelData(ch);
        for(var i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.6);}
      conv.buffer=imp;wetGain=audioCtx.createGain();wetGain.gain.value=0.20;
      wetGain.connect(conv);conv.connect(masterGain);
    }catch(e){wetGain=null;}
    /* Buffer di rumore "rosa" per whoosh/scossa */
    var nlen=audioCtx.sampleRate*2;noiseBuf=audioCtx.createBuffer(1,nlen,audioCtx.sampleRate);
    var nd=noiseBuf.getChannelData(0),last=0;
    for(var j=0;j<nlen;j++){var w=Math.random()*2-1;last=(last+0.04*w)/1.04;nd[j]=(last*3.2+w*0.22)*0.55;}
  }
  if(audioCtx.state==='running')return Promise.resolve(audioCtx);
  return audioCtx.resume().then(function(){return audioCtx;}).catch(function(){return audioCtx;});
}
function send(node,wet){node.connect(masterGain);if(wet&&wetGain){var g=audioCtx.createGain();g.gain.value=wet;node.connect(g);g.connect(wetGain);}}
function voice(ctx,f0,f1,dur,type,peak,delay,wet){
  var t=ctx.currentTime+(delay||0);
  var o=ctx.createOscillator(),g=ctx.createGain();
  o.type=type||'sine';
  o.frequency.setValueAtTime(Math.max(30,f0),t);
  if(f1&&f1!==f0)o.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t+dur);
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(peak,t+Math.min(0.05,dur*0.3));
  g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g);send(g,wet||0);
  o.start(t);o.stop(t+dur+0.08);
  o.onended=function(){try{o.disconnect();g.disconnect();}catch(e){}};
}
function noiseHit(ctx,freq,dur,peak,delay,q){
  var t=ctx.currentTime+(delay||0);
  var src=ctx.createBufferSource();src.buffer=noiseBuf;src.loop=true;
  var bp=ctx.createBiquadFilter();bp.type='bandpass';bp.frequency.value=freq;bp.Q.value=q||0.9;
  var g=ctx.createGain();
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(peak,t+dur*0.35);
  g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  src.connect(bp);bp.connect(g);send(g,0.35);
  src.start(t);src.stop(t+dur+0.05);
  src.onended=function(){try{src.disconnect();bp.disconnect();g.disconnect();}catch(e){}};
}
/* --- Motore continuo della scossa durante lo scroll --- */
function startEngine(ctx){
  if(engine)return engine;
  var pan=null;
  try{pan=ctx.createStereoPanner();}catch(e){}
  var out=pan||ctx.createGain();send(out,0.25);
  var src=ctx.createBufferSource();src.buffer=noiseBuf;src.loop=true;
  var band=ctx.createBiquadFilter();band.type='bandpass';band.frequency.value=720;band.Q.value=0.75;
  var nGain=ctx.createGain();nGain.gain.value=0;
  src.connect(band);band.connect(nGain);nGain.connect(out);src.start();
  var sub=ctx.createOscillator();sub.type='sawtooth';sub.frequency.value=58;
  var subFilter=ctx.createBiquadFilter();subFilter.type='lowpass';subFilter.frequency.value=240;
  var subGain=ctx.createGain();subGain.gain.value=0;
  sub.connect(subFilter);subFilter.connect(subGain);subGain.connect(out);sub.start();
  var harm=ctx.createOscillator();harm.type='sine';harm.frequency.value=233;
  var harm2=ctx.createOscillator();harm2.type='sine';harm2.frequency.value=235.5;
  var harmGain=ctx.createGain();harmGain.gain.value=0;
  harm.connect(harmGain);harm2.connect(harmGain);harmGain.connect(out);harm.start();harm2.start();
  engine={src:src,band:band,nGain:nGain,sub:sub,subGain:subGain,harm:harm,harm2:harm2,harmGain:harmGain,pan:pan};
  return engine;
}
function applyEngine(intensity,progress,dir){
  if(!engine||!audioCtx||audioCtx.state!=='running')return;
  var t=audioCtx.currentTime,i=clamp01(intensity);
  var freq=460+progress*850+i*1500+(dir<0?-140:140);
  engine.band.frequency.setTargetAtTime(Math.max(180,freq),t,0.09);
  engine.band.Q.setTargetAtTime(0.65+i*0.9,t,0.12);
  engine.nGain.gain.setTargetAtTime(i*0.17,t,0.085);
  engine.sub.frequency.setTargetAtTime(52+progress*34+i*38,t,0.11);
  engine.subGain.gain.setTargetAtTime(i*0.050,t,0.10);
  var hf=196+progress*260+i*180;
  engine.harm.frequency.setTargetAtTime(hf,t,0.11);
  engine.harm2.frequency.setTargetAtTime(hf*1.007,t,0.11);
  engine.harmGain.gain.setTargetAtTime(i*0.026,t,0.12);
  if(engine.pan&&engine.pan.pan)engine.pan.pan.setTargetAtTime(-0.62+progress*1.24,t,0.14);
}
function scrollSound(intensity,progress,dir){
  if(!audioOn||document.hidden)return;
  scrollIntensity=Math.max(scrollIntensity*0.55,clamp01(intensity));
  lastScrollSound=performance.now();
  var go=function(ctx){
    if(!ctx||ctx.state!=='running'||!audioOn)return;
    startEngine(ctx);applyEngine(scrollIntensity,progress,dir||1);
    /* Scintille elettriche solo quando la scossa corre forte */
    if(scrollIntensity>0.48&&performance.now()-lastCrackle>190&&Math.random()<0.6){
      lastCrackle=performance.now();
      noiseHit(ctx,2600+Math.random()*2200,0.07,0.028,0,2.4);
    }
  };
  if(audioCtx&&audioCtx.state==='running')go(audioCtx);else ensureCtx().then(go);
}
/* Decay: scroll fermo = scossa che si spegne, niente ronzio costante */
setInterval(function(){
  if(!audioOn||!engine||!audioCtx||audioCtx.state!=='running')return;
  if(performance.now()-lastScrollSound>130&&scrollIntensity>0.003){
    scrollIntensity*=0.52;applyEngine(scrollIntensity,heroProgress,1);
  }
},90);
/* --- Shimmer loader: particelle che convergono --- */
function startShimmer(ctx){
  if(shimmer)return shimmer;
  var src=ctx.createBufferSource();src.buffer=noiseBuf;src.loop=true;
  var bp=ctx.createBiquadFilter();bp.type='bandpass';bp.frequency.value=1100;bp.Q.value=1.6;
  var g=ctx.createGain();g.gain.value=0;
  src.connect(bp);bp.connect(g);send(g,0.6);src.start();
  var osc=ctx.createOscillator();osc.type='sine';osc.frequency.value=660;
  var og=ctx.createGain();og.gain.value=0;
  osc.connect(og);send(og,0.7);osc.start();
  shimmer={src:src,bp:bp,g:g,osc:osc,og:og};
  return shimmer;
}
function updateShimmer(t){
  if(!audioOn||document.hidden)return;
  var go=function(ctx){
    if(!ctx||ctx.state!=='running'||!audioOn)return;
    startShimmer(ctx);
    var now=ctx.currentTime;
    shimmer.bp.frequency.setTargetAtTime(900+t*2400,now,0.18);
    shimmer.g.gain.setTargetAtTime(0.012+t*0.055,now,0.20);
    shimmer.osc.frequency.setTargetAtTime(523*Math.pow(2,t*1.5),now,0.20);
    shimmer.og.gain.setTargetAtTime(0.006+t*0.020,now,0.20);
    var marks=[0.25,0.5,0.75,0.92],notes=[1046.5,1318.5,1568,2093];
    while(loaderSparkle<marks.length&&t>=marks[loaderSparkle]){
      voice(ctx,notes[loaderSparkle],notes[loaderSparkle],0.55,'sine',0.055,0,0.8);
      loaderSparkle++;
    }
  };
  if(audioCtx&&audioCtx.state==='running')go(audioCtx);else ensureCtx().then(go);
}
function stopShimmer(fade){
  if(!shimmer||!audioCtx)return;
  var s=shimmer;shimmer=null;var t=audioCtx.currentTime;
  try{
    s.g.gain.setTargetAtTime(0,t,fade||0.12);
    s.og.gain.setTargetAtTime(0,t,fade||0.12);
    setTimeout(function(){try{s.src.stop();s.osc.stop();}catch(e){}},700);
  }catch(e){}
}
var SCALES=[
  [523.25,659.25,783.99],[587.33,739.99,880.00],[659.25,783.99,987.77],
  [739.99,880.00,1108.73],[783.99,987.77,1174.66],[880.00,1108.73,1318.51]
];
function play(kind,arg){
  if(!audioOn)return;
  ensureCtx().then(function(ctx){
    if(!ctx||ctx.state!=='running'||!audioOn)return;
    if(kind==='confirm'){
      noiseHit(ctx,900,0.55,0.10,0,0.8);
      [523.25,659.25,783.99,1046.5].forEach(function(f,i){voice(ctx,f,f,0.75,'triangle',0.11,i*0.085,0.8);});
      voice(ctx,261.63,523.25,0.65,'sine',0.09,0,0.5);
    }else if(kind==='click'){
      noiseHit(ctx,2100,0.055,0.035,0,1.8);
      voice(ctx,1244,987,0.09,'sine',0.045,0,0.5);
    }else if(kind==='scene'){
      var scale=SCALES[Math.abs(arg||0)%SCALES.length];
      scale.forEach(function(f,i){voice(ctx,f,f,0.95,'triangle',0.085,i*0.075,0.9);});
      voice(ctx,scale[0]/2,scale[0]/2,0.8,'sine',0.055,0,0.6);
      noiseHit(ctx,1500,0.34,0.045,0,1.0);
    }else if(kind==='loader'){
      [523.25,659.25,783.99,1046.5,1318.5].forEach(function(f,i){voice(ctx,f,f,1.25,'triangle',0.09,i*0.09,1.0);});
      voice(ctx,130.81,261.63,1.0,'sine',0.10,0,0.7);
      noiseHit(ctx,2400,0.8,0.07,0.05,0.7);
    }
  });
}
if(btn){paintBtn();btn.addEventListener('click',function(){
  audioOn=!audioOn;try{localStorage.setItem('fxAudio',audioOn?'1':'0');}catch(e){}
  paintBtn();
  if(audioOn){
    if(offTimer){clearTimeout(offTimer);offTimer=0;}
    ensureCtx().then(function(ctx){
      if(!ctx||!audioOn)return;
      if(masterGain)masterGain.gain.setTargetAtTime(0.55,ctx.currentTime,0.06);
      play('confirm');
      if(loaderActive)updateShimmer(loaderT);
    });
  }else{
    scrollIntensity=0;stopShimmer(0.08);
    if(audioCtx&&audioCtx.state==='running'){
      applyEngine(0,heroProgress,1);
      if(masterGain)masterGain.gain.setTargetAtTime(0.0001,audioCtx.currentTime,0.09);
      offTimer=setTimeout(function(){
        if(!audioOn&&audioCtx&&audioCtx.state==='running')audioCtx.suspend();
      },380);
    }
  }
});}
/* Sblocco mobile al primo tocco se audio era gia' on; riprende shimmer loader */
document.addEventListener('pointerdown',function(){
  if(!audioOn)return;
  ensureCtx().then(function(ctx){
    if(ctx&&ctx.state==='running'&&masterGain)masterGain.gain.setTargetAtTime(0.55,ctx.currentTime,0.06);
    if(loaderActive)updateShimmer(loaderT);
  });
},{passive:true});
document.addEventListener('click',function(e){
  if(!audioOn)return;var t=e.target.closest&&e.target.closest('a,button,.card');
  if(t&&t.id!=='fxAudioBtn')play('click');
},{passive:true});
window.addEventListener('hero-scene',function(e){
  play('scene',(e.detail&&e.detail.index)||0);
});
window.addEventListener('hero-progress',function(e){
  var d=e.detail||{};heroProgress=clamp01(d.progress||0);
  if(!d.inHero)return;
  var v=Math.abs(d.velocity||0); /* progresso al secondo */
  scrollSound(clamp01(v*5.2),heroProgress,d.direction||1);
});
/* Scroll catalogo (oltre la Hero): whoosh piu' leggero, solo in movimento */
var lastScrollY=window.scrollY||0,lastScrollT=performance.now();
window.addEventListener('scroll',function(){
  var now=performance.now(),y=window.scrollY||0;
  var dt=Math.max(16,now-lastScrollT),v=Math.abs(y-lastScrollY)/(dt/1000);
  var dir=y>=lastScrollY?1:-1;lastScrollY=y;lastScrollT=now;
  if(heroProgress<0.995)return; /* in Hero comanda hero-progress */
  scrollSound(clamp01(v/2600)*0.5,0.5,dir);
},{passive:true});
window.addEventListener('fx-loader-start',function(){
  loaderActive=true;loaderT=0;loaderSparkle=0;
  if(audioOn)updateShimmer(0);
});
window.addEventListener('fx-loader-progress',function(e){
  loaderActive=true;loaderT=clamp01((e.detail&&e.detail.t)||0);
  if(audioOn)updateShimmer(loaderT);
});
window.addEventListener('fx-loader-complete',function(){
  loaderActive=false;loaderT=1;stopShimmer(0.16);play('loader');
});
document.addEventListener('visibilitychange',function(){
  if(document.hidden){
    scrollIntensity=0;
    if(engine)applyEngine(0,heroProgress,1);
    stopShimmer(0.05);
    if(audioCtx&&audioCtx.state==='running')audioCtx.suspend();
  }else if(audioOn){
    ensureCtx().then(function(){
      if(loaderActive)updateShimmer(loaderT);
    });
  }
});
window.__fxAudio={play:play,scrollSound:scrollSound,
  state:function(){return{on:audioOn,ctx:audioCtx?audioCtx.state:'none',
    engine:!!engine,shimmer:!!shimmer,intensity:scrollIntensity,heroProgress:heroProgress};}};

if(reduced)return;

/* Parallasse + epicentro glow con damping */
var glow=document.createElement('div');glow.className='fx-glow';glow.setAttribute('aria-hidden','true');document.body.appendChild(glow);
var tx=0,ty=0,cx=0,cy=0,gx=innerWidth/2,gy=innerHeight/2,txp=gx,typ=gy,hasPointer=false;
function onPoint(x,y){
  hasPointer=true;txp=x;typ=y;
  tx=Math.max(-1,Math.min(1,(x/innerWidth-.5)*2));
  ty=Math.max(-1,Math.min(1,(y/innerHeight-.5)*2));
  glow.classList.add('on');
}
addEventListener('pointermove',function(e){if(e.pointerType==='mouse'||e.pointerType==='pen')onPoint(e.clientX,e.clientY);},{passive:true});
var stage=document.querySelector('.pc-stage');
if(stage)stage.addEventListener('touchmove',function(e){
  var t=e.touches&&e.touches[0];if(t)onPoint(t.clientX,t.clientY);
},{passive:true});

/* Scia elettrica sottile, solo mouse desktop */
var trail=null,tctx=null,trailPts=[];
if(!coarse&&!lowPower){
  trail=document.createElement('canvas');trail.id='fxTrail';trail.setAttribute('aria-hidden','true');document.body.appendChild(trail);
  tctx=trail.getContext('2d');
  var sizeTrail=function(){trail.width=Math.min(innerWidth,1600);trail.height=Math.min(innerHeight,1200);};
  sizeTrail();addEventListener('resize',sizeTrail,{passive:true});
  addEventListener('pointermove',function(e){
    if(e.pointerType!=='mouse')return;
    trailPts.push({x:e.clientX,y:e.clientY,t:performance.now()});
    if(trailPts.length>26)trailPts.shift();
  },{passive:true});
}
function drawTrail(now){
  if(!tctx)return;
  tctx.clearRect(0,0,trail.width,trail.height);
  trailPts=trailPts.filter(function(p){return now-p.t<420;});
  if(trailPts.length<2)return;
  tctx.lineCap='round';tctx.lineJoin='round';
  for(var i=1;i<trailPts.length;i++){
    var a=trailPts[i-1],b=trailPts[i],k=i/trailPts.length;
    tctx.strokeStyle='rgba(57,230,195,'+(0.20*k)+')';
    tctx.lineWidth=1+2.2*k;tctx.shadowColor='rgba(56,189,248,.8)';tctx.shadowBlur=8*k;
    tctx.beginPath();tctx.moveTo(a.x,a.y);tctx.lineTo(b.x,b.y);tctx.stroke();
  }
  tctx.shadowBlur=0;
}

/* Particelle interattive in Hero, cap mobile, pausa fuori viewport */
var pCanvas=document.getElementById('fxParticles'),pctx=pCanvas&&pCanvas.getContext('2d');
var parts=[],pVisible=true,pW=0,pH=0,lastFrame=0;
function sizeParticles(){
  if(!pCanvas)return;
  var r=pCanvas.parentElement.getBoundingClientRect();
  var dpr=Math.min(devicePixelRatio||1,1.5);
  pW=r.width;pH=r.height;pCanvas.width=pW*dpr;pCanvas.height=pH*dpr;
  pctx.setTransform(dpr,0,0,dpr,0,0);
  var n=lowPower?18:(coarse?34:64);
  parts=[];for(var i=0;i<n;i++)parts.push({x:Math.random()*pW,y:Math.random()*pH,vx:(Math.random()-.5)*.22,vy:(Math.random()-.5)*.22,r:Math.random()*1.7+.6,hue:Math.random()<.6?'56,189,248':'57,230,195'});
}
if(pCanvas){
  sizeParticles();addEventListener('resize',sizeParticles,{passive:true});
  if('IntersectionObserver' in window)new IntersectionObserver(function(es){pVisible=es[0].isIntersecting;}).observe(pCanvas);
}
function drawParticles(now){
  if(!pctx||!pVisible||document.hidden)return;
  if(now-lastFrame<33)return;lastFrame=now;
  pctx.clearRect(0,0,pW,pH);
  var rect=pCanvas.getBoundingClientRect();
  var mx=txp-rect.left,my=typ-rect.top;
  for(var i=0;i<parts.length;i++){
    var p=parts[i];
    var dx=p.x-mx,dy=p.y-my,d2=dx*dx+dy*dy;
    if(hasPointer&&d2<15000&&d2>1){var d=Math.sqrt(d2),f=(122-d)/122*.05;p.vx+=dx/d*f;p.vy+=dy/d*f;}
    p.vx*=.985;p.vy*=.985;p.x+=p.vx;p.y+=p.vy;
    if(p.x<0)p.x=pW;if(p.x>pW)p.x=0;if(p.y<0)p.y=pH;if(p.y>pH)p.y=0;
    pctx.fillStyle='rgba('+p.hue+',.75)';
    pctx.beginPath();pctx.arc(p.x,p.y,p.r,0,6.283);pctx.fill();
  }
}

/* Card: tilt magnetico desktop, highlight touch mobile */
function bindCards(){
  document.querySelectorAll('.card:not([data-fx])').forEach(function(card){
    card.dataset.fx='1';
    card.addEventListener('pointermove',function(e){
      var r=card.getBoundingClientRect();
      var x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
      card.style.setProperty('--mx',(x*100)+'%');card.style.setProperty('--my',(y*100)+'%');
      if(e.pointerType==='mouse'&&!lowPower){
        card.classList.add('fx-tilting');
        card.style.transform='perspective(900px) rotateX('+((.5-y)*5)+'deg) rotateY('+((x-.5)*6)+'deg) translateY(-4px)';
      }else card.classList.add('fx-touch');
    },{passive:true});
    card.addEventListener('pointerleave',function(){
      card.classList.remove('fx-tilting','fx-touch');card.style.transform='';
    },{passive:true});
    card.addEventListener('pointerup',function(){card.classList.remove('fx-touch');},{passive:true});
  });
}
bindCards();
var cardsBox=document.getElementById('cards');
if(cardsBox&&'MutationObserver' in window)new MutationObserver(bindCards).observe(cardsBox,{childList:true});

function loop(now){
  cx+=(tx-cx)*.055;cy+=(ty-cy)*.055;
  root.style.setProperty('--px',cx.toFixed(4));
  root.style.setProperty('--py',cy.toFixed(4));
  gx+=(txp-gx)*.12;gy+=(typ-gy)*.12;
  glow.style.left=gx+'px';glow.style.top=gy+'px';
  drawTrail(now||performance.now());
  drawParticles(now||performance.now());
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
})();
