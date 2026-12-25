import test from "node:test";
import assert from "node:assert/strict";
import { room, join, view, act, advance } from "../game.js";
import { preset } from "../public/roles.js";
function setup(
  specials = ["king", "white", "beauty"],
  gods = ["knight", "fool", "elder"],
) {
  const n = specials.length + gods.length + 3;
  const r = room("999999", {
    ...preset(n),
    sheriff: false,
    w: specials.length,
    specials,
    gods,
  });
  for (let i = 0; i < n; i++) join(r, "p" + (i + 1));
  function play(i, action, t, kind) {
    act(r, r.players[i - 1], { action, t, kind, seq: r.seq });
  }
  function see(i) {
    return view(r, r.players[i - 1]);
  }
  function through(phase, step) {
    for (let i = 0; i < 50; i++) {
      if (r.phase === phase && (!step || r.step === step)) return;
      if (r.phase === "end") break;
      advance(r);
    }
    assert.fail("Unreachable " + phase + " " + step + " from " + r.phase);
  }
  play(1, "start");
  const deck = [...specials, ...gods, ...Array(3).fill("villager")];
  assert.deepEqual(r.players.map((p) => p.role).sort(), [...deck].sort());
  r.players.forEach((p, i) => (p.role = deck[i]));
  through("night", "wolf");
  function skill(i, t, kind) {
    play(i, "open");
    play(i, "skill", t, kind);
  }
  function voteFor(id) {
    through("vote");
    for (const p of r.players)
      if (r.phase === "vote" && see(p.id).canVote)
        play(p.id, "vote", p.id === id ? 0 : id);
  }
  return { r, play, see, through, skill, voteFor };
}
test("composition accepts replacements, refuses duplicates and excess", () => {
  assert.throws(() =>
    room("123456", { ...preset(5), specials: ["king", "white"] }),
  );
  assert.throws(() =>
    room("123456", { ...preset(9), specials: ["king", "king"] }),
  );
  assert.throws(() => room("123456", { ...preset(9), specials: ["seer"] }));
});
test("all special wolves share one phase, seer recognizes their camp, villagers never see pack", () => {
  const { play, see, through, skill } = setup(
    ["king", "white", "beauty"],
    ["seer"],
  );
  for (const id of [1, 2, 3]) play(id, "open");
  assert.deepEqual(see(1).pack, [1, 2, 3]);
  assert.equal(see(5).pack, undefined);
  assert.throws(() => play(3, "skill", 3));
  through("night", "seer");
  skill(4, 3);
  assert.match(see(4).notes[0], /狼人/);
});
test("king can self-target and trade shots with a hunter without role disclosure", () => {
  const { r, skill, play, see, through } = setup(
    ["king", "beauty"],
    ["hunter", "seer"],
  );
  through("night", "king");
  play(1, "open");
  through("night", "wolf");
  skill(1, 1);
  play(1, "done");
  through("night", "hunter");
  play(3, "open");
  through("shot");
  assert.equal(r.shooter, 1);
  assert.equal(see(4).players[0].role, undefined);
  play(1, "shoot", 3);
  assert.equal(r.shooter, 3);
  play(3, "shoot", 2);
  assert.equal(r.win, "好人");
});
test("poison and voluntary explosion do not arm king", () => {
  const { r, play, through, skill } = setup(["king"], ["witch"]);
  through("night", "king");
  play(1, "open");
  through("night", "witch");
  skill(2, 1, "poison");
  advance(r);
  assert.equal(r.phase, "end");
  const other = setup(["king"], ["witch"]);
  other.through("night", "king");
  other.play(1, "open");
  other.through("talk");
  other.play(1, "explode");
  assert.equal(other.r.phase, "end");
});
test("white wolf detonation kills one target without permitting a retaliatory shot", () => {
  const { r, play, see, through } = setup(
    ["white", "king"],
    ["hunter", "elder"],
  );
  through("night", "white");
  play(1, "open");
  through("night", "hunter");
  play(3, "open");
  through("talk");
  assert.equal(see(1).special, "explode");
  assert.throws(() => play(1, "explode", 1));
  play(1, "explode", 3);
  assert.equal(r.phase, "night");
  assert.ok(r.players[0].dead && r.players[2].dead);
});
test("charm lasts through vote, forbids repeat, cannot explode, chain death cannot shoot", () => {
  const { r, play, through, skill, voteFor } = setup(
    ["beauty", "king"],
    ["hunter", "elder"],
  );
  through("night", "beauty");
  skill(1, 3);
  through("night", "hunter");
  play(3, "open");
  through("talk");
  assert.throws(() => play(1, "explode"));
  voteFor(1);
  assert.ok(r.players[0].dead && r.players[2].dead);
  assert.equal(r.phase, "verdict");
  advance(r);
  assert.equal(r.phase, "night");
  const other = setup();
  other.through("night", "beauty");
  other.skill(3, 7);
  other.through("vote");
  other.through("night", "beauty");
  other.play(3, "open");
  assert.throws(() => other.play(3, "skill", 7));
});
test("knight kills beauty without charm, wrong duel removes knight and preserves speaking order", () => {
  const { r, play, through, skill } = setup();
  through("night", "beauty");
  skill(3, 9);
  through("night", "knight");
  play(4, "open");
  through("talk");
  play(4, "duel", 3);
  assert.equal(r.phase, "night");
  assert.ok(r.players[2].dead && !r.players[8].dead);
  const other = setup();
  other.through("night", "knight");
  other.play(4, "open");
  other.through("talk");
  other.play(4, "duel", 8);
  assert.equal(other.r.phase, "talk");
  assert.ok(!other.r.order.includes(4));
  assert.ok(other.r.players[3].dead);
  other.through("vote");
});
test("confirmed fool flips once and loses voting privileges; elder skips speeches only", () => {
  const { r, through, play, skill, voteFor, see } = setup();
  through("night", "elder");
  skill(6, 7);
  through("night", "fool");
  play(5, "open");
  through("talk");
  assert.ok(!r.order.includes(7));
  through("vote");
  assert.ok(see(7).canVote);
  voteFor(5);
  assert.ok(r.ballots.at(-1).spared);
  assert.equal(see(4).players[4].role, "fool");
  through("night", "elder");
  play(6, "open");
  assert.throws(() => play(6, "skill", 7));
  through("vote");
  assert.ok(!see(5).canVote && !see(1).targets.includes(5));
});

test("third night includes every special wolf and passive god, no gun for an unconfirmed king", () => {
  const { r, through, play } = setup(
    ["king", "white", "beauty"],
    ["hunter", "knight", "fool"],
  );
  through("night", "beauty");
  play(3, "open");
  through("night", "hunter");
  play(4, "open");
  for (let i = 1; i < 3; i++) {
    through("talk");
    assert.equal(r.day, i + 1);
    assert.ok(r.players.every((p) => !p.dead));
    through("night", "wolf");
  }
  through("talk");
  assert.equal(r.day, 4);
  assert.deepEqual(
    r.players.filter((p) => p.dead).map((p) => p.id),
    [1, 2, 5, 6],
  );
  assert.deepEqual(r.shots, []);
});

test("the pack call reveals only the camp, identically for plain and special wolves", () => {
  const { r, play, see, through } = setup(
    ["king", "white", "beauty"],
    ["seer"],
  );
  // Seat 2 becomes a plain wolf to compare with the two special wolves.
  r.players[1].role = "wolf";
  r.c.specials = ["king", "beauty"];
  const own = (id) => {
    const { mine, campOnly, special, notes, choice, open, done } = see(id);
    return { mine, campOnly, special, notes, choice, open, done };
  };
  for (const id of [1, 2, 3]) play(id, "open");
  for (const id of [1, 2, 3]) {
    assert.equal(see(id).mine, "wolf");
    assert.equal(see(id).campOnly, true);
    assert.deepEqual(own(id), own(2));
    // A king that could target itself here would learn its card.
    assert.ok(!see(id).targets.includes(id));
    assert.throws(() => play(id, "skill", id));
  }
  assert.equal(see(4).campOnly, false);
  through("talk");
  for (const id of [1, 3]) assert.deepEqual(own(id), own(2));
});
test("each special wolf opens alone after the pack, and a wrong guess is fatal", () => {
  const { r, play, see, through } = setup();
  assert.deepEqual(r.steps.slice(0, 3), ["king", "white", "beauty"]);
  for (const id of [1, 2, 3]) play(id, "open");
  through("night", "king");
  play(1, "open");
  assert.equal(see(1).mine, "king");
  assert.equal(see(1).campOnly, false);
  assert.equal(see(1).pack, undefined);
  play(3, "open");
  assert.equal(see(3).wrong, true);
  assert.match(see(3).notes[0], /狼王环节睁错眼/);
  assert.equal(see(2).mine, "wolf");
  through("night", "white");
  assert.equal(see(1).open, false);
  play(2, "open");
  through("talk");
  assert.deepEqual(
    r.players.filter((p) => p.dead).map((p) => p.id),
    [3],
  );
  assert.equal(see(2).special, "explode");
});
test("an unconfirmed special wolf explodes as a plain wolf and has no gun", () => {
  for (const id of [1, 2, 3]) {
    const { r, play, see, through } = setup();
    play(id, "open");
    through("talk");
    assert.equal(see(id).special, null);
    play(id, "explode", 9);
    assert.equal(r.phase, "night");
    assert.deepEqual(
      r.players.filter((p) => p.dead).map((p) => p.id),
      [id],
    );
  }
  const { r, play, through, voteFor } = setup();
  play(1, "open");
  through("talk");
  voteFor(1);
  assert.ok(r.players[0].dead);
  assert.equal(r.phase, "verdict");
  advance(r);
  assert.equal(r.phase, "night");
});
test("third night: special wolves must confirm their own card, plain wolves only the camp", () => {
  const { r, play, through } = setup();
  r.players[2].role = "wolf";
  r.c.specials = ["king", "white"];
  for (const id of [1, 2, 3]) play(id, "open");
  through("night", "white");
  play(2, "open");
  through("night", "knight");
  play(4, "open");
  for (let i = 0; i < 3; i++) {
    through("talk");
    if (i < 2) through("night", "wolf");
  }
  assert.equal(r.day, 4);
  // The king only opened with the pack. White opened alone, and seat 3 is a plain wolf.
  assert.ok(r.players[0].dead && !r.players[1].dead && !r.players[2].dead);
  assert.match(r.players[0].notes.at(-1), /哪种大狼/);
});
