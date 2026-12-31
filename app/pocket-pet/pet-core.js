/**
 * Lumì pocket-pet core v0.2.0
 * Pure logic only: no DOM, storage, network or timers.
 * Every action returns a new state and never mutates its input.
 */

export const PET_SAVE_VERSION = 2;
export const SPECIES = Object.freeze(["cat", "dog", "bunny"]);
export const ROOMS = Object.freeze(["kitchen", "garden", "bath", "bedroom"]);

export const FAVORITE_FOOD = Object.freeze({
  cat: "Pesce",
  dog: "Osso",
  bunny: "Carota"
});

export const FOODS = Object.freeze({
  base: Object.freeze({
    id: "base",
    label: "Pappa",
    hunger: 25,
    happiness: 0,
    cleanliness: 0,
    xp: 5,
    reaction: "eat"
  }),
  favorite: Object.freeze({
    id: "favorite",
    label: "Preferito",
    hunger: 30,
    happiness: 12,
    cleanliness: 0,
    xp: 8,
    reaction: "hearts"
  }),
  fruit: Object.freeze({
    id: "fruit",
    label: "Frutta",
    hunger: 15,
    happiness: 0,
    cleanliness: 5,
    xp: 6,
    reaction: "eat"
  }),
  sweet: Object.freeze({
    id: "sweet",
    label: "Dolce",
    hunger: 10,
    happiness: 25,
    cleanliness: -8,
    xp: 3,
    reaction: "hearts"
  })
});

const NEED_KEYS = ["hunger", "happiness", "cleanliness", "energy"];
const COZY_NEED_FLOOR = 10;
const OFFLINE_CAP_HOURS = 24;
const PET_COOLDOWN_MS = 3000;

function finiteNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamp(value, min = 0, max = 100) {
  return Math.min(max, Math.max(min, finiteNumber(value, min)));
}

function roundNeed(value) {
  return Math.round(clamp(value) * 10) / 10;
}

function cleanName(value, fallback = "Lumì") {
  const name = String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 32);
  return name || fallback;
}

function toTime(value, fallback = Date.now()) {
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isFinite(time) ? time : fallback;
  }
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }
  return fallback;
}

function toIso(value, fallback = Date.now()) {
  return new Date(toTime(value, fallback)).toISOString();
}

function normalizeSpecies(value, fallback = "cat") {
  return SPECIES.includes(value) ? value : fallback;
}

function normalizeRoom(value, fallback = "garden") {
  return ROOMS.includes(value) ? value : fallback;
}

function levelFromXp(xp) {
  return 1 + Math.floor(Math.max(0, finiteNumber(xp, 0)) / 50);
}

function cloneState(state = {}) {
  const species = normalizeSpecies(state.species);
  const xp = Math.max(0, Math.floor(finiteNumber(state.xp, 0)));
  const now = Date.now();
  return {
    version: PET_SAVE_VERSION,
    species,
    name: cleanName(state.name),
    hunger: roundNeed(state.hunger ?? 80),
    happiness: roundNeed(state.happiness ?? 80),
    cleanliness: roundNeed(state.cleanliness ?? 80),
    energy: roundNeed(state.energy ?? 80),
    xp,
    level: Math.max(1, Math.floor(finiteNumber(state.level, levelFromXp(xp)))),
    sleeping: Boolean(state.sleeping),
    room: normalizeRoom(state.room),
    poops: Math.round(clamp(state.poops ?? 0, 0, 3)),
    sweetsStreak: Math.max(0, Math.floor(finiteNumber(state.sweetsStreak, 0))),
    bellyAche: Boolean(state.bellyAche),
    bestScore: Math.max(0, Math.floor(finiteNumber(state.bestScore, 0))),
    hatched: Boolean(state.hatched),
    createdAt: toIso(state.createdAt, now),
    lastSeenAt: toIso(state.lastSeenAt, now),
    lastPetAt: state.lastPetAt ? toIso(state.lastPetAt, now) : null,
    soundOn: state.soundOn === undefined ? true : Boolean(state.soundOn)
  };
}

function syncLevel(state) {
  state.level = Math.max(state.level, levelFromXp(state.xp));
  return state;
}

function result(state, {
  ok = true,
  reason = null,
  reaction = null,
  xpGained = 0,
  extra = {}
} = {}) {
  return { state, ok, reason, reaction, xpGained, ...extra };
}

export function createPet({ species = "cat", name = "Lumì", now = Date.now() } = {}) {
  const timestamp = toIso(now);
  return {
    version: PET_SAVE_VERSION,
    species: normalizeSpecies(species),
    name: cleanName(name),
    hunger: 80,
    happiness: 80,
    cleanliness: 80,
    energy: 80,
    xp: 0,
    level: 1,
    sleeping: false,
    room: "garden",
    poops: 0,
    sweetsStreak: 0,
    bellyAche: false,
    bestScore: 0,
    hatched: false,
    createdAt: timestamp,
    lastSeenAt: timestamp,
    lastPetAt: null,
    soundOn: true
  };
}

export function migrateSave(raw, now = Date.now()) {
  if (raw === null || raw === undefined || raw === "") return null;
  let parsed = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  if (!SPECIES.includes(parsed.species)) return null;

  const timestamp = toIso(now);
  if (parsed.version === PET_SAVE_VERSION) {
    return cloneState({
      ...parsed,
      createdAt: parsed.createdAt || timestamp,
      lastSeenAt: parsed.lastSeenAt || timestamp
    });
  }

  const looksLikeV01 = [
    "happy",
    "clean",
    "updated",
    "hunger",
    "energy",
    "level",
    "xp"
  ].some((key) => key in parsed);
  if (!looksLikeV01) return null;

  const updatedAt = parsed.updated ? toIso(parsed.updated, toTime(now)) : timestamp;
  const xp = Math.max(0, Math.floor(finiteNumber(parsed.xp, 0)));
  return cloneState({
    version: PET_SAVE_VERSION,
    species: parsed.species,
    name: parsed.name,
    hunger: parsed.hunger ?? 80,
    happiness: parsed.happy ?? parsed.happiness ?? 80,
    cleanliness: parsed.clean ?? parsed.cleanliness ?? 80,
    energy: parsed.energy ?? 80,
    xp,
    level: Math.max(1, Math.floor(finiteNumber(parsed.level, levelFromXp(xp)))),
    sleeping: false,
    room: "garden",
    poops: 0,
    sweetsStreak: 0,
    bellyAche: false,
    bestScore: 0,
    hatched: true,
    createdAt: parsed.createdAt || updatedAt,
    lastSeenAt: updatedAt,
    lastPetAt: null,
    soundOn: true
  });
}

export function applyOfflineDecay(state, now = Date.now()) {
  const next = cloneState(state);
  const currentTime = toTime(now);
  const previousTime = toTime(next.lastSeenAt, currentTime);
  const elapsedHours = clamp((currentTime - previousTime) / 3600000, 0, OFFLINE_CAP_HOURS);

  if (elapsedHours > 0 && next.hatched) {
    if (next.sleeping) {
      next.energy = roundNeed(next.energy + elapsedHours * 8);
      next.hunger = roundNeed(Math.max(COZY_NEED_FLOOR, next.hunger - elapsedHours * 1));
      next.happiness = roundNeed(Math.max(COZY_NEED_FLOOR, next.happiness - elapsedHours * 0.5));
      next.cleanliness = roundNeed(Math.max(COZY_NEED_FLOOR, next.cleanliness - elapsedHours * 0.5));
    } else {
      next.hunger = roundNeed(Math.max(COZY_NEED_FLOOR, next.hunger - elapsedHours * 3));
      next.happiness = roundNeed(Math.max(COZY_NEED_FLOOR, next.happiness - elapsedHours * 2));
      next.cleanliness = roundNeed(Math.max(COZY_NEED_FLOOR, next.cleanliness - elapsedHours * 1.5));
      next.energy = roundNeed(Math.max(COZY_NEED_FLOOR, next.energy - elapsedHours * 2.5));

      const newPoops = Math.floor(elapsedHours / 8);
      const poopsBefore = next.poops;
      next.poops = Math.min(3, next.poops + newPoops);
      const addedPoops = next.poops - poopsBefore;
      if (addedPoops > 0) {
        next.happiness = roundNeed(Math.max(COZY_NEED_FLOOR, next.happiness - addedPoops * 4));
        next.cleanliness = roundNeed(Math.max(COZY_NEED_FLOOR, next.cleanliness - addedPoops * 3));
      }
    }
  }

  next.lastSeenAt = new Date(currentTime).toISOString();
  return next;
}

export function canAct(state) {
  const current = cloneState(state);
  return current.hatched && !current.sleeping;
}

export function addXp(state, amount = 0) {
  const next = cloneState(state);
  const gained = Math.max(0, Math.floor(finiteNumber(amount, 0)));
  const levelBefore = next.level;
  next.xp += gained;
  syncLevel(next);
  return {
    state: next,
    xpGained: gained,
    levelsGained: Math.max(0, next.level - levelBefore),
    level: next.level
  };
}

function applyXp(next, amount) {
  const gained = Math.max(0, Math.floor(finiteNumber(amount, 0)));
  next.xp += gained;
  syncLevel(next);
  return gained;
}

export function stageForLevel(levelOrState, hatched = true) {
  let level = levelOrState;
  let isHatched = hatched;
  if (levelOrState && typeof levelOrState === "object") {
    level = levelOrState.level;
    isHatched = levelOrState.hatched;
  }
  if (!isHatched) return "egg";
  const normalizedLevel = Math.max(1, Math.floor(finiteNumber(level, 1)));
  if (normalizedLevel <= 2) return "baby";
  if (normalizedLevel <= 5) return "young";
  return "adult";
}

export function hatchPet(state, now = Date.now()) {
  const next = cloneState(state);
  if (next.hatched) {
    return result(next, { ok: false, reason: "already-hatched", reaction: null });
  }
  next.hatched = true;
  next.room = "garden";
  next.lastSeenAt = toIso(now);
  const xpGained = applyXp(next, 10);
  return result(next, { reaction: "hatch", xpGained });
}

export function feedPet(state, foodId = "base", now = Date.now()) {
  const next = cloneState(state);
  const food = FOODS[foodId];
  if (!food) {
    return result(next, { ok: false, reason: "unknown-food" });
  }
  if (!next.hatched) {
    return result(next, { ok: false, reason: "not-hatched" });
  }
  if (next.sleeping) {
    return result(next, { ok: false, reason: "sleeping", reaction: "sleep" });
  }
  if (foodId === "sweet" && next.bellyAche) {
    return result(next, { ok: false, reason: "belly-ache", reaction: "refuse" });
  }

  next.hunger = roundNeed(next.hunger + food.hunger);
  next.happiness = roundNeed(next.happiness + food.happiness);
  next.cleanliness = roundNeed(next.cleanliness + food.cleanliness);
  next.room = "kitchen";
  next.lastSeenAt = toIso(now);

  if (foodId === "sweet") {
    next.sweetsStreak += 1;
    if (next.sweetsStreak >= 3) next.bellyAche = true;
  } else if (foodId === "fruit") {
    next.sweetsStreak = 0;
    next.bellyAche = false;
  } else {
    next.sweetsStreak = Math.max(0, next.sweetsStreak - 1);
    if (next.sweetsStreak === 0) next.bellyAche = false;
  }

  const xpGained = applyXp(next, food.xp);
  return result(next, {
    reaction: food.reaction,
    xpGained,
    extra: {
      food: {
        ...food,
        label: foodId === "favorite" ? FAVORITE_FOOD[next.species] : food.label
      }
    }
  });
}

export function washPet(state, now = Date.now()) {
  const next = cloneState(state);
  if (!next.hatched) return result(next, { ok: false, reason: "not-hatched" });
  if (next.sleeping) return result(next, { ok: false, reason: "sleeping", reaction: "sleep" });
  next.cleanliness = roundNeed(Math.max(95, next.cleanliness + 45));
  next.happiness = roundNeed(next.happiness + 3);
  next.poops = 0;
  next.room = "bath";
  next.lastSeenAt = toIso(now);
  const xpGained = applyXp(next, 5);
  return result(next, { reaction: "wash", xpGained });
}

export function petPet(state, now = Date.now()) {
  const next = cloneState(state);
  if (!next.hatched) return result(next, { ok: false, reason: "not-hatched" });
  if (next.sleeping) return result(next, { ok: false, reason: "sleeping", reaction: "sleep" });
  const currentTime = toTime(now);
  const lastPetTime = next.lastPetAt ? toTime(next.lastPetAt, 0) : null;
  if (lastPetTime !== null && currentTime - lastPetTime < PET_COOLDOWN_MS) {
    return result(next, {
      ok: false,
      reason: "cooldown",
      reaction: null,
      extra: { cooldownMs: PET_COOLDOWN_MS - Math.max(0, currentTime - lastPetTime) }
    });
  }
  next.happiness = roundNeed(next.happiness + 3);
  next.lastPetAt = new Date(currentTime).toISOString();
  next.lastSeenAt = next.lastPetAt;
  const xpGained = applyXp(next, 2);
  return result(next, { reaction: "hearts", xpGained });
}

export function setSleeping(state, sleeping = true, now = Date.now()) {
  const next = cloneState(state);
  if (!next.hatched) return result(next, { ok: false, reason: "not-hatched" });
  next.sleeping = Boolean(sleeping);
  if (next.sleeping) next.room = "bedroom";
  next.lastSeenAt = toIso(now);
  return result(next, {
    reaction: next.sleeping ? "sleep" : "wake",
    xpGained: 0
  });
}

export function miniGameReward(state, score = 0, now = Date.now()) {
  const next = cloneState(state);
  if (!next.hatched) return result(next, { ok: false, reason: "not-hatched" });
  if (next.sleeping) return result(next, { ok: false, reason: "sleeping", reaction: "sleep" });
  const normalizedScore = Math.max(0, Math.floor(finiteNumber(score, 0)));
  const happinessGain = normalizedScore === 0 ? 0 : clamp(Math.round(normalizedScore / 10), 1, 20);
  const xpAmount = normalizedScore === 0 ? 0 : clamp(Math.round(normalizedScore / 5), 1, 25);
  next.happiness = roundNeed(next.happiness + happinessGain);
  next.energy = roundNeed(Math.max(COZY_NEED_FLOOR, next.energy - 5));
  next.bestScore = Math.max(next.bestScore, normalizedScore);
  next.room = "garden";
  next.lastSeenAt = toIso(now);
  const xpGained = applyXp(next, xpAmount);
  return result(next, {
    reaction: normalizedScore > 0 ? "play" : null,
    xpGained,
    extra: {
      score: normalizedScore,
      happinessGained: happinessGain,
      bestScore: next.bestScore
    }
  });
}
