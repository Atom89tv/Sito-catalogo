(function(){
 var sec=document.getElementById('pcScroll'),title=document.getElementById('pcTitle'),sub=document.getElementById('pcSub');
 var bar=document.querySelector('.pc-progress'),cta=document.getElementById('pcCta'),hint=document.querySelector('.pc-hint'),appCta=document.getElementById('pcAppCta'),appLink=document.getElementById('pcAppLink');
 var reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 var scenes=[
  ['PDF Creator.','Fotografa o importa documenti, sistema pagine e angoli, poi crea e condividi un PDF A4.','app/foglio-pronto/'],
  ['Voice to Text.','Registra una nota vocale e trasformala in testo ordinato con etichette, pronto da cercare e condividere.',null],
  ['Budget Casa.','Segna entrate, spese e bollette, controlla quanto resta e metti da parte soldi nel salvadanaio.','app/quanto-resta/'],
  ['Lumì.','Gioco virtual pet pixel art: scegli un animaletto e nutrilo, fallo giocare, lavalo e mettilo a dormire.','app/pocket-pet/'],
  ['Ping Play.','Giocchi con l\'hotspot del telefono? Misura il ping, trova il punto migliore in casa e segui la checklist anti-lag per la PlayStation.','app/ping-play/']
 ];
 var current=0,shown=-1,lastEmit=0,lastP=0,lastT=performance.now(),vel=0;
 window.HeroJourney={progress:0,sceneCount:scenes.length,version:'v25'};
 function setHeight(){sec.style.height=reduced?'100svh':((scenes.length+1)*330)+'svh';window.HeroJourney.sceneCount=scenes.length}
 function rawProgress(){var r=sec.getBoundingClientRect();var span=Math.max(1,sec.offsetHeight-window.innerHeight);return Math.min(1,Math.max(0,-r.top/span))}
 function apply(p){
   window.HeroJourney.progress=p;
   if(bar)bar.style.transform='scaleX('+p+')';
   var phase=p*(scenes.length+1);
   var idx=Math.min(scenes.length-1,Math.max(0,Math.floor(phase)));
   if(idx!==shown){var firstShown=shown<0;shown=idx;if(!firstShown)window.dispatchEvent(new CustomEvent('hero-scene',{detail:{index:idx}}));title.textContent=scenes[idx][0];sub.textContent=scenes[idx][1];
     if(appLink){var url=scenes[idx][2];if(url){appLink.href=url;appLink.textContent='Apri app';appLink.removeAttribute('aria-disabled');appLink.classList.remove('is-disabled')}else{appLink.removeAttribute('href');appLink.textContent='In preparazione';appLink.setAttribute('aria-disabled','true');appLink.classList.add('is-disabled')}}}
   var end=p>.94;
   var dwell=reduced||((phase-idx)>.68&&phase<scenes.length);
   if(appCta)appCta.classList.toggle('on',dwell&&!end);
   if(cta)cta.classList.toggle('on',end||reduced);
   if(hint)hint.textContent=end?'Fine del viaggio · Catalogo':('Scorri · '+(idx+1)+' di '+scenes.length);
 }
 function loop(){var target=rawProgress();current+=(target-current)*(reduced?1:.065);if(Math.abs(target-current)<.0005)current=target;apply(current);
   var now=performance.now(),dt=Math.max(1,now-lastT);
   var inst=(current-lastP)/(dt/1000);vel=vel*0.72+inst*0.28;lastP=current;lastT=now;
   if(now-lastEmit>=48){lastEmit=now;
     var r=sec.getBoundingClientRect();
     window.dispatchEvent(new CustomEvent('hero-progress',{detail:{
       progress:current,velocity:vel,direction:vel<0?-1:1,
       index:shown,inHero:r.bottom>0&&r.top<window.innerHeight}}));}
   requestAnimationFrame(loop)}
 setHeight();apply(0);loop();
 window.addEventListener('resize',setHeight,{passive:true});
 fetch('data/projects.json?v=25',{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json()}).then(function(d){
   if(Array.isArray(d)&&d.length){scenes=d.map(function(p){return [p.name+'.',p.description||'',p.url||null]});shown=-1;setHeight();apply(current)}
 }).catch(function(){/* fallback scenes above stay active */});
})();
