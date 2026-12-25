import { roles } from "./roles.js";
// Build public announcements from the same redacted view each player receives.
// Never narrate a private card, night action, target or reason for a death.
export function prompts(previous, v) {
  const sameGame = previous?.game && previous.game === v.game;
  const before = sameGame ? previous : null;
  if (v.phase === "lobby") return [];
  if (v.paused) return [];
  const list = [];
  const night = v.phase === "night";
  const dawn = before?.phase === "night" && !night;
  const out = before
    ? v.players
        .filter((p, i) => p.dead && !before.players[i]?.dead)
        .map((p) => p.id)
    : [];
  if (dawn) list.push("dawn");
  if (out.length) list.push(...out, "out");
  else if (dawn) list.push("peace");
  if (before?.phase === "badge" && !v.chief) list.push("torn");
  if (before && v.chief && before.chief !== v.chief)
    list.push(v.chief, "chief");
  if (
    ["signup", "campaign", "elect"].includes(before?.phase) &&
    !v.chief &&
    v.phase === "talk"
  )
    list.push("none");
  if (before?.phase === "vote" && v.phase === "verdict" && !out.length) {
    const result = v.ballots.at(-1);
    if (result?.spared) list.push(result.high[0], "spared");
    else list.push("noExile");
  }
  if (before?.paused) list.push("resume");
  switch (v.phase) {
    case "deal":
      list.push(v.c.mode === "classic" ? "own" : "next");
      break;
    case "signup":
      list.push("signup");
      break;
    case "direction":
      list.push("direction");
      break;
    case "campaign":
      list.push(v.speaker, "campaign");
      break;
    case "elect":
      list.push("elect");
      break;
    case "badge":
      list.push(v.chief, "badge");
      break;
    case "talk":
      list.push(v.speaker, v.tie ? "tie" : "talk");
      break;
    case "vote":
      list.push("vote");
      break;
    case "verdict":
      if (v.lastWords) list.push(v.lastWords, "lastWords");
      break;
    case "shot":
      list.push(v.shooter, "shot");
      break;
    case "end":
      list.push(
        v.win === "第三方" ? "thirdParty" : v.win === "狼人" ? "bad" : "good",
      );
      break;
    case "night":
      if (!v.call) break;
      if (before && !before.paused) list.push(v.firstCall ? "night" : "close");
      list.push(v.call);
      break;
  }
  return list;
}

// A phone host opens the Mac over plain HTTP, where browsers hide the wake lock.
// A silent looping video keeps the screen on there.
export const needsVideo = () => !navigator.wakeLock;
let film;
function playFilm() {
  if (!film) {
    film = document.createElement("video");
    film.id = "awake";
    film.src = "/awake.mp4";
    film.loop = true;
    film.playsInline = true;
    film.setAttribute("aria-hidden", "true");
    document.body.append(film);
  }
  if (film.paused) film.play().catch(() => {});
}
let context,
  recording,
  active = [],
  generation = 0,
  latest = [],
  wake;
export async function prepareVoice() {
  // Lets the judge be heard on an iPhone whose ring switch is set to silent.
  if (navigator.audioSession) navigator.audioSession.type = "playback";
  if (needsVideo()) playFilm();
  context ??= new AudioContext();
  const resumed = context.resume();
  recording ??= Promise.all([
    fetch("/judge.mp3?v=3")
      .then((r) => r.arrayBuffer())
      .then((b) => context.decodeAudioData(b)),
    fetch("/cues.json").then((r) => r.json()),
  ]).catch((err) => {
    recording = null;
    throw err;
  });
  const [, track] = await Promise.all([resumed, recording]);
  return track;
}
export function stopVoice() {
  generation++;
  for (const { source } of active) source.stop();
  active = [];
}
// Keep an outcome audible if, for example, the new chief chooses immediately.
// Drop stale instructions so the next call is for the current speaker only.
const outcomes = new Set([
  "dawn",
  "peace",
  "out",
  "chief",
  "none",
  "torn",
  "spared",
  "noExile",
  "good",
  "bad",
  "thirdParty",
]);
const nightCalls = new Set([...Object.keys(roles), "night", "close", "remind"]);
async function say(list, preserve = false) {
  if (!preserve || !list.length) stopVoice();
  else {
    generation++;
    active = active.filter((item) => {
      const now = context.currentTime;
      if (item.essential && item.end > now) return true;
      // Someone may finish while their role is being called. Do not clip the sentence.
      if (item.night && item.start <= now && item.end > now) return true;
      item.source.stop();
      return false;
    });
  }
  if (!list.length) return;
  const batch = generation;
  const [buffer, cues] = await prepareVoice();
  if (batch !== generation) return;
  let when = Math.max(context.currentTime + 0.04, active.at(-1)?.end || 0);
  const outcomeEnd = list.findLastIndex((key) => outcomes.has(key));
  for (const [index, key] of list.entries()) {
    const [start, end] = cues[key];
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start(when, start, end - start);
    const begins = when;
    when +=
      end - start + (key === "close" ? 0.85 : key === "night" ? 0.5 : 0.08);
    active.push({
      source,
      start: begins,
      end: when,
      essential: index <= outcomeEnd,
      night: nightCalls.has(key),
    });
  }
}
export function narrate(previous, v, onError) {
  if (v.phase === "lobby") {
    latest = [];
    if (previous?.phase !== "lobby") stopVoice();
    return;
  }
  if (
    v.game === previous?.game &&
    v.seq === previous.seq &&
    !!v.paused === !!previous.paused
  )
    return;
  latest = prompts(previous, v);
  if (
    !context ||
    context.state === "closed" ||
    context.state === "interrupted"
  ) {
    onError();
    return;
  }
  say(latest, true).catch(onError);
  if (context.state === "suspended")
    setTimeout(() => {
      if (context.state === "suspended") onError();
    }, 600);
}
export function replay(v) {
  return say(v.phase === "night" && !v.paused ? [v.call] : latest);
}
// Everyone waits with closed eyes, so nobody can see that a player forgot to confirm.
export function remind() {
  return say(["remind"], true);
}
export function audition() {
  return say(["sample"]);
}
export async function keepAwake(playing) {
  if (film && (!playing || document.hidden)) film.pause();
  else if (film) playFilm();
  try {
    if (!playing || document.hidden) {
      if (wake) {
        await wake.release();
        wake = null;
      }
    } else if (navigator.wakeLock && (!wake || wake.released)) {
      wake = await navigator.wakeLock.request("screen");
    }
  } catch {
    /* Browsers may decline when the device is in low power mode. */
  }
}
