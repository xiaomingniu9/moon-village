import test from "node:test";
import assert from "node:assert/strict";
import { room, join, act, advance, view } from "../game.js";
import { preset, gods, specials, isWolf } from "../public/roles.js";

function table(deck, mode = "classic") {
  const r = room("123456", {
    ...preset(deck.length, mode),
    sheriff: false,
    w: deck.filter(isWolf).length,
    specials: deck.filter((k) => specials.includes(k)),
    gods: deck.filter((k) => gods.includes(k)),
  });
  deck.forEach((_, i) => join(r, "P" + i, i + 1));
  const play = (id, action, t, kind, to) =>
    act(r, r.players[id - 1], { seq: r.seq, action, t, kind, to });
  const see = (id) => view(r, r.players[id - 1]);
  play(1, "start");
  assert.deepEqual(r.players.map((p) => p.role).sort(), [...deck].sort());
  r.players.forEach((p, i) => (p.role = deck[i]));
  function until(phase, step) {
    for (let i = 0; i < 100; i++) {
      if (r.phase === phase && (!step || r.step === step)) return;
      if (r.phase === "end") break;
      advance(r);
    }
    assert.fail("Expected " + phase + " " + step + " from " + r.phase);
  }
  return { r, play, see, until };
}

test("machine is classic only and stays outside the pack, medium sees the disguise but seer still sees a wolf", () => {
  const deck = [
    "wolf",
    "machine",
    "medium",
    "seer",
    "witch",
    "villager",
    "villager",
  ];
  assert.throws(() => table(deck, "confidence"), /机械狼仅限普通模式/);
  const { play, see, until } = table(deck);
  until("night", "wolf");
  assert.deepEqual(see(1).pack, [1]);
  assert.equal(see(2).pack, undefined);
  assert.throws(() => play(2, "skill", 5, "study"));
  until("night", "machine");
  assert.deepEqual(see(2).machine.options, ["study"]);
  assert.throws(() => play(2, "skill", 3, "bite"));
  play(2, "skill", 5, "study");
  assert.throws(() => play(2, "skill", 4, "study"));
  assert.throws(() => play(2, "skill", 4, "metalPoison"));
  assert.equal(see(1).machine, undefined);
  until("night", "medium");
  play(3, "skill", 2);
  assert.match(see(3).notes.at(-1), /2 号是女巫/);
  assert.deepEqual(see(1).notes, []);
  play(3, "done");
  play(4, "skill", 2);
  assert.match(see(4).notes.at(-1), /2 号是狼人/);
  play(4, "done");
  assert.throws(() => play(2, "explode"));
  play(1, "explode");
  until("night", "machine");
  assert.deepEqual(see(2).machine.options, ["bite", "metalPoison"]);
  play(2, "skill", 6, "bite");
  play(2, "skill", 3, "metalPoison");
  assert.throws(() => play(2, "skill", 5, "metalPoison"));
  until("talk");
  assert.ok(see(2).players[2].dead && see(2).players[5].dead);
  until("night", "machine");
  assert.deepEqual(see(2).machine.options, ["bite"]);
});

test("machine learns double attack, breaks protection and cannot repeat it", () => {
  const { play, see, until } = table([
    "wolf",
    "machine",
    "guard",
    "witch",
    "villager",
    "villager",
  ]);
  until("night", "machine");
  play(2, "skill", 1, "study");
  until("talk");
  play(1, "explode");
  until("night", "guard");
  play(3, "skill", 5);
  until("night", "machine");
  assert.throws(() => play(2, "skill", 5, "double"));
  play(2, "skill", 5, "bite");
  play(2, "skill", 5, "double");
  until("talk");
  assert.ok(see(2).players[4].dead);
  until("night", "machine");
  play(2, "skill", 6, "bite");
  assert.throws(() => play(2, "skill", 6, "double"));
});

test("machine can strongly guard itself from poison once", () => {
  const { play, see, until } = table([
    "wolf",
    "machine",
    "guard",
    "witch",
    "villager",
    "villager",
  ]);
  until("night", "machine");
  play(2, "skill", 3, "study");
  until("talk");
  until("night", "machine");
  play(2, "skill", 2, "metalGuard");
  play(2, "done");
  play(4, "skill", 2, "poison");
  assert.ok(!see(2).players[1].dead);
  until("night", "machine");
  assert.deepEqual(see(2).machine.options, []);
});

test("mixed couple and Cupid alone see the bond from dawn, surviving Cupid blocks ordinary victory", () => {
  const { play, see, until, r } = table([
    "wolf",
    "cupid",
    "medium",
    "villager",
    "villager",
  ]);
  until("night", "cupid");
  assert.throws(() => play(2, "done"));
  assert.throws(() => play(2, "skill", 1, "pair", 1));
  assert.throws(() => play(2, "skill", 1, "pair", 2));
  play(2, "skill", 1, "pair", 4);
  assert.equal(see(1).bond, undefined);
  until("talk");
  assert.deepEqual(see(1).bond, { pair: [1, 4], mixed: true });
  assert.deepEqual(see(4).bond, see(1).bond);
  assert.equal(see(2).bond.cupid, 2);
  assert.equal(see(3).bond, undefined);
  play(1, "explode");
  assert.ok(r.players[3].dead);
  assert.equal(r.phase, "night");
  assert.equal(r.win, undefined);
});

test("mixed lovers and Cupid win by eliminating all other players", () => {
  const { play, see, until, r } = table([
    "wolf",
    "cupid",
    "witch",
    "villager",
    "villager",
  ]);
  until("night", "cupid");
  play(2, "skill", 1, "pair", 4);
  play(1, "skill", 3);
  play(1, "done");
  play(3, "skill", 5, "poison");
  assert.equal(r.phase, "end");
  assert.equal(r.win, "第三方");
  assert.deepEqual(see(3).bond, { pair: [1, 4], mixed: true, cupid: 2 });
});

test("same-camp lovers retain their sides and heartbreak suppresses the hunter shot", () => {
  const { play, until, r } = table([
    "wolf",
    "cupid",
    "hunter",
    "villager",
    "villager",
  ]);
  until("night", "cupid");
  play(2, "skill", 3, "pair", 4);
  assert.equal(r.bond.mixed, false);
  play(1, "skill", 4);
  play(1, "done");
  assert.ok(r.players[2].dead);
  assert.equal(r.phase, "talk");
  play(1, "explode");
  assert.equal(r.win, "好人");
});

test("confidence Cupid can wait until night three, the medium must also confirm", () => {
  const { play, until, r } = table(
    ["wolf", "cupid", "medium", "villager", "villager"],
    "confidence",
  );
  until("night", "wolf");
  play(1, "open");
  play(1, "skill", 0);
  play(1, "done");
  until("night", "cupid");
  assert.equal(r.day, 2);
  advance(r);
  until("night", "cupid");
  assert.equal(r.day, 3);
  play(2, "open");
  play(2, "skill", 4, "pair", 5);
  until("talk");
  assert.ok(!r.players[1].dead && r.players[1].awake);
  assert.ok(r.players[2].dead);
  assert.equal(r.bond.mixed, false);
});
