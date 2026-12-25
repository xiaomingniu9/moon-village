import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { prompts } from "../public/judge.js";
import { gods } from "../public/roles.js";
const tracks = JSON.parse(
  fs.readFileSync(new URL("../public/cues.json", import.meta.url)),
);
const base = {
  game: "test",
  players: Array.from({ length: 16 }, (_, i) => ({ id: i + 1 })),
  c: { mode: "confidence" },
};
test("every seat and role has a valid spoken cue", () => {
  for (const key of Array.from({ length: 16 }, (_, i) => i + 1).concat(gods, [
    "wolf",
    "king",
    "white",
    "beauty",
    "machine",
    "thirdParty",
    "night",
    "dawn",
    "chief",
    "out",
    "close",
    "sample",
    "lastWords",
    "remind",
  ])) {
    const [a, b] = tracks[key];
    assert.ok(a >= 0 && b > a);
  }
});
test("public night calls never include player actions, identities or private notes", () => {
  const night = {
    ...base,
    phase: "night",
    call: "seer",
    notes: ["6 号是狼人"],
    mine: "seer",
    choice: 6,
  };
  assert.deepEqual(prompts({ ...base, phase: "night" }, night), [
    "close",
    "seer",
  ]);
  const day = {
    ...base,
    phase: "talk",
    speaker: 12,
    players: base.players.map((p) => ({ ...p, dead: [4, 16].includes(p.id) })),
  };
  assert.deepEqual(prompts(night, day), ["dawn", 4, 16, "out", 12, "talk"]);
});
test("narration announces the chief, next speaker, badge and victory in order", () => {
  const direction = { ...base, phase: "direction", chief: 5 };
  assert.deepEqual(prompts({ ...base, phase: "elect" }, direction), [
    5,
    "chief",
    "direction",
  ]);
  assert.deepEqual(
    prompts(direction, { ...direction, phase: "talk", speaker: 4 }),
    [4, "talk"],
  );
  const badge = {
    ...direction,
    phase: "badge",
    players: base.players.map((p) => ({ ...p, dead: p.id === 5 })),
  };
  assert.deepEqual(prompts(direction, badge), [5, "out", 5, "badge"]);
  assert.deepEqual(prompts(badge, { ...badge, phase: "end", win: "好人" }), [
    "good",
  ]);
});

test("an exile is announced, then last words, and only then night", () => {
  const vote = { ...base, phase: "vote", chief: 0, ballots: [] };
  const verdict = {
    ...vote,
    phase: "verdict",
    lastWords: 3,
    players: base.players.map((p) => ({ ...p, dead: p.id === 3 })),
  };
  assert.deepEqual(prompts(vote, verdict), [3, "out", 3, "lastWords"]);
  assert.deepEqual(
    prompts(verdict, {
      ...verdict,
      phase: "night",
      call: "wolf",
      firstCall: true,
    }),
    ["night", "wolf"],
  );
  assert.deepEqual(
    prompts(vote, { ...vote, phase: "verdict", lastWords: 0, ballots: [{}] }),
    ["noExile"],
  );
});

test("judge announces a third-party win without naming the couple", () => {
  const end = {
    ...base,
    phase: "end",
    win: "第三方",
    bond: { pair: [2, 4], cupid: 1, mixed: true },
  };
  assert.deepEqual(prompts({ ...base, phase: "vote" }, end), ["thirdParty"]);
});
