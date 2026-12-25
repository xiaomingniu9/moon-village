import test from "node:test";
import assert from "node:assert/strict";
import { room, join, view, act, advance, expire } from "../game.js";
import { preset } from "../public/roles.js";

function setup(gods = ["seer", "witch"], wolves = 1) {
  const c = {
    ...preset(2 + wolves + gods.length),
    sheriff: false,
    gods,
    w: wolves,
  };
  const r = room("123456", c);
  const seats = Array.from({ length: c.n }, (_, i) =>
    join(r, "玩家" + (i + 1)),
  );
  const play = (n, action, t, kind) =>
    act(r, seats[n - 1], { seq: r.seq, action, t, kind });
  const see = (n) => view(r, seats[n - 1]);
  play(1, "start");
  const deck = [...Array(wolves).fill("wolf"), ...gods, "villager", "villager"];
  seats.forEach((p, i) => (p.role = deck[i]));
  const deal = () => seats.forEach((p) => play(p.id, "ready"));
  const night = () => {
    deal();
    for (let i = 0; i < c.n * 2; i++) play(1, "next");
    assert.equal(r.phase, "night");
  };
  return { r, seats, play, see, deal, night };
}
test("5 to 16 players each see only the next seat and no private keys", () => {
  for (let n = 5; n <= 16; n++) {
    const r = room("123456", preset(n));
    for (let i = 1; i <= n; i++) join(r, "P" + i);
    act(r, r.players[0], { seq: 0, action: "start" });
    for (const p of r.players) {
      const state = view(r, p);
      assert.equal(state.card, r.players[p.id % n].role);
      assert.equal(state.mine, null);
      for (const q of state.players) {
        assert.equal(q.key, undefined);
        assert.equal(q.role, undefined);
      }
    }
  }
});
test("two untimed rounds then night, pause and resume", () => {
  const { r, play, deal } = setup();
  deal();
  play(1, "pause");
  assert.throws(() => play(1, "next"));
  play(1, "pause");
  for (let i = 0; i < 10; i++) {
    assert.equal(r.round, 1 + Math.floor(i / 5));
    assert.equal(r.until, 0);
    play(1, "next");
  }
  assert.equal(r.phase, "night");
  assert.equal(r.duration, r.firstCall ? 18 : 15);
  assert.throws(() => play(3, "endStep"));
  expire(r);
  assert.equal(r.step, "witch");
});
test("wrong opening is private, disallows further actions, dawn reveals only seat", () => {
  const { r, play, see, night } = setup();
  night();
  play(4, "open");
  assert.equal(see(4).wrong, true);
  assert.equal(see(1).wrong, false);
  assert.throws(() => play(4, "skill", 1));
  assert.throws(() => play(4, "open"));
  assert.ok(!see(1).players[3].dead);
  play(1, "endStep");
  assert.throws(() => play(4, "skip"));
  play(1, "endStep");
  play(1, "endStep");
  assert.equal(r.phase, "talk");
  assert.equal(see(1).players[3].dead, true);
  assert.equal(r.events.at(-1).msg, "昨夜出局 · 4 号");
});
test("only correct wolves see their pack, tied votes result in no kill, seer checks true camp", () => {
  const { r, play, see, night } = setup(["seer"], 2);
  night();
  play(1, "open");
  play(2, "open");
  assert.deepEqual(see(2).pack, [1, 2]);
  assert.equal(see(3).pack, undefined);
  play(1, "skill", 4);
  play(2, "skill", 5);
  play(1, "done");
  play(2, "done");
  play(1, "endStep");
  play(3, "open");
  play(3, "skill", 1);
  assert.match(see(3).notes[0], /1 号是狼人/);
  assert.deepEqual(see(1).notes, []);
  play(1, "endStep");
  assert.match(r.events.at(-1).msg, /平安夜/);
  play(1, "explode");
  assert.equal(r.phase, "night");
});
test("guard plus save cancel, no consecutive guarding", () => {
  const { r, play, night, see } = setup(["witch", "guard"]);
  night();
  play(3, "open");
  play(3, "skill", 4);
  play(1, "endStep");
  play(1, "open");
  play(1, "skill", 4);
  play(1, "done");
  play(1, "endStep");
  play(2, "open");
  assert.equal(see(2).hit, 4);
  play(2, "skill", 4, "save");
  play(1, "endStep");
  assert.equal(see(1).players[3].dead, true);
  while (r.phase === "talk") play(1, "next");
  advance(r);
  assert.equal(r.phase, "verdict");
  advance(r);
  play(3, "open");
  assert.throws(() => play(3, "skill", 4));
});
test("poison blocks hunter shot, wolf kill grants it only after correct opening", () => {
  for (const cause of ["poison", "wolf", "unconfirmed"]) {
    const { r, play, night } = setup(["witch", "hunter"]);
    night();
    if (cause !== "poison") {
      play(1, "open");
      play(1, "skill", 3);
      play(1, "done");
    }
    play(1, "endStep");
    if (cause === "poison") {
      play(2, "open");
      play(2, "skill", 3, "poison");
    }
    play(1, "endStep");
    if (cause !== "unconfirmed") play(3, "open");
    play(1, "endStep");
    if (cause === "wolf") {
      assert.equal(r.phase, "shot");
      play(3, "shoot", 1);
      assert.equal(r.win, "好人");
    } else assert.equal(r.phase, "talk");
  }
});
test("ballots withheld until voting closes, runoff excludes tied seats and keeps both records", () => {
  const { r, play, night, see } = setup();
  night();
  for (let i = 0; i < 3; i++) play(1, "endStep");
  while (r.phase === "talk") play(1, "next");
  play(1, "vote", 2);
  assert.equal(see(2).ballots.length, 0);
  assert.throws(() => play(1, "vote", 3));
  play(2, "vote", 1);
  play(3, "vote", 0);
  play(4, "vote", 1);
  play(5, "vote", 2);
  assert.deepEqual(r.tie, [1, 2]);
  play(1, "next");
  play(1, "next");
  assert.throws(() => play(1, "vote", 2));
  play(3, "vote", 1);
  play(4, "vote", 1);
  advance(r);
  assert.equal(r.win, "好人");
  assert.equal(r.ballots[0].rows[2].to, 0);
  assert.equal(r.ballots[1].rows[2].to, null);
  assert.equal(r.ballots[1].runoff, true);
  play(1, "reset");
  assert.equal(r.phase, "lobby");
  assert.equal(see(1).card, undefined);
});
test("last villager lost ends game for village", () => {
  const { r, play, night } = setup();
  night();
  play(1, "open");
  play(1, "skill", 4);
  play(1, "done");
  play(1, "endStep");
  play(3, "open");
  play(3, "skill", 5, "poison");
  play(1, "endStep");
  play(1, "endStep");
  assert.equal(r.win, "狼人");
  assert.equal(r.reason, "村民全部出局");
});
test("final actor sees a private error after simultaneous dawn", () => {
  const { play, night, r, see } = setup();
  night();
  play(1, "endStep");
  play(1, "endStep");
  play(5, "open");
  expire(r);
  assert.equal(r.phase, "talk");
  assert.match(see(5).notes[0], /预言家环节睁错眼/);
  assert.doesNotMatch(JSON.stringify(see(1)), /睁错眼/);
});
test("guard cannot protect the same living player twice in a row", () => {
  const { play, night, r, see } = setup(["guard", "seer"]);
  night();
  play(2, "open");
  play(2, "skill", 4);
  while (r.phase === "night") play(1, "endStep");
  while (r.phase === "talk") play(1, "next");
  advance(r);
  assert.equal(r.phase, "verdict");
  advance(r);
  play(2, "open");
  assert.equal(see(2).players[3].dead, undefined);
  assert.ok(!see(2).targets.includes(4));
  assert.throws(() => play(2, "skill", 4));
});

test("an entire confidence night can pass with all phones untouched", () => {
  const { r, night } = setup();
  night();
  for (const step of ["wolf", "witch", "seer"]) {
    assert.equal(r.step, step);
    assert.equal(r.duration, r.firstCall ? 18 : 15);
    expire(r);
  }
  assert.equal(r.phase, "talk");
  assert.equal(r.day, 2);
  assert.equal(r.events.at(-1).msg, "昨夜是平安夜");
});
test("late openings are blocked but an active wolf has unlimited time", () => {
  const { r, play, night } = setup(["seer"], 2);
  night();
  play(1, "open");
  expire(r);
  assert.equal(r.step, "wolf");
  assert.equal(r.until, 0);
  assert.throws(() => play(2, "open"));
  play(1, "pause");
  play(1, "pause");
  assert.equal(r.until, 0);
  play(1, "skill", 4);
  play(1, "done");
  assert.equal(r.step, "seer");
  assert.equal(r.hit, 4);
  play(3, "open");
  play(3, "skill", 1);
  expire(r);
  assert.equal(r.step, "seer");
  play(3, "done");
  assert.equal(r.phase, "talk");
});
test("finishing early still lets another wolf wake, no bystander taps needed", () => {
  const { r, play, night } = setup(["seer"], 2);
  night();
  play(1, "open");
  play(1, "skill", 4);
  play(1, "done");
  play(2, "open");
  expire(r);
  assert.equal(r.step, "wolf");
  play(2, "skill", 4);
  play(2, "done");
  assert.equal(r.step, "seer");
});

function passThroughDay(r) {
  while (r.phase === "talk") advance(r);
  assert.equal(r.phase, "vote");
  advance(r);
  assert.equal(r.phase, "verdict");
  advance(r);
  assert.equal(r.phase, "night");
}
function sleepThroughNight(r) {
  while (r.phase === "night") expire(r);
}
test("third night deadline exempts villagers and only removes never-confirmed roles", () => {
  const { r, play, night, see } = setup(["seer", "witch"], 2);
  night();
  play(1, "open");
  play(1, "skill", 0);
  play(1, "done");
  sleepThroughNight(r);
  assert.ok(r.players.every((p) => !p.dead));
  passThroughDay(r);
  expire(r);
  play(4, "open");
  play(4, "done");
  sleepThroughNight(r);
  assert.equal(r.day, 3);
  assert.ok(r.players.every((p) => !p.dead));
  passThroughDay(r);
  sleepThroughNight(r);
  assert.equal(r.day, 4);
  assert.deepEqual(
    r.players.filter((p) => p.dead).map((p) => p.id),
    [2, 3],
  );
  assert.match(see(2).notes[0], /第三晚/);
  assert.doesNotMatch(JSON.stringify(see(1)), /第三晚/);
  assert.equal(r.phase, "talk");
});
test("confirmation on the last step counts, a wrong opening still eliminates a previously confirmed player", () => {
  const { r, play, night, see } = setup(["seer", "witch"], 2);
  night();
  expire(r);
  play(4, "open");
  play(4, "done");
  sleepThroughNight(r);
  passThroughDay(r);
  sleepThroughNight(r);
  passThroughDay(r);
  play(1, "open");
  play(1, "skill", 0);
  play(1, "done");
  play(4, "open");
  expire(r);
  expire(r);
  play(3, "open");
  play(3, "done");
  expire(r);
  assert.deepEqual(
    r.players.filter((p) => p.dead).map((p) => p.id),
    [2, 4],
  );
  assert.match(see(4).notes.at(-1), /睁错眼/);
});
test("players choose their own seats and gaps survive until the table is full", () => {
  const r = room("123456", { ...preset(5), sheriff: false });
  const host = join(r, "房主", 3);
  const guest = join(r, "小明", 5);
  assert.throws(() => join(r, "小红", 3), /3 号已是房主/);
  for (const bad of [0, 6, 1.5, "2", null])
    assert.throws(() => join(r, "小红", bad), /座位号应为 1 到 5/);
  assert.equal(r.players.length, 2);
  const lobby = view(r, guest);
  assert.equal(lobby.me, 5);
  assert.equal(lobby.host, 3);
  assert.deepEqual(
    lobby.players.map((p) => p.id),
    [3, 5],
  );
  const send = (p, action, data) => act(r, p, { seq: r.seq, action, ...data });
  assert.throws(() => send(guest, "seat", { t: 3 }), /已是房主/);
  const before = r.seq;
  send(guest, "seat", { t: 1 });
  assert.equal(r.seq, before);
  assert.equal(view(r, guest).me, 1);
  assert.equal(view(r, host).me, 3);
  const last = join(r, "小红", 5);
  assert.throws(() => send(host, "start"), /还有空座位/);
  assert.throws(
    () => send(host, "kick", { t: 1, name: "小红" }),
    /座位刚有变动/,
  );
  send(guest, "leave");
  assert.deepEqual(
    r.players.map((p) => p.id),
    [3, 5],
  );
  send(host, "kick", { t: 5, name: last.name });
  assert.deepEqual(r.players, [host]);
  for (const seat of [4, 1, 5, 2]) join(r, "座位" + seat, seat);
  send(host, "start");
  assert.deepEqual(
    r.players.map((p) => p.id),
    [1, 2, 3, 4, 5],
  );
  assert.throws(() => send(host, "seat", { t: 1 }));
});
test("a smaller table cannot remove an occupied seat", () => {
  const r = room("123456", preset(8));
  const host = join(r, "房主", 1);
  join(r, "小明", 7);
  const resize = (n) =>
    act(r, host, { seq: r.seq, action: "config", c: preset(n) });
  assert.throws(() => resize(6), /7 号已有人坐/);
  resize(7);
  assert.equal(r.c.n, 7);
});
