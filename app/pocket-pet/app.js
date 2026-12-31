import {
  createPet, migrateSave, applyOfflineDecay, feedPet, washPet, petPet,
  setSleeping, stageForLevel, miniGameReward, hatchPet, FAVORITE_FOOD
} from './pet-core.js?v=2';
import { drawScene } from './pet-sprites.js?v=2';

const $ = (id) => document.getElementById(id);
const KEY = 'pocketPet';
const ROOM_LABEL = { kitchen: 'Cucina', garden: 'Giardino', bath: 'Bagno', bedroom: 'Camera' };
const STAGE_LABEL = { egg: 'Uovo', baby: 'Cucciolo', young: 'Giovane', adult: 'Adulto' };
const FAVORITE_LABEL = { cat: '🐟 Pesce', dog: '🦴 Osso', bunny: '🥕 Carota' };

let pet = load();
let pose = 'idle';
let poseUntil = 0;
let frame = 0;
let lastStep = 0;
let petX = 0.5;
let petTargetX = 0.5;
let wanderAt = 0;
let food = null;
let particles = [];
let eggCrack = 0;
let hatching = false;
let mini = null;
let audioCtx = null;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const migrated = migrateSave(raw, Date.now());
    return migrated ? applyOfflineDecay(migrated, Date.now()) : null;
  } catch {
    return null;
  }
}
function save() {
  if (!pet) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(pet));
  } catch {
    $('status').textContent = 'Attenzione: non riesco a salvare sul dispositivo (spazio pieno o storage bloccato).';
  }
}
function bubble(text) { $('bubble').textContent = text; }
function stage() { return stageForLevel(pet.level, pet.hatched); }
function mood() {
  if (pet.sleeping) return 'sleepy';
  if (pet.bellyAche) return 'dirty';
  if (pet.hunger < 35) return 'hungry';
  if (pet.cleanliness < 35 || pet.poops > 0) return 'dirty';
  if (pet.energy < 35) return 'sleepy';
  if (pet.happiness > 70) return 'happy';
  return 'normal';
}
function setRoom(room) {
  pet.room = room;
  const wrap = $('screenWrap');
  wrap.className = 'screen-wrap room-' + room + (pet.sleeping ? ' dark' : '');
  $('roomLabel').textContent = ROOM_LABEL[room] || room;
}
function spawn(type, count, x = petX, y = 0.55) {
  for (let i = 0; i < count; i += 1) {
    particles.push({
      type,
      x: x + (Math.random() - 0.5) * 0.22,
      y: y + (Math.random() - 0.5) * 0.12,
      vy: type === 'bubble' || type === 'heart' || type === 'zzz' ? -0.0016 : 0.0012,
      life: 90 + Math.random() * 60,
      size: 8 + Math.round(Math.random() * 6)
    });
  }
}
function beep(freq, at, dur = 0.09, type = 'square') {
  if (!pet?.soundOn) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.05, audioCtx.currentTime + at);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + at + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(audioCtx.currentTime + at);
    osc.stop(audioCtx.currentTime + at + dur);
  } catch { /* audio non disponibile: il gioco continua in silenzio */ }
}
function jingle(kind) {
  const notes = {
    eat: [523, 659, 784], favorite: [659, 784, 988, 1319], play: [784, 988, 784, 1175],
    wash: [988, 1175, 988, 1319], sleep: [392, 330, 262], wake: [262, 392, 523],
    pet: [880, 1175], hatch: [523, 659, 784, 1047], refuse: [220, 196], star: [1319, 1568]
  }[kind] || [660];
  notes.forEach((freq, i) => beep(freq, i * 0.1));
}
function renderStats() {
  const rows = [
    ['Fame', pet.hunger, '#f59e0b'], ['Felicità', pet.happiness, '#ec4899'],
    ['Pulizia', pet.cleanliness, '#06b6d4'], ['Energia', pet.energy, '#22c55e']
  ];
  $('stats').innerHTML = rows.map(([label, value, color]) =>
    `<div class="stat"><span>${label}</span><div class="bar"><div class="fill" style="width:${Math.round(value)}%"></div></div><span>${Math.round(value)}</span></div>`
  ).join('');
  $('title').textContent = `${pet.name} · Livello ${pet.level}`;
  $('stageLabel').textContent = STAGE_LABEL[stage()] || stage();
  $('scoreLabel').textContent = `Record mini-gioco: ${pet.bestScore || 0} punti`;
  $('favoriteFoodLabel').textContent = FAVORITE_LABEL[pet.species] || '⭐ Preferito';
  $('soundBtn').textContent = pet.soundOn ? '🔊' : '🔇';
}
function showGame() {
  $('setup').hidden = true;
  $('game').hidden = false;
  setRoom(pet.sleeping ? 'bedroom' : (pet.room || 'garden'));
  renderStats();
}
function applyResult(result, messages) {
  if (!result) return false;
  pet = result.state || pet;
  if (!result.ok) {
    bubble(messages.refuse || 'Ora non posso…');
    jingle('refuse');
    if (pet.bellyAche) pose = 'sick', poseUntil = Date.now() + 1600;
    save(); renderStats();
    return false;
  }
  bubble(messages.ok);
  save(); renderStats();
  return true;
}
function startEating(foodId, result) {
  pose = 'eating';
  poseUntil = Date.now() + 1500;
  food = { id: foodId, bitesLeft: 3 };
  const biteTimer = setInterval(() => {
    if (!food) { clearInterval(biteTimer); return; }
    food.bitesLeft -= 1;
    spawn('crumb', 4, petX, 0.68);
    beep(440 + (3 - food.bitesLeft) * 110, 0, 0.07);
    if (food.bitesLeft <= 0) {
      clearInterval(biteTimer);
      food = null;
      if (result.reaction === 'hearts' || foodId === 'favorite') spawn('heart', 7);
    }
  }, 420);
}
function startMiniGame() {
  mini = { stars: [], score: 0, endsAt: Date.now() + 10000, spawnAt: 0 };
  pose = 'playing';
  bubble('Acchiappa le stelline! ⭐');
  jingle('play');
}
function endMiniGame() {
  const score = mini.score;
  mini = null;
  pose = 'happy';
  poseUntil = Date.now() + 1600;
  const result = miniGameReward(pet, score, Date.now());
  pet = result.state || pet;
  bubble(score > 0 ? `Prese ${score / 10} stelline (${score} punti)! Che bravo!` : 'Nessuna stellina, riproviamo?');
  spawn('star', Math.min(10, 3 + score));
  jingle('play');
  save(); renderStats();
}

$('start').addEventListener('click', () => {
  pet = createPet({ species: $('species').value, name: $('name').value.trim() || 'Pippo', now: Date.now() });
  save();
  showGame();
  hatching = true;
  eggCrack = 0;
  bubble('Toc toc… sta nascendo!');
  jingle('hatch');
  const crackTimer = setInterval(() => {
    eggCrack += 0.25;
    if (eggCrack >= 1) {
      clearInterval(crackTimer);
      pet = hatchPet(pet, Date.now()).state || hatchPet(pet, Date.now());
      hatching = false;
      pose = 'happy';
      poseUntil = Date.now() + 2000;
      spawn('heart', 8);
      bubble(`Ciao! Sono ${pet.name}!`);
      save(); renderStats();
    }
  }, 450);
});
$('soundBtn').addEventListener('click', () => {
  if (!pet) return;
  pet.soundOn = !pet.soundOn;
  save(); renderStats();
  if (pet.soundOn) jingle('pet');
});
document.querySelectorAll('[data-act]').forEach((button) => {
  button.addEventListener('click', () => {
    if (!pet || hatching) return;
    const action = button.dataset.act;
    if (action === 'feed') {
      if (pet.sleeping) { bubble('Zzz… sveglialo con la luce per mangiare.'); jingle('refuse'); return; }
      setRoom('kitchen');
      $('foodMenu').hidden = !$('foodMenu').hidden;
      bubble('Cosa mangiamo?');
      return;
    }
    $('foodMenu').hidden = true;
    if (action === 'play') {
      if (pet.sleeping) { bubble('Zzz… sveglialo con la luce per giocare.'); jingle('refuse'); return; }
      setRoom('garden');
      if (!mini) startMiniGame();
      return;
    }
    if (action === 'wash') {
      if (pet.sleeping) { bubble('Zzz… prima sveglialo con la luce.'); jingle('refuse'); return; }
      const result = washPet(pet, Date.now());
      if (result.ok) setRoom('bath');
      if (applyResult(result, { ok: 'Profumo di pulito! 🫧', refuse: 'Zzz… prima sveglialo.' })) {
        pose = 'washing';
        poseUntil = Date.now() + 1800;
        spawn('bubble', 14, petX, 0.7);
        jingle('wash');
      }
      return;
    }
    if (action === 'sleep') toggleSleep();
  });
});
document.querySelectorAll('[data-food]').forEach((button) => {
  button.addEventListener('click', () => {
    if (!pet || hatching) return;
    const foodId = button.dataset.food;
    const result = feedPet(pet, foodId, Date.now());
    const okMessages = {
      base: 'Yum! Pappa buona!', favorite: 'Il mio preferito!! ❤️',
      fruit: 'Fresca e leggera!', sweet: 'Dolce dolce! 🧁'
    };
    if (applyResult(result, { ok: okMessages[foodId], refuse: pet.bellyAche || result.reason === 'belly-ache' ? 'Ugh… mal di pancia, niente dolci!' : 'Ora non posso mangiare…' })) {
      $('foodMenu').hidden = true;
      startEating(foodId, result);
      if (pet.bellyAche) {
        bubble('Ugh… troppi dolci! Mal di pancia!');
        pose = 'sick';
        poseUntil = Date.now() + 2600;
        jingle('refuse');
      } else {
        jingle(foodId === 'favorite' ? 'favorite' : 'eat');
      }
    }
  });
});
function toggleSleep() {
  const sleeping = !pet.sleeping;
  pet = setSleeping(pet, sleeping, Date.now()).state || setSleeping(pet, sleeping, Date.now());
  $('foodMenu').hidden = true;
  mini = null;
  setRoom(sleeping ? 'bedroom' : 'garden');
  pose = sleeping ? 'sleeping' : 'happy';
  poseUntil = sleeping ? 0 : Date.now() + 1200;
  bubble(sleeping ? 'Zzz… luce spenta, buona nanna.' : 'Buongiorno! Luce accesa!');
  jingle(sleeping ? 'sleep' : 'wake');
  save(); renderStats();
}
$('lightBtn').addEventListener('click', () => { if (pet && !hatching) toggleSleep(); });
$('reset').addEventListener('click', () => {
  if (confirm('Creare un nuovo animaletto? Lumì attuale verrà sostituito.')) {
    try { localStorage.removeItem(KEY); } catch { /* storage bloccato */ }
    location.reload();
  }
});
$('screen').addEventListener('pointerdown', (event) => {
  if (!pet || hatching) return;
  const rect = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  if (mini) {
    petTargetX = Math.max(0.12, Math.min(0.88, x));
    const index = mini.stars.findIndex((star) => Math.hypot(star.x - x, star.y - y) < 0.11);
    if (index >= 0) {
      mini.stars.splice(index, 1);
      mini.score += 10;
      spawn('star', 5, x, y);
      jingle('star');
      bubble(`Stelline: ${mini.score / 10} ⭐ (${mini.score} punti)`);
    }
    return;
  }
  if (Math.abs(x - petX) < 0.22 && y > 0.35) {
    const result = petPet(pet, Date.now());
    if (result.ok) {
      pet = result.state || pet;
      pose = 'happy';
      poseUntil = Date.now() + 1100;
      spawn('heart', 6);
      bubble('Fusa fusa… grazie! ❤️');
      jingle('pet');
      save(); renderStats();
    }
  }
});
setInterval(() => {
  if (!pet || hatching) return;
  pet = applyOfflineDecay(pet, Date.now());
  if (pet.poops > 0 && !pet.sleeping) bubble('Ops… c\'è da pulire! 💩');
  save(); renderStats();
}, 60000);

function loop(timestamp) {
  requestAnimationFrame(loop);
  if (!pet || $('game').hidden) return;
  if (timestamp - lastStep < 150) return;
  lastStep = timestamp;
  frame += 1;
  const now = Date.now();
  if (!mini && !pet.sleeping && pose === 'idle' && now > wanderAt) {
    petTargetX = 0.2 + Math.random() * 0.6;
    wanderAt = now + 2600 + Math.random() * 2600;
  }
  petX += (petTargetX - petX) * (mini ? 0.35 : 0.08);
  if (poseUntil && now > poseUntil && !mini) pose = pet.sleeping ? 'sleeping' : (pet.bellyAche ? 'sick' : 'idle');
  if (pet.sleeping) {
    pose = 'sleeping';
    if (frame % 14 === 0) spawn('zzz', 1, petX + 0.1, 0.42);
  }
  if (mood() === 'dirty' && pet.poops > 0 && frame % 18 === 0) spawn('fly', 1, petX - 0.18, 0.5);
  if (mini) {
    if (now > mini.endsAt) endMiniGame();
    else {
      if (now > mini.spawnAt && mini.stars.length < 4) {
        mini.stars.push({ x: 0.1 + Math.random() * 0.8, y: 0.08, vy: 0.012 + Math.random() * 0.008, vx: (Math.random() - 0.5) * 0.004 });
        mini.spawnAt = now + 500;
      }
      mini.stars.forEach((star) => {
        star.y += star.vy;
        star.x += star.vx;
        if (star.x < 0.05 || star.x > 0.95) star.vx *= -1;
      });
      mini.stars = mini.stars.filter((star) => star.y < 0.92);
    }
  }
  particles = particles.filter((particle) => {
    particle.y += particle.vy;
    particle.life -= 1;
    return particle.life > 0;
  });
  const canvas = $('screen');
  drawScene(canvas.getContext('2d'), {
    room: pet.room || 'garden',
    species: pet.species,
    stage: stage(),
    pose,
    frame,
    petX,
    mood: mood(),
    food,
    particles,
    poops: pet.poops || 0,
    sleeping: pet.sleeping,
    eggCrack: hatching ? eggCrack : (pet.hatched ? 1 : 0),
    miniGame: mini ? {
      stars: mini.stars,
      score: mini.score,
      timeLeft: Math.max(0, Math.ceil((mini.endsAt - now) / 1000))
    } : null
  });
}
if (pet) {
  showGame();
  if (!pet.hatched) {
    hatching = true;
    bubble('Toc toc… sta nascendo!');
    setTimeout(() => {
      pet = hatchPet(pet, Date.now()).state || hatchPet(pet, Date.now());
      hatching = false;
      bubble(`Ciao! Sono ${pet.name}!`);
      save(); renderStats();
    }, 1600);
  } else if (pet.sleeping) bubble('Zzz… sta dormendo. Accendi la luce per svegliarlo.');
  else if (pet.hunger < 35) bubble('Ho fame… 🍎');
  else if (pet.poops > 0) bubble('Ops… c\'è da pulire! 💩');
  else bubble(`Ciao! Sono ${pet.name}!`);
  save();
}
requestAnimationFrame(loop);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(() => {});
