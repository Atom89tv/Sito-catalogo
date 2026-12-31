import test from "node:test";
import assert from "node:assert/strict";
import {
  FAVORITE_FOOD,
  FOODS,
  addXp,
  applyOfflineDecay,
  canAct,
  createPet,
  feedPet,
  hatchPet,
  migrateSave,
  miniGameReward,
  petPet,
  setSleeping,
  stageForLevel,
  washPet
} from "../app/pocket-pet/pet-core.js";

const T0 = Date.parse("2026-12-31T12:00:00.000Z");
const HOUR = 3600000;

function hatchedPet(overrides = {}) {
  const base = hatchPet(createPet({ species: "cat", name: "Lumì", now: T0 }), T0).state;
  return { ...base, ...overrides };
}

test("createPet and hatchPet produce v2 state without mutation", () => {
  const egg = createPet({ species: "bunny", name: "Poffi", now: T0 });
  assert.equal(egg.version, 2);
  assert.equal(egg.species, "bunny");
  assert.equal(egg.hatched, false);
  assert.equal(egg.room, "garden");
  assert.equal(egg.sleeping, false);
  assert.equal(egg.soundOn, true);
  assert.equal(stageForLevel(egg), "egg");
  assert.equal(canAct(egg), false);

  const hatched = hatchPet(egg, T0 + 1000);
  assert.equal(hatched.ok, true);
  assert.equal(hatched.state.hatched, true);
  assert.equal(hatched.xpGained, 10);
  assert.equal(egg.hatched, false);
  assert.equal(canAct(hatched.state), true);
});

test("FOODS and favorite food contract", () => {
  assert.deepEqual(Object.keys(FOODS), ["base", "favorite", "fruit", "sweet"]);
  assert.equal(FOODS.base.hunger, 25);
  assert.equal(FOODS.favorite.hunger, 30);
  assert.equal(FOODS.favorite.happiness, 12);
  assert.equal(FOODS.fruit.hunger, 15);
  assert.equal(FOODS.fruit.cleanliness, 5);
  assert.equal(FOODS.sweet.hunger, 10);
  assert.equal(FOODS.sweet.happiness, 25);
  assert.equal(FOODS.sweet.cleanliness, -8);
  assert.deepEqual(FAVORITE_FOOD, { cat: "Pesce", dog: "Osso", bunny: "Carota" });
});

test("offline decay is cozy, capped at 24h and does not mutate", () => {
  const pet = hatchedPet({ hunger: 80, happiness: 80, cleanliness: 80, energy: 80, lastSeenAt: new Date(T0).toISOString() });
  const after10h = applyOfflineDecay(pet, T0 + 10 * HOUR);
  assert.equal(after10h.hunger, 50);
  assert.equal(after10h.happiness, 56);
  assert.equal(after10h.cleanliness, 62);
  assert.equal(after10h.energy, 55);
  assert.equal(after10h.poops, 1);
  assert.equal(pet.hunger, 80);

  const afterWeek = applyOfflineDecay(pet, T0 + 7 * 24 * HOUR);
  const afterCap = applyOfflineDecay(pet, T0 + 24 * HOUR);
  assert.deepEqual(
    [afterWeek.hunger, afterWeek.happiness, afterWeek.cleanliness, afterWeek.energy, afterWeek.poops],
    [afterCap.hunger, afterCap.happiness, afterCap.cleanliness, afterCap.energy, afterCap.poops]
  );
  assert.equal(afterWeek.poops, 3);
  assert.ok(afterWeek.hunger >= 10);
  assert.equal(afterWeek.lastSeenAt, new Date(T0 + 7 * 24 * HOUR).toISOString());
});

test("sleeping offline decay recovers energy and hunger falls slowly", () => {
  const pet = hatchedPet({
    sleeping: true,
    room: "bedroom",
    hunger: 80,
    happiness: 80,
    cleanliness: 80,
    energy: 40,
    poops: 1,
    lastSeenAt: new Date(T0).toISOString()
  });
  const after = applyOfflineDecay(pet, T0 + 5 * HOUR);
  assert.equal(after.energy, 80);
  assert.equal(after.hunger, 75);
  assert.equal(after.poops, 1);
});

test("feed base, favorite, fruit and sweet effects with XP", () => {
  const pet = hatchedPet({ hunger: 40, happiness: 50, cleanliness: 50, xp: 10 });

  const base = feedPet(pet, "base", T0);
  assert.equal(base.ok, true);
  assert.equal(base.state.hunger, 65);
  assert.equal(base.state.room, "kitchen");
  assert.ok(base.xpGained > 0);

  const favorite = feedPet(pet, "favorite", T0);
  assert.equal(favorite.state.hunger, 70);
  assert.equal(favorite.state.happiness, 62);
  assert.equal(favorite.reaction, "hearts");
  assert.equal(favorite.food.label, "Pesce");
  assert.ok(favorite.xpGained > base.xpGained);

  const fruit = feedPet(pet, "fruit", T0);
  assert.equal(fruit.state.hunger, 55);
  assert.equal(fruit.state.cleanliness, 55);

  const sweet = feedPet(pet, "sweet", T0);
  assert.equal(sweet.state.hunger, 50);
  assert.equal(sweet.state.happiness, 75);
  assert.equal(sweet.state.cleanliness, 42);
  assert.equal(sweet.state.sweetsStreak, 1);
  assert.equal(pet.hunger, 40);
});

test("three sweets cause belly ache, sweet refused, fruit unlocks and resets", () => {
  let pet = hatchedPet({ hunger: 20, happiness: 40, cleanliness: 80 });
  pet = feedPet(pet, "sweet", T0).state;
  pet = feedPet(pet, "sweet", T0).state;
  const third = feedPet(pet, "sweet", T0);
  assert.equal(third.ok, true);
  assert.equal(third.state.sweetsStreak, 3);
  assert.equal(third.state.bellyAche, true);

  const refused = feedPet(third.state, "sweet", T0);
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, "belly-ache");
  assert.equal(refused.state.sweetsStreak, 3);

  const healed = feedPet(refused.state, "fruit", T0);
  assert.equal(healed.ok, true);
  assert.equal(healed.state.bellyAche, false);
  assert.equal(healed.state.sweetsStreak, 0);

  const sweetAgain = feedPet(healed.state, "sweet", T0);
  assert.equal(sweetAgain.ok, true);
  assert.equal(sweetAgain.state.sweetsStreak, 1);
});

test("wash clears poops and raises cleanliness", () => {
  const pet = hatchedPet({ cleanliness: 35, happiness: 50, poops: 3 });
  const washed = washPet(pet, T0);
  assert.equal(washed.ok, true);
  assert.equal(washed.state.cleanliness, 95);
  assert.equal(washed.state.poops, 0);
  assert.equal(washed.state.room, "bath");
  assert.ok(washed.xpGained > 0);
  assert.equal(pet.poops, 3);
});

test("XP levels every 50 and stages", () => {
  const pet = hatchedPet({ xp: 40, level: 1 });
  const leveled = addXp(pet, 20);
  assert.equal(leveled.state.xp, 60);
  assert.equal(leveled.state.level, 2);
  assert.equal(leveled.levelsGained, 1);
  assert.equal(pet.xp, 40);

  assert.equal(stageForLevel(1), "baby");
  assert.equal(stageForLevel(2), "baby");
  assert.equal(stageForLevel(3), "young");
  assert.equal(stageForLevel(5), "young");
  assert.equal(stageForLevel(6), "adult");
  assert.equal(stageForLevel(6, false), "egg");
});

test("sleeping blocks actions and waking restores canAct", () => {
  const pet = hatchedPet();
  const sleeping = setSleeping(pet, true, T0);
  assert.equal(sleeping.ok, true);
  assert.equal(sleeping.state.sleeping, true);
  assert.equal(sleeping.state.room, "bedroom");
  assert.equal(canAct(sleeping.state), false);
  assert.equal(feedPet(sleeping.state, "base", T0).reason, "sleeping");
  assert.equal(washPet(sleeping.state, T0).reason, "sleeping");
  assert.equal(petPet(sleeping.state, T0).reason, "sleeping");
  assert.equal(miniGameReward(sleeping.state, 50, T0).reason, "sleeping");

  const awake = setSleeping(sleeping.state, false, T0 + HOUR);
  assert.equal(awake.state.sleeping, false);
  assert.equal(canAct(awake.state), true);
});

test("migration v0.1 object and string, broken saves return null", () => {
  const old = {
    species: "dog",
    name: "Bubino",
    hunger: 61,
    happy: 72,
    clean: 43,
    energy: 54,
    level: 3,
    xp: 125,
    updated: new Date(T0).toISOString()
  };
  const migrated = migrateSave(old, T0 + HOUR);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.species, "dog");
  assert.equal(migrated.happiness, 72);
  assert.equal(migrated.cleanliness, 43);
  assert.equal(migrated.hatched, true);
  assert.equal(migrated.room, "garden");
  assert.equal(migrated.poops, 0);
  assert.equal(migrated.lastSeenAt, new Date(T0).toISOString());

  const fromString = migrateSave(JSON.stringify(old), T0);
  assert.equal(fromString.name, "Bubino");
  assert.equal(migrateSave(null, T0), null);
  assert.equal(migrateSave("{rotto", T0), null);
  assert.equal(migrateSave({ species: "dragon" }, T0), null);
  assert.equal(migrateSave(42, T0), null);
});

test("v2 save migration clamps needs and preserves fields", () => {
  const pet = hatchedPet({
    hunger: 150,
    happiness: -10,
    poops: 9,
    sweetsStreak: 2,
    bellyAche: true,
    bestScore: 88,
    soundOn: false
  });
  const migrated = migrateSave(JSON.stringify(pet), T0);
  assert.equal(migrated.hunger, 100);
  assert.equal(migrated.happiness, 0);
  assert.equal(migrated.poops, 3);
  assert.equal(migrated.sweetsStreak, 2);
  assert.equal(migrated.bellyAche, true);
  assert.equal(migrated.bestScore, 88);
  assert.equal(migrated.soundOn, false);
});

test("petting gives happiness with 3 second cooldown", () => {
  const pet = hatchedPet({ happiness: 50, lastPetAt: null });
  const first = petPet(pet, T0);
  assert.equal(first.ok, true);
  assert.equal(first.state.happiness, 53);
  assert.equal(first.state.lastPetAt, new Date(T0).toISOString());
  assert.ok(first.xpGained > 0);

  const tooSoon = petPet(first.state, T0 + 2999);
  assert.equal(tooSoon.ok, false);
  assert.equal(tooSoon.reason, "cooldown");
  assert.equal(tooSoon.state.happiness, 53);

  const afterCooldown = petPet(first.state, T0 + 3000);
  assert.equal(afterCooldown.ok, true);
  assert.equal(afterCooldown.state.happiness, 56);
});

test("mini game reward updates happiness, XP, energy and bestScore", () => {
  const pet = hatchedPet({ happiness: 50, energy: 80, xp: 40, level: 1, bestScore: 30 });
  const reward = miniGameReward(pet, 50, T0);
  assert.equal(reward.ok, true);
  assert.equal(reward.state.happiness, 55);
  assert.equal(reward.state.energy, 75);
  assert.equal(reward.state.bestScore, 50);
  assert.equal(reward.xpGained, 10);
  assert.equal(reward.state.level, 2);
  assert.equal(pet.bestScore, 30);

  const lower = miniGameReward(reward.state, 20, T0);
  assert.equal(lower.state.bestScore, 50);
});
