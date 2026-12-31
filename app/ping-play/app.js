'use strict';
const $=id=>document.getElementById(id);
const store={
  get(k,d){try{const v=localStorage.getItem('pingPlay.'+k);return v?JSON.parse(v):d}catch(e){return d}},
  set(k,v){try{localStorage.setItem('pingPlay.'+k,JSON.stringify(v))}catch(e){}}
};
let lastTest=null, busy=false;

function verdict(avg,jitter,loss){
  if(avg==null)return 'test fallito: controlla la connessione';
  if(loss>=25)return 'connessione a singhiozzo: troppi campioni persi';
  if(avg<40&&jitter<12)return 'ottimo per giocare 🎮';
  if(avg<70&&jitter<20)return 'buono: si gioca bene';
  if(avg<110)return 'giocabile, ma il lag si sente';
  return 'difficile: prova un altro punto o la checklist';
}
function statsOf(samples,total){
  const ok=samples.filter(x=>x!=null);
  if(!ok.length)return{avg:null,min:null,max:null,jitter:null,loss:100,n:0,total};
  const avg=ok.reduce((a,b)=>a+b,0)/ok.length;
  let jit=0;for(let i=1;i<ok.length;i++)jit+=Math.abs(ok[i]-ok[i-1]);
  jit=ok.length>1?jit/(ok.length-1):0;
  return{avg:Math.round(avg),min:Math.round(Math.min(...ok)),max:Math.round(Math.max(...ok)),
    jitter:Math.round(jit),loss:Math.round((total-ok.length)/total*100),n:ok.length,total};
}
async function pingOnce(){
  const ctrl=new AbortController();const t=setTimeout(()=>ctrl.abort(),4000);
  const t0=performance.now();
  try{
    const r=await fetch('../../data/projects.json?ping='+Date.now()+'-'+Math.random(),{cache:'no-store',signal:ctrl.signal});
    await r.text();
    clearTimeout(t);
    return r.ok?performance.now()-t0:null;
  }catch(e){clearTimeout(t);return null}
}
async function runPing(n,onSample){
  const samples=[];
  for(let i=0;i<n;i++){
    const v=await pingOnce();samples.push(v);
    if(onSample)onSample(samples.slice(),i+1,n);
    if(i<n-1)await new Promise(r=>setTimeout(r,150));
  }
  return statsOf(samples,n);
}

/* Download / Upload reali */
const fmt=v=>v==null?'—':v.toFixed(1).replace('.',',');
function modeSizes(){
  const full=$('testMode')&&$('testMode').value==='full';
  return full?{down:8*1024*1024,up:3*1024*1024,label:'completo'}:{down:3*1024*1024,up:1*1024*1024,label:'leggero'};
}
async function measureDownload(targetBytes,onProgress){
  // Server LibreSpeed pubblico ad Amsterdam (Sharktech, CORS aperto):
  // garbage.php?ckSize=N invia N MiB casuali. Flussi paralleli, byte contati.
  const totalMiB=Math.max(1,Math.round(targetBytes/(1024*1024)));
  const streams=totalMiB>=8?4:3;
  const perStream=Math.max(1,Math.round(totalMiB/streams));
  let bytes=0,firstAt=null;
  const one=async(idx)=>{
    const ctrl=new AbortController();const killer=setTimeout(()=>ctrl.abort(),60000);
    try{
      const r=await fetch('https://amsspeed.sharktech.net/backend/garbage.php?ckSize='+perStream+'&r='+Date.now()+'-'+idx,
        {cache:'no-store',signal:ctrl.signal});
      if(!r.ok||!r.body)throw new Error('download http '+r.status);
      const reader=r.body.getReader();
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        if(firstAt===null)firstAt=performance.now();
        bytes+=value.byteLength;
        if(onProgress)onProgress(Math.min(bytes,targetBytes),targetBytes);
      }
    }finally{clearTimeout(killer)}
  };
  await Promise.all(Array.from({length:streams},(_,i)=>one(i)));
  const sec=((performance.now()-(firstAt??performance.now()))/1000);
  if(bytes<200000||sec<=0)throw new Error('download troppo corto');
  return Math.round(bytes*8/sec/1e6*10)/10;
}
async function measureUpload(targetBytes,onProgress){
  // Server LibreSpeed pubblico (Clouvider, Francoforte): riceve e scarta.
  // no-cors: il browser invia davvero i byte; la risposta è opaca ma arriva
  // solo quando il server ha ricevuto tutto, quindi il tempo è la misura.
  const chunk=new Uint8Array(256*1024);
  for(let i=0;i<chunk.length;i++)chunk[i]=(i*31+17)%251;
  const parts=[];let made=0;
  while(made<targetBytes){const n=Math.min(chunk.length,targetBytes-made);parts.push(chunk.subarray(0,n));made+=n}
  const blob=new Blob(parts,{type:'text/plain'});
  const ctrl=new AbortController();const killer=setTimeout(()=>ctrl.abort(),90000);
  const t0=performance.now();
  try{
    if(onProgress)onProgress(0,targetBytes);
    await fetch('https://fra.speedtest.clouvider.net/backend/empty.php?ul='+Date.now(),
      {method:'POST',mode:'no-cors',body:blob,cache:'no-store',signal:ctrl.signal,
       headers:{'Content-Type':'text/plain'}});
    const sec=(performance.now()-t0)/1000;
    if(onProgress)onProgress(targetBytes,targetBytes);
    if(sec<=0)throw new Error('upload troppo corto');
    return Math.round(targetBytes*8/sec/1e6*10)/10;
  }finally{clearTimeout(killer)}
}
function showSpeeds(down,up){
  $('bigDown').textContent=fmt(down);
  $('bigUp').textContent=fmt(up);
}
async function runFullTest(onPhase){
  const sizes=modeSizes();
  if(onPhase)onPhase('ping',0,20);
  const s=await runPing(20,(samples,i,n)=>{drawBars(samples);showStats(statsOf(samples,n));if(onPhase)onPhase('ping',i,n)});
  showStats(s);
  let down=null,up=null,downErr=null,upErr=null;
  try{
    if(onPhase)onPhase('download',0,sizes.down);
    down=await measureDownload(sizes.down,(b,t)=>{if(onPhase)onPhase('download',b,t)});
  }catch(e){downErr=e.message}
  showSpeeds(down,up);
  try{
    if(onPhase)onPhase('upload',0,sizes.up);
    up=await measureUpload(sizes.up,(b,t)=>{if(onPhase)onPhase('upload',b,t)});
  }catch(e){upErr=e.message}
  showSpeeds(down,up);
  return Object.assign({},s,{down,up,downErr,upErr,mode:sizes.label,at:Date.now()});
}
function phaseText(phase,i,n){
  if(phase==='ping')return 'Ping… '+i+' / '+n;
  if(phase==='download')return '⬇ Download… '+Math.round(i/n*100)+'%';
  return '⬆ Upload… (invio dati)';
}

function drawBars(samples){
  const max=Math.max(120,...samples.filter(x=>x!=null));
  $('bars').innerHTML=samples.map(v=>v==null
    ?'<i class="bad" style="height:100%"></i>'
    :'<i class="'+(v>110?'bad':'')+'" style="height:'+Math.max(6,Math.round(v/max*100))+'%"></i>').join('');
}
function showStats(s){
  $('bigPing').textContent=s.avg==null?'—':s.avg;
  $('bigVerdict').textContent=verdict(s.avg,s.jitter,s.loss);
  $('stAvg').textContent=s.avg==null?'—':s.avg+' ms';
  $('stMin').textContent=s.min==null?'—':s.min+' ms';
  $('stMax').textContent=s.max==null?'—':s.max+' ms';
  $('stJitter').textContent=s.jitter==null?'—':s.jitter+' ms';
  $('stLoss').textContent=s.loss+'%';
}
$('btnPing').addEventListener('click',async()=>{
  if(busy)return;busy=true;const btn=$('btnPing');btn.disabled=true;
  lastTest=await runFullTest((ph,i,n)=>{btn.textContent=phaseText(ph,i,n)});
  $('dlResult').textContent='⬇ '+fmt(lastTest.down)+' Mbps · ⬆ '+fmt(lastTest.up)+' Mbps'+
    (lastTest.downErr||lastTest.upErr?' (una misura non riuscita: riprova)':'');
  btn.textContent='▶ Test completo: ping + download + upload';btn.disabled=false;busy=false;
});

/* Prima / Dopo */
function renderCompare(){
  const a=store.get('baseline',null),b=store.get('after',null),box=$('compare');
  if(!a&&!b){box.hidden=true;return}
  box.hidden=false;
  const line=(label,x)=>x?label+': <b>'+x.avg+' ms</b> · jitter '+x.jitter+' ms · persi '+x.loss+'% · ⬇ <b>'+fmt(x.down??null)+' Mbps</b> · ⬆ <b>'+fmt(x.up??null)+' Mbps</b>':label+': non salvato';
  let html=line('PRIMA',a)+'<br>'+line('DOPO',b);
  if(a&&b&&a.avg!=null&&b.avg!=null){
    const d=b.avg-a.avg;
    html+='<br>'+(d<0?'✅ Ping migliorato di <b>'+Math.abs(d)+' ms</b>':d>0?'⚠️ Ping peggiorato di <b>'+d+' ms</b>':'➖ Ping uguale');
    if(a.down!=null&&b.down!=null)html+='<br>Download: '+(b.down>=a.down?'✅ +':'⚠️ ')+fmt(b.down-a.down)+' Mbps';
    if(a.up!=null&&b.up!=null)html+=' · Upload: '+(b.up>=a.up?'✅ +':'⚠️ ')+fmt(b.up-a.up)+' Mbps';
  }
  box.innerHTML=html;
}
function saveSlot(key){
  if(!lastTest){$('bigVerdict').textContent='fai prima un test completo';return}
  store.set(key,lastTest);renderCompare();
}
$('btnBaseline').addEventListener('click',()=>saveSlot('baseline'));
$('btnAfter').addEventListener('click',()=>saveSlot('after'));
renderCompare();

/* Punti casa */
const DEFAULT_POINTS=['Vicino alla Play','Finestra','Balcone','Altra stanza'];
let points=store.get('points',null);
if(!Array.isArray(points)||!points.length)points=DEFAULT_POINTS.map(name=>({name,result:null}));
function score(r){return r==null||r.avg==null?Infinity:r.avg+r.jitter*1.5+r.loss*10-Math.min(r.down||0,50)*0.2-Math.min(r.up||0,20)*0.3}
function renderPoints(){
  const tested=points.filter(p=>p.result&&p.result.avg!=null);
  const best=tested.length?tested.reduce((a,b)=>score(a.result)<=score(b.result)?a:b):null;
  $('points').innerHTML='';
  points.forEach((p,i)=>{
    const div=document.createElement('div');
    div.className='point'+(best&&p===best&&tested.length>1?' best':'');
    const r=p.result;
    const when=r&&r.at?new Date(r.at).toLocaleString('it-IT',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
    const hist=(p.history||[]).slice(0,4).map(h=>new Date(h.at).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})+': '+h.avg+'ms ⬇'+fmt(h.down??null)+' ⬆'+fmt(h.up??null)).join(' · ');
    div.innerHTML='<div class="point__main"><div class="point__name"></div><div class="point__res">'+
      (r?(r.avg==null?'test fallito':'<b>'+r.avg+' ms</b> · jitter '+r.jitter+' · persi '+r.loss+'%<br>⬇ <b>'+fmt(r.down??null)+' Mbps</b> · ⬆ <b>'+fmt(r.up??null)+' Mbps</b>'+(when?' · '+when:'')):'non ancora misurato')+
      '</div>'+(hist?'<div class="point__hist">Storico: '+hist+'</div>':'')+'</div>';
    div.querySelector('.point__name').textContent=(best&&p===best&&tested.length>1?'🏆 ':'')+p.name;
    const btn=document.createElement('button');btn.textContent='Test qui';
    btn.addEventListener('click',async()=>{
      if(busy)return;busy=true;btn.disabled=true;
      const res=await runFullTest((ph,i,n)=>{btn.textContent=ph==='ping'?i+'/'+n:ph==='download'?'⬇ '+Math.round(i/n*100)+'%':'⬆…'});
      if(p.result)p.history=[p.result,...(p.history||[])].slice(0,5);
      p.result=res;lastTest=res;
      $('dlResult').textContent=p.name+': ⬇ '+fmt(res.down)+' Mbps · ⬆ '+fmt(res.up)+' Mbps';
      store.set('points',points);busy=false;renderPoints();
    });
    const del=document.createElement('button');del.className='del';del.textContent='✕';del.title='Elimina punto';
    del.addEventListener('click',()=>{points.splice(i,1);store.set('points',points);renderPoints()});
    div.append(btn,del);$('points').append(div);
  });
  const w=$('winner');
  if(best&&tested.length>1){
    w.hidden=false;
    w.innerHTML='🏆 Punto migliore finora: <b></b> — '+best.result.avg+' ms, jitter '+best.result.jitter+' ms, ⬇ '+fmt(best.result.down??null)+' Mbps, ⬆ '+fmt(best.result.up??null)+' Mbps. Metti lì il telefono quando giochi, e tienilo in carica.';
    w.querySelector('b').textContent=best.name;
  }else w.hidden=true;
}
$('addPointForm').addEventListener('submit',e=>{
  e.preventDefault();const name=$('newPoint').value.trim();if(!name)return;
  points.push({name,result:null});$('newPoint').value='';
  store.set('points',points);renderPoints();
});
renderPoints();

/* Test completo dalla card velocità */
$('btnDownload').addEventListener('click',async()=>{
  if(busy)return;busy=true;const btn=$('btnDownload');btn.disabled=true;
  const out=$('dlResult');
  lastTest=await runFullTest((ph,i,n)=>{btn.textContent=phaseText(ph,i,n)});
  out.textContent='Ping '+lastTest.avg+' ms · ⬇ '+fmt(lastTest.down)+' Mbps · ⬆ '+fmt(lastTest.up)+' Mbps'+
    (lastTest.downErr||lastTest.upErr?' (una misura non riuscita: riprova)':'');
  btn.textContent='Test completo qui dove sei';btn.disabled=false;busy=false;
});

/* Checklist */
const CHECKS=[
  ['Banda hotspot giusta','Play vicina al telefono (stessa stanza): hotspot 5 GHz, meno affollata e più veloce. Play lontana o muri in mezzo: 2,4 GHz, arriva più lontano. Impostazioni → Hotspot → Banda.'],
  ['Telefono nel punto migliore','Usa la classifica qui sopra. In alto, vicino a una finestra, lontano da microonde e router dei vicini. Ma non troppo lontano dalla Play: deve restare vicino a entrambi.'],
  ['Telefono in carica','L\'hotspot consuma e scalda. In carica niente cali di potenza; se scalda troppo, togli la cover.'],
  ['Risparmio batteria spento','Il risparmio energetico strozza hotspot e rete. Disattivalo mentre giochi e metti l\'hotspot tra le app senza restrizioni.'],
  ['Niente download in sottofondo','Aggiornamenti PlayStation, giochi in download, cloud foto, streaming di altri in casa: ognuno ruba banda e alza il ping. Mettili in pausa.'],
  ['VPN e app pesanti chiuse','VPN attiva = giro più lungo = più lag. Chiudila, insieme alle app che sincronizzano.'],
  ['Prova 4G contro 5G','A volte il 5G è agganciato male e il 4G è più stabile (o il contrario). Prova entrambi con un test ping qui sopra e tieni il migliore: Impostazioni → Rete mobile → Tipo di rete.'],
  ['Riavvia l\'hotspot','Se lagga all\'improvviso: spegni e riaccendi hotspot (o modalità aereo 10 secondi). Spesso aggancia una cella migliore.'],
  ['PlayStation: controlla il NAT','Impostazioni → Rete → Verifica connessione. NAT tipo 2 è l\'ideale; tipo 3 con hotspot mobile è frequente e può dare problemi in party e matchmaking, non è colpa tua: dipende dall\'operatore.'],
  ['DNS PlayStation (opzionale, con cautela)','DNS manuale 1.1.1.1 / 1.0.0.1 può rendere più rapidi menu e matchmaking, ma NON abbassa il ping in partita. Se qualcosa non va, rimetti Automatico.'],
  ['Quando arriva la linea fissa','Collega la Play con cavo Ethernet al router: è il salto più grande, più di qualsiasi trucco. Wi-Fi solo se il cavo è impossibile.']
];
let checks=store.get('checks',{});
function renderChecks(){
  const box=$('checklist');box.innerHTML='';
  CHECKS.forEach((c,i)=>{
    const label=document.createElement('label');
    label.className='check'+(checks[i]?' done':'');
    const input=document.createElement('input');input.type='checkbox';input.checked=!!checks[i];
    input.addEventListener('change',()=>{checks[i]=input.checked;store.set('checks',checks);renderChecks()});
    const div=document.createElement('div');
    const b=document.createElement('b');b.textContent=c[0];
    const span=document.createElement('span');span.textContent=c[1];
    div.append(b,span);label.append(input,div);box.append(label);
  });
  const done=CHECKS.filter((c,i)=>checks[i]).length;
  $('checkProgress').textContent=done+' di '+CHECKS.length+' fatti'+(done===CHECKS.length?' — ora rifai il test ping e salvalo come DOPO 🎮':'');
}
renderChecks();

if('serviceWorker' in navigator){
  navigator.serviceWorker.register('service-worker.js',{updateViaCache:'none'}).catch(()=>{});
}
