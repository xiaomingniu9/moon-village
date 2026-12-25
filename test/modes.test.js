import test from "node:test";
import assert from "node:assert/strict";
import { room, join, act, view, advance } from "../game.js";
import { preset } from "../public/roles.js";

function table(options = {}) {
  const c = { ...preset(5, "classic"), ...options };
  const r = room("123456", c);
  for (let i = 1; i <= c.n; i++) join(r, "玩家" + i);
  const play = (id, action, data = {}) =>
    act(r, r.players[id - 1], { seq: r.seq, action, ...data });
  const see = (id) => view(r, r.players[id - 1]);
  play(1, "start");
  const deck = ["wolf", ...c.gods];
  r.players.forEach((p, i) => (p.role = deck[i] || "villager"));
  function untilDay() {
    advance(r);
    while (r.phase === "night") advance(r);
  }
  function signup(...ids) {
    for (const p of r.players.filter((p) => !p.dead))
      play(p.id, "signup", { run: ids.includes(p.id) });
  }
  const skipTalk = () => {
    while (["campaign", "talk"].includes(r.phase)) advance(r);
  };
  const ballot = (choices) => {
    for (const [seat, t] of Object.entries(choices)) play(+seat, "vote", { t });
  };
  return { r, play, see, untilDay, signup, skipTalk, ballot };
}

test("defaults, valid combinations and input validation", () => {
  const c = preset();
  assert.equal(c.mode, "confidence");
  assert.equal(c.winRule, "edge");
  assert.equal(c.sheriff, true);
  for (const mode of ["classic", "confidence"])
    for (const sheriff of [false, true])
      for (const winRule of ["edge", "city"]) {
        const settings = { ...c, mode, sheriff, winRule };
        assert.deepEqual(room("123456", settings).c, settings);
      }
  for (const invalid of [
    { mode: "other" },
    { winRule: "other" },
    { sheriff: "no" },
  ])
    assert.throws(() => room("123456", { ...c, ...invalid }));
});

test("classic shows only own card, only actual actors act at night and day one has exile", () => {
  const { r, play, see, skipTalk } = table({ sheriff: false });
  assert.equal(see(1).card, "wolf");
  assert.equal(see(2).mine, "seer");
  assert.equal(see(2).next, undefined);
  assert.ok(see(1).players.every((p) => !p.role));
  advance(r);
  assert.deepEqual(see(1).pack, [1]);
  assert.equal(see(3).step, undefined);
  assert.throws(() => play(3, "open"));
  assert.throws(() => play(2, "skill", { t: 4 }));
  play(1, "skill", { t: 0 });
  play(1, "done");
  play(3, "done");
  play(2, "skill", { t: 1 });
  assert.ok(see(2).notes[0].includes("狼人"));
  assert.equal(see(3).notes.length, 0);
  play(2, "done");
  assert.equal(r.phase, "talk");
  assert.equal(r.day, 1);
  skipTalk();
  assert.equal(r.phase, "vote");
  advance(r);
  assert.equal(r.phase, "verdict");
  advance(r);
  assert.equal(r.phase, "night");
  assert.equal(r.day, 2);
});

test("confidence: secret signup, election, chief last for both rounds, no day one exile", () => {
  const { r, play, see, untilDay, skipTalk, ballot } = table({
    mode: "confidence",
  });
  assert.equal(see(1).card, "seer");
  assert.equal(see(1).mine, null);
  untilDay();
  play(1, "signup", { run: true });
  assert.equal(see(1).signed, true);
  assert.equal(see(2).signed, undefined);
  assert.equal(see(2).candidates, undefined);
  assert.throws(() => play(1, "signup", { run: false }));
  play(2, "signup", { run: true });
  advance(r);
  assert.equal(r.phase, "campaign");
  assert.equal(r.until, 0);
  skipTalk();
  assert.throws(() => play(2, "vote", { t: 1 }));
  assert.throws(() => play(3, "vote", { t: 4 }));
  ballot({ 3: 1, 4: 2, 5: 2 });
  assert.equal(r.phase, "direction");
  assert.throws(() => play(1, "direction", { t: 1 }));
  play(2, "direction", { t: -1 });
  assert.deepEqual(r.order, [1, 5, 4, 3, 2]);
  for (let i = 0; i < 5; i++) advance(r);
  assert.equal(r.round, 2);
  skipTalk();
  assert.equal(r.phase, "night");
  assert.equal(r.duration, r.firstCall ? 18 : 15);
  assert.equal(r.ballots.length, 1);
  assert.equal(r.ballots[0].election, true);
});

test("runoff is limited to one round and a second tie loses the badge", () => {
  const { r, untilDay, signup, skipTalk, ballot } = table();
  untilDay();
  signup(2, 3);
  for (let i = 0; i < 2; i++) {
    assert.equal(r.phase, "campaign");
    skipTalk();
    ballot({ 1: 2, 4: 3, 5: 0 });
  }
  assert.equal(r.phase, "talk");
  assert.equal(r.chief, 0);
  assert.deepEqual(
    r.ballots.map((b) => b.runoff),
    [false, true],
  );
});
test("no candidates, sole candidate, withdrawal, no voters and election timeout", () => {
  for (const ids of [[], [2], [2, 3], [1, 2, 3, 4, 5], [1, 2, 3]]) {
    const { r, untilDay, signup, play } = table();
    untilDay();
    signup(...ids);
    if (ids.length === 2) {
      assert.throws(() => play(3, "withdraw"));
      play(2, "withdraw");
      assert.equal(r.chief, 3);
    } else if (ids.length === 1) assert.equal(r.chief, 2);
    else {
      while (r.phase === "campaign") advance(r);
      if (r.phase === "elect") advance(r);
      assert.equal(r.chief, 0);
      assert.equal(r.phase, "talk");
    }
  }
});
test("the extra half vote breaks an exile tie and is recorded", () => {
  const { r, untilDay, signup, skipTalk, ballot } = table();
  untilDay();
  signup(2);
  advance(r);
  assert.deepEqual(r.order, [3, 4, 5, 1, 2]);
  skipTalk();
  ballot({ 1: 4, 2: 5, 3: 4, 4: 5, 5: 0 });
  assert.deepEqual(r.ballots[0].high, [5]);
  assert.equal(r.ballots[0].rows[1].weight, 1.5);
  assert.equal(r.players[4].dead, true);
});
test("only the outgoing chief can transfer or tear up the badge, timeout discards it", () => {
  for (const to of [0, 3, null]) {
    const { r, untilDay, signup, skipTalk, ballot, play, see } = table();
    untilDay();
    signup(2);
    advance(r);
    skipTalk();
    ballot({ 1: 2, 2: 0, 3: 2, 4: 2, 5: 2 });
    assert.equal(r.phase, "badge");
    assert.equal(see(1).targets, undefined);
    assert.throws(() => play(1, "badge", { t: 3 }));
    assert.throws(() => play(2, "badge", { t: 2 }));
    if (to === null) advance(r);
    else play(2, "badge", { t: to });
    assert.equal(r.chief, to || 0);
    assert.equal(r.phase, "verdict");
    advance(r);
    assert.equal(r.phase, "night");
    while (r.phase === "night") advance(r);
    assert.equal(r.phase, to ? "direction" : "talk");
  }
});
test("first dawn casualty is ineligible and a night death transfers the badge before speeches", () => {
  const { r, play, see, signup, skipTalk } = table({ winRule: "city" });
  advance(r);
  function kill(t) {
    play(1, "skill", { t });
    play(1, "done");
    while (r.phase === "night") advance(r);
  }
  kill(5);
  assert.equal(see(5).canRun, false);
  assert.throws(() => play(5, "signup", { run: true }));
  signup(4);
  advance(r);
  skipTalk();
  advance(r);
  assert.equal(r.phase, "verdict");
  advance(r);
  kill(4);
  assert.equal(r.phase, "badge");
  play(4, "badge", { t: 1 });
  assert.equal(r.phase, "direction");
});
test("edge ends at last god, city waits for all good players to die", () => {
  for (const winRule of ["edge", "city"]) {
    const { r, play, skipTalk } = table({
      gods: ["seer"],
      sheriff: false,
      winRule,
    });
    advance(r);
    for (let t = 2; t <= 5; t++) {
      play(1, "skill", { t });
      play(1, "done");
      if (r.phase === "night") advance(r);
      if (winRule === "edge" || t === 5) break;
      assert.equal(r.phase, "talk");
      skipTalk();
      advance(r);
      assert.equal(r.phase, "verdict");
      advance(r);
    }
    assert.equal(r.win, "狼人");
    assert.equal(
      r.reason,
      winRule === "edge" ? "神职全部出局" : "好人全部出局",
    );
  }
});

test("classic keeps showing the exact wolf card and never calls king or white alone", () => {
  const { r, see } = table({
    n: 9,
    w: 3,
    specials: ["king", "white", "beauty"],
    sheriff: false,
  });
  r.players.forEach(
    (p, i) => (p.role = ["king", "white", "beauty", "seer"][i] || "villager"),
  );
  advance(r);
  assert.equal(r.step, "wolf");
  assert.deepEqual(r.steps, ["beauty", "witch", "seer"]);
  assert.equal(see(1).mine, "king");
  assert.equal(see(1).campOnly, false);
  assert.ok(see(1).targets.includes(1));
});
test("classic has no third night penalty", () => {
  const { r, untilDay, skipTalk } = table({ sheriff: false });
  untilDay();
  for (let day = 1; day <= 3; day++) {
    assert.equal(r.day, day);
    assert.ok(r.players.every((p) => !p.dead));
    skipTalk();
    advance(r);
    assert.equal(r.phase, "verdict");
    advance(r);
    while (r.phase === "night") advance(r);
  }
  assert.equal(r.day, 4);
  assert.ok(r.players.every((p) => !p.dead));
});

test("the table sees the vote and hears last words before night falls", () => {
  const { r, play, see, untilDay, skipTalk, ballot } = table({
    sheriff: false,
  });
  untilDay();
  skipTalk();
  ballot({ 1: 4, 2: 4, 3: 4, 4: 0, 5: 0 });
  assert.equal(r.phase, "verdict");
  assert.equal(r.until, 0);
  assert.equal(see(2).lastWords, 4);
  assert.equal(see(2).ballots.at(-1).rows.length, 5);
  assert.throws(() => play(3, "next"));
  play(4, "next");
  assert.equal(r.phase, "night");
  const other = table({ sheriff: false });
  other.untilDay();
  other.skipTalk();
  other.ballot({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
  assert.equal(other.r.phase, "verdict");
  assert.equal(other.see(1).lastWords, 0);
  assert.equal(other.r.duration, 20);
  advance(other.r);
  assert.equal(other.r.phase, "night");
});
