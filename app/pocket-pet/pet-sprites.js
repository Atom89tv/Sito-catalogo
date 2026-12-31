// Pixel pet sprites — canvas logico 240x180, nessuna immagine esterna.
const W = 240, H = 180;
function R(ctx,x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));}
function P(ctx,x,y,c,s=3){R(ctx,x,y,s,s,c);}
function line(ctx,x1,y1,x2,y2,c,s=3){const n=Math.max(Math.abs(x2-x1),Math.abs(y2-y1))/s||1;for(let i=0;i<=n;i++)P(ctx,x1+(x2-x1)*i/n,y1+(y2-y1)*i/n,c,s);}
function ellipse(ctx,cx,cy,rx,ry,c){for(let y=-ry;y<=ry;y+=3){const w=rx*Math.sqrt(Math.max(0,1-(y*y)/(ry*ry)));R(ctx,cx-w,cy+y,w*2,3,c);}}
function outlineEllipse(ctx,cx,cy,rx,ry,fill,edge){ellipse(ctx,cx,cy,rx+3,ry+3,edge);ellipse(ctx,cx,cy,rx,ry,fill);}

function windowSky(ctx,x,y,sleeping,frame){
  R(ctx,x,y,48,42,'#5b3a29');R(ctx,x+4,y+4,40,34,sleeping?'#17264f':'#9edcf2');
  R(ctx,x+22,y+4,4,34,'#5b3a29');R(ctx,x+4,y+20,40,4,'#5b3a29');
  if(sleeping){ellipse(ctx,x+34,y+14,7,7,'#fff3b0');ellipse(ctx,x+38,y+12,6,6,'#17264f');
    [[10,10],[16,28],[36,30],[42,8]].forEach(([sx,sy],i)=>{if((frame+i)%3)P(ctx,x+sx,y+sy,'#fff8c9',2);});
  }else{ellipse(ctx,x+34,y+13,7,7,'#ffd94d');R(ctx,x+8,y+25,16,5,'#ffffff');R(ctx,x+27,y+29,14,4,'#ffffff');}
  R(ctx,x-3,y+42,54,5,'#7a4a2b');
}
function plant(ctx,x,y){R(ctx,x+7,y+24,14,12,'#c96f4a');R(ctx,x+5,y+21,18,5,'#e08a5c');
  line(ctx,x+14,y+22,x+14,y+8,'#3f8f4f',3);ellipse(ctx,x+7,y+11,7,4,'#57b96a');ellipse(ctx,x+21,y+9,7,4,'#3f9e57');ellipse(ctx,x+14,y+4,5,7,'#6fce7d');}
function room(ctx,view){
  const sleeping=view.sleeping||view.pose==='sleeping';
  const pal={kitchen:['#ffe3b3','#e8a56b','#b96f45'],garden:['#aee7ff','#79c96f','#4d9b52'],bath:['#dff6f7','#9fd8dd','#6fb7c4'],bedroom:['#f3d9e8','#c99ac2','#8d6aa8']}[view.room]||['#ffe3b3','#e8a56b','#b96f45'];
  R(ctx,0,0,W,126,pal[0]);R(ctx,0,126,W,54,pal[1]);
  for(let x=0;x<W;x+=24)R(ctx,x,126,2,54,pal[2]);
  R(ctx,0,123,W,5,pal[2]);
  if(view.room==='kitchen'){
    windowSky(ctx,164,18,sleeping,view.frame);
    R(ctx,12,38,42,88,'#f7fbff');R(ctx,12,38,42,5,'#b8d7e8');R(ctx,18,52,30,3,'#b8d7e8');R(ctx,45,66,4,18,'#7aa7bd');
    P(ctx,24,62,'#ff7b7b',6);P(ctx,34,76,'#ffd94d',6);
    R(ctx,66,86,72,10,'#8a5a36');R(ctx,72,96,8,30,'#6f4529');R(ctx,124,96,8,30,'#6f4529');
    ellipse(ctx,88,82,14,5,'#ffffff');ellipse(ctx,88,80,10,4,'#ffb84d');
    R(ctx,196,84,34,42,'#e8eef2');ellipse(ctx,206,78,7,7,'#333');ellipse(ctx,222,78,7,7,'#333');R(ctx,202,98,22,18,'#4b5563');
    plant(ctx,58,92);
  }else if(view.room==='garden'){
    R(ctx,0,0,W,92,sleeping?'#1d2b5c':'#aee7ff');
    if(sleeping){ellipse(ctx,202,28,13,13,'#fff3b0');ellipse(ctx,209,24,11,11,'#1d2b5c');for(let i=0;i<18;i++)P(ctx,(i*37)%230+4,(i*23)%70+6,'#fff8c9',2);}
    else{ellipse(ctx,204,28,15,15,'#ffd94d');R(ctx,96,36,38,9,'#fff');R(ctx,150,44,34,8,'#fff');}
    ellipse(ctx,42,126,74,28,'#69bd63');ellipse(ctx,196,128,78,30,'#57aa58');
    for(let x=8;x<W;x+=28){R(ctx,x,96,6,34,'#fff3d6');P(ctx,x-2,92,'#fff3d6',10);}R(ctx,0,106,W,5,'#e8d3a2');
    [[28,142,'#ff7eb6'],[58,158,'#ffd94d'],[188,150,'#ff7eb6'],[214,164,'#ffffff'],[96,166,'#c084fc']].forEach(([x,y,c])=>{P(ctx,x,y,c,5);P(ctx,x+2,y+2,'#fff3b0',2);line(ctx,x+2,y+5,x+2,y+13,'#3f8f4f',2);});
    R(ctx,18,58,10,52,'#8a5a36');ellipse(ctx,23,62,28,24,'#3f9e57');ellipse(ctx,8,70,16,15,'#57b96a');ellipse(ctx,39,70,16,15,'#2f8f4e');
  }else if(view.room==='bath'){
    for(let y=8;y<120;y+=18)for(let x=8;x<W;x+=28)R(ctx,x,y,24,2,'rgba(255,255,255,.55)');
    windowSky(ctx,176,16,sleeping,view.frame);
    R(ctx,18,24,42,52,'#ffffff');R(ctx,23,29,32,42,'#bfefff');line(ctx,28,62,48,36,'rgba(255,255,255,.85)',4);
    R(ctx,14,104,92,28,'#ffffff');ellipse(ctx,60,105,48,12,'#dff8ff');R(ctx,22,130,10,12,'#9fb7c4');R(ctx,88,130,10,12,'#9fb7c4');
    R(ctx,92,72,7,34,'#9fb7c4');R(ctx,92,72,24,7,'#c7d8e2');P(ctx,112,80,'#dff8ff',5);
    R(ctx,196,72,30,54,'#ffd6e8');R(ctx,196,82,30,5,'#ff9fc6');R(ctx,196,102,30,5,'#ff9fc6');
    plant(ctx,132,96);
  }else{
    windowSky(ctx,18,18,sleeping,view.frame);
    R(ctx,142,22,54,40,'#fff7ed');R(ctx,147,27,44,30,'#ffd6e8');ellipse(ctx,169,42,11,9,'#ff9fc6');P(ctx,166,39,'#333',3);P(ctx,174,39,'#333',3);
    R(ctx,118,104,108,28,'#7c5cbf');R(ctx,118,92,34,24,'#ffffff');R(ctx,150,104,76,28,'#9b7ede');R(ctx,124,132,8,12,'#5b3a29');R(ctx,210,132,8,12,'#5b3a29');
    R(ctx,82,82,8,44,'#8a5a36');ellipse(ctx,86,76,16,12,'#ffd94d');R(ctx,76,88,20,5,'#e0a83c');
    ellipse(ctx,76,150,52,14,'#f6c6dd');ellipse(ctx,76,150,36,9,'#fff0f7');
  }
  if(sleeping){ctx.fillStyle='rgba(10,16,48,.28)';ctx.fillRect(0,0,W,H);}
}
function egg(ctx,cx,base,frame,crack){
  const wob=Math.sin(frame/5)*2;
  ellipse(ctx,cx+wob,base-28,27,34,'#5b3a29');ellipse(ctx,cx+wob,base-30,24,31,'#fff3d6');
  ellipse(ctx,cx-9+wob,base-48,7,10,'#ffffff');P(ctx,cx+10+wob,base-34,'#ffd6e8',7);P(ctx,cx-16+wob,base-22,'#bfefff',6);
  if(crack>0){let x=cx-18+wob,y=base-48;const pts=[[10,7],[18,2],[25,10],[34,4]];pts.slice(0,Math.max(1,Math.round(crack*4))).forEach(([dx,dy])=>{line(ctx,x,y,cx-18+dx+wob,base-48+dy,'#8a5a36',3);x=cx-18+dx+wob;y=base-48+dy;});}
  ellipse(ctx,cx+wob,base-2,30,6,'rgba(0,0,0,.18)');
}
function eyes(ctx,cx,cy,dx,pose,frame,scale){
  const blink=(frame%54)>49;
  if(pose==='sleeping'||blink){line(ctx,cx-dx-5,cy,cx-dx+5,cy,'#2b2118',3);line(ctx,cx+dx-5,cy,cx+dx+5,cy,'#2b2118',3);}
  else if(pose==='happy'){line(ctx,cx-dx-6,cy+3,cx-dx,cy-4,'#2b2118',3);line(ctx,cx-dx,cy-4,cx-dx+6,cy+3,'#2b2118',3);line(ctx,cx+dx-6,cy+3,cx+dx,cy-4,'#2b2118',3);line(ctx,cx+dx,cy-4,cx+dx+6,cy+3,'#2b2118',3);}
  else if(pose==='sick'){line(ctx,cx-dx-5,cy-4,cx-dx+5,cy+4,'#2b2118',3);line(ctx,cx-dx+5,cy-4,cx-dx-5,cy+4,'#2b2118',3);line(ctx,cx+dx-5,cy-4,cx+dx+5,cy+4,'#2b2118',3);line(ctx,cx+dx+5,cy-4,cx+dx-5,cy+4,'#2b2118',3);}
  else{ellipse(ctx,cx-dx,cy,5*scale,7*scale,'#2b2118');ellipse(ctx,cx+dx,cy,5*scale,7*scale,'#2b2118');P(ctx,cx-dx-2,cy-4,'#fff',3);P(ctx,cx+dx-2,cy-4,'#fff',3);}
}
function pet(ctx,view){
  const stageScale={baby:.72,young:.9,adult:1.08}[view.stage]||1;
  const frame=view.frame||0;
  const jump=view.pose==='playing'?Math.abs(Math.sin(frame/4))*14:0;
  const breath=Math.sin(frame/7)*1.5;
  const cx=42+(view.petX??.5)*156;
  const base=158-jump;
  ellipse(ctx,cx,160,34*stageScale,6,'rgba(0,0,0,.20)');
  if(view.stage==='egg'){egg(ctx,cx,158,frame,view.eggCrack||0);return;}
  const s=stageScale, bodyY=base-34*s+breath, headY=base-66*s+breath;
  const colors={cat:['#f2a65a','#c96f2e','#fff3d6','#ff9fc6'],dog:['#b97a4b','#7c4a2d','#f3d2ae','#5b3a29'],bunny:['#cfd6df','#8b96a5','#ffffff','#ffb6c9']}[view.species]||['#f2a65a','#c96f2e','#fff3d6','#ff9fc6'];
  const [main,dark,cream,pink]=colors;
  // coda dietro
  if(view.species==='cat'){const wag=Math.sin(frame/5)*7;line(ctx,cx+27*s,bodyY+8,cx+48*s,bodyY-18*s+wag,dark,7);line(ctx,cx+43*s,bodyY-10*s+wag,cx+48*s,bodyY-18*s+wag,cream,7);}
  if(view.species==='dog'){const wag=Math.sin(frame/3)*8;line(ctx,cx+28*s,bodyY+4,cx+46*s,bodyY-8*s+wag,dark,8);P(ctx,cx+44*s,bodyY-12*s+wag,cream,8);}
  if(view.species==='bunny'){ellipse(ctx,cx+31*s,bodyY+12*s,10*s,9*s,'#fff');}
  // corpo e zampe
  outlineEllipse(ctx,cx,bodyY,30*s,25*s,main,dark);
  ellipse(ctx,cx,bodyY+8*s,18*s,15*s,cream);
  ellipse(ctx,cx-19*s,base-5*s,13*s,6*s,dark);ellipse(ctx,cx+19*s,base-5*s,13*s,6*s,dark);
  P(ctx,cx-24*s,base-8*s,cream,4);P(ctx,cx+15*s,base-8*s,cream,4);
  // orecchie
  const earTwitch=(frame%67)>62?3:0;
  if(view.species==='cat'){
    line(ctx,cx-24*s,headY-16*s,cx-19*s,headY-39*s-earTwitch,dark,10);line(ctx,cx-20*s,headY-20*s,cx-18*s,headY-34*s,pink,5);
    line(ctx,cx+24*s,headY-16*s,cx+19*s,headY-39*s,dark,10);line(ctx,cx+20*s,headY-20*s,cx+18*s,headY-34*s,pink,5);
  }else if(view.species==='dog'){
    ellipse(ctx,cx-29*s,headY-2*s,10*s,24*s,dark);ellipse(ctx,cx+29*s,headY-2*s,10*s,24*s,dark);
    ellipse(ctx,cx-29*s,headY+8*s,6*s,14*s,'#96603a');ellipse(ctx,cx+29*s,headY+8*s,6*s,14*s,'#96603a');
  }else{
    ellipse(ctx,cx-15*s,headY-42*s-earTwitch,8*s,27*s,main);ellipse(ctx,cx-15*s,headY-42*s,4*s,20*s,pink);
    ellipse(ctx,cx+15*s,headY-42*s,8*s,27*s,main);ellipse(ctx,cx+15*s,headY-42*s,4*s,20*s,pink);
  }
  // testa
  outlineEllipse(ctx,cx,headY,31*s,27*s,main,dark);
  if(view.species==='cat'){[-14,0,14].forEach(dx=>R(ctx,cx+dx*s-2,headY-27*s,4,10*s,dark));ellipse(ctx,cx,headY+13*s,17*s,11*s,cream);}
  if(view.species==='dog'){ellipse(ctx,cx+15*s,headY-13*s,13*s,11*s,dark);ellipse(ctx,cx,headY+13*s,19*s,12*s,cream);}
  if(view.species==='bunny'){ellipse(ctx,cx,headY+13*s,18*s,11*s,cream);}
  ellipse(ctx,cx-22*s,headY+9*s,7*s,4*s,'rgba(255,130,170,.75)');ellipse(ctx,cx+22*s,headY+9*s,7*s,4*s,'rgba(255,130,170,.75)');
  eyes(ctx,cx,headY-3*s,13*s,view.pose,frame,s);
  // naso, bocca, baffi/denti
  if(view.species==='dog'){ellipse(ctx,cx,headY+8*s,7*s,5*s,'#2b2118');P(ctx,cx-3,headY+5*s,'#fff',3);}
  else{line(ctx,cx-4,headY+8*s,cx+4,headY+8*s,pink,4);}
  const mouthY=headY+16*s;
  if(view.pose==='eating'){const open=(frame%12)<6;ellipse(ctx,cx,mouthY,open?8*s:5*s,open?7*s:2*s,'#7c2d3e');if(open)ellipse(ctx,cx,mouthY+3*s,5*s,3*s,'#ff8fab');}
  else if(view.pose==='sick'){line(ctx,cx-8,mouthY+3,cx-2,mouthY-2,'#2b2118',3);line(ctx,cx-2,mouthY-2,cx+3,mouthY+3,'#2b2118',3);line(ctx,cx+3,mouthY+3,cx+9,mouthY-2,'#2b2118',3);ellipse(ctx,cx+27*s,headY-18*s,5,7,'#8fd3ff');}
  else if(view.pose!=='sleeping'){line(ctx,cx-7,mouthY-2,cx,mouthY+3,'#2b2118',3);line(ctx,cx,mouthY+3,cx+7,mouthY-2,'#2b2118',3);}
  if(view.species==='cat'){[-1,1].forEach(d=>{line(ctx,cx+d*15*s,headY+9*s,cx+d*31*s,headY+6*s,'rgba(255,255,255,.9)',2);line(ctx,cx+d*15*s,headY+13*s,cx+d*30*s,headY+16*s,'rgba(255,255,255,.9)',2);});}
  if(view.species==='bunny'){R(ctx,cx-5,headY+18*s,10,9*s,'#fff');R(ctx,cx-1,headY+18*s,2,9*s,'#cfd6df');}
  // accessorio adulto / giovane
  if(view.stage==='adult'){
    if(view.species==='cat'){R(ctx,cx-20*s,headY+25*s,40*s,7*s,'#2ec4b6');P(ctx,cx-3,headY+31*s,'#ffd94d',7);}
    if(view.species==='dog'){R(ctx,cx-21*s,headY+25*s,42*s,8*s,'#e63946');P(ctx,cx-3,headY+32*s,'#ffd94d',7);}
    if(view.species==='bunny'){ellipse(ctx,cx+22*s,headY-25*s,9*s,6*s,'#ff7eb6');ellipse(ctx,cx+35*s,headY-25*s,9*s,6*s,'#ff7eb6');P(ctx,cx+26*s,headY-28*s,'#ffd94d',7);}
  }else if(view.stage==='young'&&view.species==='bunny'){P(ctx,cx+20*s,headY-28*s,'#ff7eb6',8);}
  if(view.pose==='washing'){for(let i=0;i<12;i++){const bx=cx-34+((i*19+frame*2)%68),by=base-18-((i*13+frame)%58);ctx.strokeStyle='rgba(180,240,255,.95)';ctx.lineWidth=2;ctx.strokeRect(bx,by,7,7);}}
  if(view.pose==='playing'){ellipse(ctx,cx+48,base-10-Math.abs(Math.sin(frame/3))*18,10,10,'#e63946');line(ctx,cx+40,base-18-Math.abs(Math.sin(frame/3))*18,cx+56,base-4-Math.abs(Math.sin(frame/3))*18,'#fff',3);}
}
function food(ctx,view){
  if(!view.food||view.food.bitesLeft<=0)return;
  const cx=42+(view.petX??.5)*156, x=cx-52,y=142, keep=view.food.bitesLeft/3;
  ctx.save();ctx.beginPath();ctx.rect(x-18,y-30,38*keep+8,48);ctx.clip();
  if(view.food.id==='fruit'){ellipse(ctx,x,y,13,14,'#e63946');ellipse(ctx,x-4,y-5,5,7,'#ff8fab');line(ctx,x,y-13,x+5,y-22,'#7c4a2d',3);ellipse(ctx,x+10,y-20,8,4,'#57b96a');}
  else if(view.food.id==='sweet'){R(ctx,x-13,y-5,26,17,'#ff9fc6');R(ctx,x-13,y-12,26,8,'#fff');P(ctx,x-3,y-22,'#e63946',8);[-8,0,8].forEach(dx=>P(ctx,x+dx,y+2,'#ffd94d',3));}
  else if(view.food.id==='favorite'){
    if(view.species==='dog'){line(ctx,x-12,y+6,x+12,y-8,'#5b3a29',11);line(ctx,x-12,y+6,x+12,y-8,'#fff8e7',7);ellipse(ctx,x-16,y+2,7,7,'#fff8e7');ellipse(ctx,x-13,y+11,7,7,'#fff8e7');ellipse(ctx,x+16,y-12,7,7,'#fff8e7');ellipse(ctx,x+13,y-3,7,7,'#fff8e7');}
    else if(view.species==='bunny'){line(ctx,x-14,y+12,x+10,y-8,'#ff7b00',13);line(ctx,x-8,y+6,x+2,y-2,'#ffb703',5);line(ctx,x+10,y-8,x+18,y-20,'#2f9e44',5);line(ctx,x+10,y-8,x+24,y-15,'#57b96a',5);line(ctx,x+10,y-8,x+14,y-23,'#74c69d',5);}
    else{ellipse(ctx,x,y,19,11,'#1565c0');ellipse(ctx,x-3,y,16,9,'#42a5f5');line(ctx,x+14,y,x+27,y-11,'#1565c0',8);line(ctx,x+14,y,x+27,y+11,'#1565c0',8);ellipse(ctx,x-9,y-3,6,4,'#bbdefb');P(ctx,x-13,y-3,'#102a43',4);line(ctx,x+1,y-8,x+1,y+8,'#e3f2fd',3);line(ctx,x+8,y-6,x+8,y+6,'#90caf9',3);}
  }
  else{ellipse(ctx,x,y+8,20,7,'#7aa7bd');ellipse(ctx,x,y+3,17,7,'#c98a4b');[-10,-2,7].forEach(dx=>P(ctx,x+dx,y-2,'#8a5a36',5));}
  ctx.restore();
}
function poops(ctx,n){for(let i=0;i<Math.min(3,n||0);i++){const x=34+i*28,y=164;ellipse(ctx,x,y,11,6,'#7c4a2d');ellipse(ctx,x,y-6,8,6,'#96603a');ellipse(ctx,x+2,y-11,5,5,'#b97a4b');}}
function particle(ctx,p,frame){
  const x=p.x*W,y=p.y*H-Math.sin((frame+p.x*W)/8)*2,s=p.size||10;
  if(p.type==='heart'){P(ctx,x,y,'#ff5d8f',s*.55);P(ctx,x+s*.5,y,'#ff5d8f',s*.55);P(ctx,x+s*.18,y+s*.42,'#ff5d8f',s*.65);P(ctx,x+s*.35,y+s*.85,'#ff5d8f',s*.35);}
  else if(p.type==='bubble'){ctx.strokeStyle='#b8f1ff';ctx.lineWidth=2;ctx.strokeRect(x,y,s,s);P(ctx,x+2,y+2,'#fff',2);}
  else if(p.type==='crumb'){P(ctx,x,y,'#c98a4b',Math.max(3,s*.45));}
  else if(p.type==='star'){P(ctx,x+s*.35,y,'#ffd94d',s*.35);P(ctx,x,y+s*.35,'#ffd94d',s*.35);P(ctx,x+s*.65,y+s*.35,'#ffd94d',s*.35);P(ctx,x+s*.35,y+s*.65,'#ffd94d',s*.35);P(ctx,x+s*.32,y+s*.32,'#fff3b0',s*.4);}
  else if(p.type==='zzz'){ctx.fillStyle='#dbeafe';ctx.font=`bold ${Math.max(10,s+5)}px monospace`;ctx.fillText('Z',x,y);}
  else if(p.type==='fly'){ellipse(ctx,x,y,4,3,'#333');ellipse(ctx,x-5,y-4,5,3,'rgba(255,255,255,.8)');ellipse(ctx,x+5,y-4,5,3,'rgba(255,255,255,.8)');}
}
function thought(ctx,view){
  if(view.mood!=='hungry'||view.pose==='eating')return;
  const cx=42+(view.petX??.5)*156;
  ellipse(ctx,cx+48,48,25,19,'#fff');ellipse(ctx,cx+31,66,9,7,'#fff');ellipse(ctx,cx+22,79,5,4,'#fff');
  ellipse(ctx,cx+48,52,13,6,'#7aa7bd');ellipse(ctx,cx+48,48,11,6,'#c98a4b');P(ctx,cx+43,43,'#8a5a36',5);P(ctx,cx+52,44,'#8a5a36',5);
}
export function drawScene(ctx,view={}){
  const v={room:'kitchen',species:'cat',stage:'baby',pose:'idle',frame:0,petX:.5,mood:'normal',food:null,particles:[],poops:0,sleeping:false,eggCrack:0,miniGame:null,...view};
  if(v.pet?.species)v.species=v.pet.species;
  const foodId=typeof v.food==='string'?v.food:(v.selectedFood||v.feeding||null);
  if(foodId)v.food={id:foodId,bitesLeft:v.food?.bitesLeft??3};
  ctx.imageSmoothingEnabled=false;
  room(ctx,v);
  poops(ctx,v.poops);
  food(ctx,v);
  pet(ctx,v);
  thought(ctx,v);
  (v.particles||[]).forEach(p=>particle(ctx,p,v.frame));
  if(v.miniGame){(v.miniGame.stars||[]).forEach(st=>particle(ctx,{type:'star',x:st.x,y:st.y,size:14},v.frame));
    R(ctx,W-82,8,74,20,'rgba(43,33,24,.72)');ctx.fillStyle='#fff3b0';ctx.font='bold 11px monospace';ctx.fillText(`★ ${v.miniGame.score||0}  ${Math.ceil(v.miniGame.timeLeft||0)}s`,W-76,22);}
}
