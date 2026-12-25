import { randomInt, randomBytes } from "node:crypto";
import {
  roles,
  gods,
  villagers,
  specials,
  isWolf,
  passive,
  modes,
  isClassic,
  available,
} from "./public/roles.js";
export const token = () => randomBytes(24).toString("hex");
export function check(ok, msg = "当前无法这样操作") {
  if (!ok) throw new Error(msg);
}
function config(c) {
  const { n, w, speech, night, mode = "confidence" } = c;
  check(
    typeof mode === "string" && Object.hasOwn(modes, mode),
    "请选择有效的游戏模式",
  );
  check(
    Number.isInteger(n) &&
      n >= 5 &&
      n <= 16 &&
      Number.isInteger(w) &&
      w >= 1 &&
      w < n / 2,
    "狼人至少一名，且应少于总人数的一半",
  );
  check(
    Array.isArray(c.gods) &&
      c.gods.length &&
      c.gods.every((r) => gods.includes(r)) &&
      new Set(c.gods).size === c.gods.length &&
      villagers(c) >= 1,
    "至少保留一名神职和一名村民",
  );
  check([0, 30, 60, 90, 120].includes(speech) && night === 0);
  const chosen = c.specials ?? [];
  check(
    Array.isArray(chosen) &&
      chosen.length <= w &&
      chosen.every((k) => specials.includes(k)) &&
      new Set(chosen).size === chosen.length,
    "特殊狼人数超过狼队人数或角色重复",
  );
  check(
    chosen.every((k) => available(k, c)),
    "机械狼仅限普通模式",
  );
  const { winRule = "edge", sheriff = true } = c;
  check(
    ["edge", "city"].includes(winRule) && typeof sheriff === "boolean",
    "胜负规则或警长设置无效",
  );
  return {
    mode,
    winRule,
    sheriff,
    n,
    w,
    gods: c.gods,
    specials: chosen,
    speech,
    night,
  };
}
export function room(code, c) {
  return {
    code,
    invite: token().slice(0, 24),
    c: config(c),
    players: [],
    phase: "lobby",
    seq: 0,
    events: [],
  };
}
// Seats can have gaps in the lobby. A full table always holds ids 1 to n in order.
function freeSeat(r, seat) {
  check(
    Number.isInteger(seat) && seat >= 1 && seat <= r.c.n,
    `座位号应为 1 到 ${r.c.n}`,
  );
  const taken = get(r, seat);
  check(!taken, `${seat} 号已是${taken?.name}，请确认自己的座位号`);
  return seat;
}
const bySeat = (r) => r.players.sort((a, b) => a.id - b.id);
export function join(r, name, seat) {
  check(r.phase === "lobby", "游戏已经开始，请等待下一局");
  check(r.players.length < r.c.n, "房间已满");
  check(
    typeof name === "string" &&
      name.trim() &&
      [...name.trim()].length <= 10 &&
      !/[\p{Cc}\p{Cf}<>]/u.test(name),
    "昵称限 1 到 10 个普通字符",
  );
  check(
    !r.players.some((p) => p.name === name.trim()),
    "昵称已被使用，请换一个",
  );
  let id = 1;
  if (seat === undefined) while (get(r, id)) id++;
  else id = freeSeat(r, seat);
  const p = { id, key: token(), name: name.trim() };
  if (!r.players.length) r.hostKey = p.key;
  r.players.push(p);
  bySeat(r);
  return p;
}
const alive = (r) => r.players.filter((p) => !p.dead);
const get = (r, id) => r.players.find((p) => p.id === id);
const ids = (players) => players.map((p) => p.id);
const nums = (list) => list.map((n) => n + " 号").join("、");
const event = (r, msg) => r.events.push({ day: r.day, msg });
function phase(r, s, seconds = 0) {
  r.phase = s;
  r.seq++;
  r.until = seconds ? Date.now() + seconds * 1000 : 0;
  r.duration = seconds;
  r.paused = 0;
}
function start(r) {
  check(r.players.length === r.c.n, "还有空座位");
  const deck = [
    ...Array(r.c.w - r.c.specials.length).fill("wolf"),
    ...r.c.specials,
    ...r.c.gods,
    ...Array(villagers(r.c)).fill("villager"),
  ];
  for (const p of r.players) {
    p.role = deck.splice(randomInt(deck.length), 1)[0];
    p.notes = [];
    if (isClassic(r.c)) p.awake = true;
  }
  r.game = token().slice(0, 16);
  r.ballots = [];
  r.day = 1;
  r.first = randomInt(r.c.n) + 1;
  r.meds = { save: true, poison: true };
  r.lastGuard = null;
  phase(r, "deal", 90);
}
function beginDay(r) {
  if (r.c.sheriff && !r.elected) {
    r.elected = true;
    r.signups = {};
    phase(r, "signup", 45);
  } else if (r.chief) phase(r, "direction", 20);
  else talk(r);
}
const eligible = (r) => alive(r).filter((p) => p.id !== r.muted);
function closeSignup(r) {
  r.enrolled = ids(eligible(r).filter((p) => r.signups[p.id]));
  r.candidates = r.enrolled.slice();
  r.runoff = false;
  if (r.candidates.length < 2) return appoint(r, r.candidates[0] || 0);
  event(r, nums(r.candidates) + " 参加警长竞选");
  campaign(r);
}
function campaign(r) {
  r.order = r.candidates.slice();
  r.turn = 0;
  phase(r, "campaign", r.c.speech);
}
function nextCandidate(r, withdraw = false) {
  const current = r.order[r.turn];
  if (withdraw) {
    r.candidates = r.candidates.filter((id) => id !== current);
    event(r, current + " 号退出竞选");
    if (r.candidates.length === 1) return appoint(r, r.candidates[0]);
  }
  if (++r.turn < r.order.length) return phase(r, "campaign", r.c.speech);
  r.votes = {};
  phase(r, "elect", 45);
  if (!voters(r).length) appoint(r, 0);
}
function appoint(r, id) {
  r.chief = id;
  event(r, id ? id + " 号当选警长" : "本局未选出警长");
  beginDay(r);
}
function handOver(r, to) {
  r.chief = to;
  event(r, to ? "警徽移交给 " + to + " 号" : "警徽已撕毁");
  finish(r, r.after);
}
function chooseDirection(r, dir) {
  const seats = ids(alive(r));
  const at = seats.indexOf(r.chief);
  const order = seats.map(
    (_, i) => seats[(at + dir * (i + 1) + seats.length) % seats.length],
  );
  event(
    r,
    r.chief + " 号警长选择按座号" + (dir === 1 ? "递增" : "递减") + "发言",
  );
  talk(r, null, order);
}
function talk(r, tie = null, order = null) {
  const all = ids(alive(r)),
    first = all.findIndex((i) => i >= r.first);
  r.order = (
    order ||
    tie || [...all.slice(first), ...all.slice(0, first)]
  ).filter((id) => id !== r.muted);
  r.tie = tie;
  r.turn = 0;
  r.round = 1;
  phase(r, "talk", r.c.speech);
}
function voting(r) {
  r.votes = {};
  phase(r, "vote", 45);
  if (!voters(r).length) count(r);
}
function nextSpeaker(r) {
  if (++r.turn === r.order.length) {
    if (!isClassic(r.c) && r.day === 1) {
      if (r.round === 2) return night(r);
      r.round++;
      r.turn = 0;
    } else {
      return voting(r);
    }
  }
  phase(r, "talk", r.c.speech);
}
function night(r) {
  // Classic starts each round at night. Confidence starts each round by day.
  if (isClassic(r.c) && r.phase !== "deal") r.day++;

  // Confidence calls each special wolf alone, right after the pack, to confirm its card.
  r.steps = [
    ...(r.day <= (isClassic(r.c) ? 1 : 3) ? ["cupid"] : []),
    "guard",
    "wolf",
    "king",
    "white",
    "beauty",
    "machine",
    "witch",
    "medium",
    "seer",
    "elder",
    "hunter",
    "knight",
    "fool",
  ].filter(
    (s) =>
      (s === "wolf" || r.c.gods.includes(s) || r.c.specials.includes(s)) &&
      !(isClassic(r.c) && passive.includes(s)),
  );
  r.actions = {};
  r.wrong = [];
  r.hit = 0;
  r.tie = null;
  nextStep(r, true);
}
// The table needs a moment for the result and last words before closing their eyes.
function verdict(r) {
  phase(r, "verdict", r.lastWords ? r.c.speech : 20);
}
function top(votes, chief = 0) {
  const counts = new Map();
  for (const [seat, id] of Object.entries(votes))
    if (id)
      counts.set(
        id,
        (counts.get(id) || 0) + (Number(seat) === chief ? 1.5 : 1),
      );
  return [...counts.keys()]
    .filter((k) => counts.get(k) === Math.max(...counts.values()))
    .sort((a, b) => a - b);
}
function nextStep(r, first = false) {
  if (alive(r).every((p) => r.wrong.includes(p.id))) return dawn(r);
  const s = r.steps.shift();
  if (!s) return dawn(r);
  r.step = s;
  r.open = isClassic(r.c) ? ids(alive(r).filter((p) => matches(p, s))) : [];
  // Keep the public call for a dead role so the narration never exposes its death.
  if (isClassic(r.c) && s === "wolf")
    for (const n of r.open) get(r, n).pack = [...r.open];
  r.firstCall = first;
  r.done = [];
  // Only the invitation to open one's eyes expires. Skills have no deadline.
  phase(
    r,
    "night",
    isClassic(r.c) ? (r.open.length ? 0 : 12) : first ? 18 : 15,
  );
}
function finish(r, after) {
  const live = alive(r),
    wolves = live.some((p) => isWolf(p.role)),
    villagers = live.some((p) => p.role === "villager"),
    hasGod = live.some((p) => gods.includes(p.role));
  // Mixed lovers and Cupid keep their original abilities but share a separate victory.
  if (r.bond?.mixed) {
    const third = live.filter((p) =>
      [r.bond.cupid, ...r.bond.pair].includes(p.id),
    );
    if (third.length === live.length && third.length) {
      r.win = "第三方";
      r.reason = "丘比特与人狼情侣以外的玩家全部出局";
      return phase(r, "end");
    }
    if (third.length) return continueAfterDeaths(r, after);
  }
  const city = r.c.winRule === "city";
  if (!wolves || (city ? !villagers && !hasGod : !villagers || !hasGod)) {
    r.win = !wolves ? "好人" : "狼人";
    r.reason = !wolves
      ? "狼人全部出局"
      : city
        ? "好人全部出局"
        : !hasGod
          ? "神职全部出局"
          : "村民全部出局";
    phase(r, "end");
    return;
  }
  continueAfterDeaths(r, after);
}
function continueAfterDeaths(r, after) {
  const holder = get(r, r.chief);
  if (holder && (holder.dead || holder.exposed)) {
    r.after = after;
    return phase(r, "badge", 30);
  }
  if (after === "resume") {
    const current = r.order[r.turn];
    r.order = r.order.slice(r.turn).filter((id) => !get(r, id).dead);
    if (!r.order.length) return voting(r);
    r.turn = 0;
    if (r.phase === "talk" && r.order[0] === current) r.seq++;
    else phase(r, "talk", r.c.speech);
  } else if (after === "talk") beginDay(r);
  else if (after === "verdict") verdict(r);
  else night(r);
}
// Collect all simultaneous deaths first. Resolve chained shots before checking victory.
function eliminate(r, dead, cause) {
  const eliminated = [];
  for (const p of dead) {
    if (p.dead) continue;
    p.dead = true;
    eliminated.push(p);
    const blocked =
      cause === "night" &&
      (r.wrong.includes(p.id) ||
        p.id === r.actions.metalPoison ||
        (p.id === r.actions.poison && p.id !== r.actions.metalGuard));
    if (
      !blocked &&
      p.awake &&
      (["hunter", "king"].includes(p.role) ||
        (p.role === "machine" && p.learned === "hunter")) &&
      ["night", "vote", "gun"].includes(cause)
    )
      r.shots.push(p.id);
  }
  // Resolve both kinds of linked deaths transitively and never shoot from heartbreak.
  for (const lost of eliminated) {
    const linked = [];
    if (r.bond?.pair.includes(lost.id)) linked.push(...r.bond.pair);
    if (
      lost.role === "beauty" &&
      cause !== "duel" &&
      !r.wrong.includes(lost.id)
    )
      linked.push(r.actions.beauty);
    for (const id of linked) {
      const other = get(r, id);
      if (!other || other.dead) continue;
      other.dead = true;
      eliminated.push(other);
      if (cause !== "night") event(r, id + " 号殉情出局");
    }
  }
  return eliminated;
}
function resolveShots(r) {
  if (r.shots.length && alive(r).length) {
    r.shooter = r.shots.shift();
    phase(r, "shot", 25);
  } else finish(r, r.after);
}
function settle(r, dead, after, cause = "vote") {
  r.shots = [];
  r.after = after;
  const eliminated = eliminate(r, dead, cause);
  if (cause === "night") {
    event(
      r,
      eliminated.length
        ? "昨夜出局 · " + nums(ids(eliminated).sort((a, b) => a - b))
        : "昨夜是平安夜",
    );
  }
  resolveShots(r);
}
function dawn(r) {
  const a = r.actions;
  r.lastGuard = a.guard || 0;
  r.lastCharm = a.beauty || 0;
  r.muted = a.elder || 0;
  const deadline = !isClassic(r.c) && r.day === 3;
  const dead = alive(r).filter((p) => {
    if (r.wrong.includes(p.id)) return true;
    if (deadline && p.role !== "villager" && !p.awake) {
      p.notes.push(
        p.camp
          ? "第 3 夜 · 截至第三晚结束，你仍未单独睁眼确认自己是哪种大狼，自动出局。"
          : "第 3 夜 · 截至第三晚结束，你仍未正确睁眼确认身份，自动出局。",
      );
      return true;
    }
    if (p.id === a.metalPoison || (p.id === r.hit && p.id === a.double))
      return true;
    if (p.id === a.metalGuard) return false;
    return (
      p.id === a.poison ||
      ((p.id === r.hit || p.id === a.double) &&
        (a.guard === p.id) === (a.save === p.id))
    );
  });
  if (!isClassic(r.c)) r.day++;
  if (r.day > 1) r.first = (r.first % r.c.n) + 1;
  settle(r, dead, "talk", "night");
}
function shoot(r, t) {
  event(r, r.shooter + " 号" + (t ? "开枪带走 " + t + " 号" : "放弃开枪"));
  if (t) eliminate(r, [get(r, t)], "gun");
  resolveShots(r);
}
const voters = (r) =>
  alive(r).filter(
    (p) =>
      !p.exposed && !(r.phase === "elect" ? r.enrolled : r.tie)?.includes(p.id),
  );
function count(r) {
  const election = r.phase === "elect",
    chief = election ? 0 : r.chief || 0;
  const high = top(r.votes, chief);
  const rows = voters(r).map((p) => ({
    from: p.id,
    to: r.votes[p.id] ?? null,
    weight: p.id === chief ? 1.5 : 1,
  }));
  r.ballots.push({
    day: r.day,
    election,
    runoff: election ? r.runoff : !!r.tie,
    rows,
    high,
  });
  if (election) {
    if (high.length === 1) return appoint(r, high[0]);
    if (!high.length || r.runoff) return appoint(r, 0);
    r.runoff = true;
    r.candidates = high;
    event(r, nums(high) + " 竞选平票，补充发言");
    return campaign(r);
  }
  r.lastWords = 0;
  if (high.length === 1) {
    const exiled = get(r, high[0]);
    if (exiled.role === "fool" && exiled.awake) {
      exiled.exposed = true;
      r.ballots.at(-1).spared = true;
      event(r, exiled.id + " 号白痴翻牌，免除放逐，失去投票权");
      return finish(r, "verdict");
    }
    event(r, high[0] + " 号被放逐");
    r.lastWords = high[0];
    settle(r, [exiled], "verdict");
  } else if (high.length && !r.tie) {
    event(r, nums(high) + " 平票，依次补充发言");
    talk(r, high);
  } else {
    event(r, "无人被放逐");
    verdict(r);
  }
}
function targets(r, p) {
  const pool = ids(alive(r));
  if (r.phase === "elect") return r.candidates;
  if (r.phase === "badge")
    return pool.filter((id) => id !== p.id && !get(r, id).exposed);
  if (r.phase === "vote")
    return (r.tie || pool).filter((i) => i !== p.id && !get(r, i).exposed);
  if (r.phase === "night")
    return pool.filter((i) => {
      if (r.step === "guard") return i !== r.lastGuard;
      // Offering this earlier would tell an unconfirmed king which wolf they are.
      if (r.step === "wolf" && p.role === "king" && p.awake) return true;
      if (i === p.id) return false;
      if (r.step === "beauty") return i !== r.lastCharm;
      if (r.step === "elder") return i !== r.muted;
      return true;
    });
  return pool;
}
// The pack call confirms the camp only. A special wolf is awake after its own call.
function confirmIdentity(p, s) {
  if (isWolf(p.role)) p.camp = true;
  if (p.role === s) p.awake = true;
}
const campOnly = (r, p) =>
  !isClassic(r.c) &&
  !!p.camp &&
  r.c.specials.length > 0 &&
  (p.role === "wolf" || !p.awake);
const matches = (p, s) =>
  s === "wolf" ? isWolf(p.role) && p.role !== "machine" : p.role === s;
function machineOptions(r, p) {
  const a = r.actions,
    opts = [];
  const armed = !alive(r).some((q) => q !== p && isWolf(q.role));
  if (armed && !a.bite) opts.push("bite");
  if (!p.learned) opts.push("study");
  else if (p.learnedAt < r.day && !p.spent) {
    if (isWolf(p.learned) && a.bite) opts.push("double");
    if (["seer", "medium"].includes(p.learned) && !a.inspect)
      opts.push("inspect");
    if (p.learned === "witch") opts.push("metalPoison");
    if (p.learned === "guard") opts.push("metalGuard");
  }
  return opts;
}
function machineSkill(r, p, t, kind) {
  check(machineOptions(r, p).includes(kind), "该技能本晚不可使用");
  check(targets(r, p).includes(t) || (kind === "metalGuard" && t === p.id));
  const target = get(r, t);
  if (kind === "bite") r.hit = t;
  if (kind === "study") {
    p.learned = target.role;
    p.learnedAt = r.day;
    p.notes.push(
      "第 " +
        r.day +
        " 夜 · 学习了 " +
        t +
        " 号的身份：" +
        roles[target.role][0],
    );
  }
  if (kind === "inspect")
    p.notes.push(
      "第 " +
        r.day +
        " 夜 · " +
        t +
        " 号是" +
        (p.learned === "seer"
          ? isWolf(target.role)
            ? "狼人"
            : "好人"
          : roles[target.role][0]),
    );
  if (["metalGuard", "metalPoison", "double"].includes(kind)) p.spent = true;
  r.actions[kind] = t;
}
function bindPair(r, p, t, to) {
  check(
    !r.bond && t !== to && [t, to].every((n) => targets(r, p).includes(n)),
    "请选择两名不同的其他存活玩家",
  );
  r.bond = {
    cupid: p.id,
    pair: [t, to],
    mixed: isWolf(get(r, t).role) !== isWolf(get(r, to).role),
    day: r.day,
  };
  r.actions.cupid = [t, to];
}

function skill(r, p, t, kind, to) {
  const a = r.actions,
    s = r.step;
  check(r.open.includes(p.id) && !r.wrong.includes(p.id) && matches(p, s));
  check(!passive.includes(s));
  if (s === "machine") return machineSkill(r, p, t, kind);
  if (s === "cupid") return bindPair(r, p, t, to);

  if (s === "wolf") {
    check(t === 0 || targets(r, p).includes(t));
    a.wolf ??= {};
    a.wolf[p.id] = t;
    return;
  }
  check(!Object.hasOwn(a, s), "已经行动过了");
  if (s === "witch") {
    check(["save", "poison"].includes(kind) && r.meds[kind]);
    if (kind === "save") check(t === r.hit && t && t !== p.id, "无法自救");
    else check(targets(r, p).includes(t));
    r.meds[kind] = false;
    a[kind] = t;
  } else check(targets(r, p).includes(t));
  a[s] = t;
  if (s === "medium") {
    const q = get(r, t);
    p.notes.push(
      "第 " + r.day + " 夜 · " + t + " 号是" + roles[q.learned || q.role][0],
    );
  }
  if (s === "seer")
    p.notes.push(
      "第 " +
        r.day +
        " 夜 · " +
        t +
        " 号是" +
        (isWolf(get(r, t).role) ? "狼人" : "好人"),
    );
}
// The server timer and an explicit host override have different meanings at night.
export function expire(r) {
  if (
    r.phase === "night" &&
    !isClassic(r.c) &&
    r.open.some((id) => !r.done.includes(id))
  ) {
    r.until = 0;
    r.duration = 0;
    return;
  }
  advance(r);
}
export function advance(r) {
  switch (r.phase) {
    case "deal":
      return isClassic(r.c) ? night(r) : beginDay(r);
    case "signup":
      return closeSignup(r);
    case "campaign":
      return nextCandidate(r);
    case "direction":
      return chooseDirection(r, 1);
    case "badge":
      return handOver(r, 0);
    case "elect":
      return count(r);
    case "talk":
      return nextSpeaker(r);
    case "night": {
      if (r.step === "wolf") {
        const list = top(r.actions.wolf || {});
        r.hit = list.length === 1 ? list[0] : 0;
      }
      return nextStep(r);
    }
    case "shot":
      return shoot(r, 0);
    case "verdict":
      return night(r);
    case "vote":
      return count(r);
  }
}
export function act(r, p, b) {
  const { action: a, t } = b,
    host = r.players.find((q) => q.key === r.hostKey) === p,
    s = r.phase;
  check(b.seq === r.seq, "环节已切换");
  if (a === "reset") {
    check(host && s !== "lobby");
    const { players, code, c, seq, invite, hostKey } = r;
    for (const key of Object.keys(r)) delete r[key];
    Object.assign(r, room(code, c), {
      invite,
      hostKey,
      players: players.map(({ id, name, key }) => ({ id, name, key })),
      seq: seq + 1,
    });
    return;
  }
  if (a === "pause") {
    check(
      host && (r.until || ["talk", "campaign", "night", "verdict"].includes(s)),
    );
    if (r.paused) {
      r.until = r.duration ? Date.now() + r.paused : 0;
      r.paused = 0;
    } else r.paused = Math.max(1, r.until - Date.now());
    return;
  }
  check(!r.paused, "已暂停");
  if (s === "lobby") {
    if (a === "leave" || a === "kick") {
      check(a === "leave" || host);
      const q = a === "leave" ? p : get(r, t);
      check(q && q.key !== r.hostKey, "房主请使用解散房间");
      check(a === "leave" || b.name === q.name, "座位刚有变动，请再试一次");
      r.players.splice(r.players.indexOf(q), 1);
      r.seq++;
      return;
    }
    // The round does not change, so several players can pick seats at once.
    if (a === "seat") {
      p.id = freeSeat(r, t);
      bySeat(r);
      return;
    }
    check(host);
    if (a === "move") {
      const q = get(r, t),
        other = get(r, b.to);
      check(q && other && q !== other);
      [q.id, other.id] = [other.id, q.id];
      bySeat(r);
      r.seq++;
      return;
    }
    if (a === "config") {
      const c = config(b.c);
      const last = r.players.at(-1).id;
      check(c.n >= last, `${last} 号已有人坐，人数不能少于 ${last}`);
      r.c = c;
      r.seq++;
      return;
    }
    check(a === "start");
    return start(r);
  }
  if (s === "deal" && a === "ready") {
    p.ready = true;
    if (r.players.every((q) => q.ready)) advance(r);
    return;
  }
  if (s === "signup" && a === "signup") {
    check(
      eligible(r).includes(p) &&
        !Object.hasOwn(r.signups, p.id) &&
        typeof b.run === "boolean",
    );
    r.signups[p.id] = b.run;
    if (eligible(r).every((q) => Object.hasOwn(r.signups, q.id)))
      closeSignup(r);
    return;
  }
  if (s === "campaign" && (a === "next" || a === "withdraw")) {
    check((a === "next" && host) || p.id === r.order[r.turn]);
    return nextCandidate(r, a === "withdraw");
  }
  if (s === "direction" && a === "direction") {
    check(p.id === r.chief && [1, -1].includes(t));
    return chooseDirection(r, t);
  }
  if (s === "badge" && a === "badge") {
    check(p.id === r.chief && (t === 0 || targets(r, p).includes(t)));
    return handOver(r, t);
  }
  if (s === "talk" && a === "next") {
    check(host || r.order[r.turn] === p.id);
    return nextSpeaker(r);
  }
  if (s === "verdict" && a === "next") {
    check(host || p.id === r.lastWords);
    return night(r);
  }
  if (s === "night" && a === "endStep") {
    check(host);
    return advance(r);
  }
  check(!p.dead || s === "shot");
  if ((s === "talk" || s === "campaign") && a === "explode") {
    // Until its own call, every special wolf acts as a plain wolf. A refusal would reveal it.
    const role = p.awake ? p.role : p.camp ? "wolf" : null;
    check(isWolf(role) && role !== "beauty" && role !== "machine");
    if (s === "campaign" && role !== "white") event(r, "竞选中断，警徽流失");
    if (role === "white") {
      check(t !== p.id && get(r, t) && !get(r, t).dead);
      if (s === "campaign") event(r, "竞选中断，警徽流失");
      event(r, p.id + " 号白狼王自爆带走 " + t + " 号");
      return settle(r, [p, get(r, t)], "night", "blast");
    }
    event(r, p.id + " 号狼人自爆");
    return settle(r, [p], "night", "blast");
  }
  if (s === "talk" && a === "duel") {
    const target = get(r, t);
    check(
      !r.tie &&
        p.role === "knight" &&
        p.awake &&
        !p.duelled &&
        target &&
        target !== p &&
        !target.dead,
    );
    p.duelled = true;
    const hit = isWolf(target.role);
    event(
      r,
      p.id + " 号骑士决斗 " + t + " 号，" + (hit ? t : p.id) + " 号出局",
    );
    return settle(r, [hit ? target : p], hit ? "night" : "resume", "duel");
  }
  if (s === "night") {
    const classic = isClassic(r.c);
    if (classic)
      check(
        r.open.includes(p.id) && ["skill", "done"].includes(a),
        "请等待自己的行动环节",
      );
    check(!r.wrong.includes(p.id) && !r.done.includes(p.id));
    if (a === "skill") {
      skill(r, p, t, b.kind, b.to);
      if (["wolf", "seer", "medium", "machine"].includes(r.step)) return;
    } else if (a === "done") {
      check(r.open.includes(p.id));
      if (r.step === "cupid")
        check(r.bond || targets(r, p).length < 2, "请先选择两名情侣");
      if (r.step === "wolf")
        check(Object.hasOwn(r.actions.wolf || {}, p.id), "请先选择目标或空刀");
    } else {
      check(!r.open.includes(p.id) && a === "open");
      check(r.until && Date.now() < r.until, "本次睁眼时间已过，请保持闭眼");
      if (matches(p, r.step)) {
        r.open.push(p.id);
        confirmIdentity(p, r.step);
        if (!passive.includes(r.step) && !(r.step === "cupid" && r.bond))
          return;
      } else {
        r.wrong.push(p.id);
        p.notes.push(
          "第 " +
            r.day +
            " 夜 · 在" +
            roles[r.step][0] +
            "环节睁错眼，天亮出局。",
        );
      }
    }
    r.done.push(p.id);
    if (!r.until && r.open.every((id) => r.done.includes(id))) advance(r);
    return;
  }
  if (s === "shot" && a === "shoot") {
    check(p.id === r.shooter && (t === 0 || targets(r, p).includes(t)));
    return shoot(r, t);
  }
  if ((s === "vote" || s === "elect") && a === "vote") {
    check(
      voters(r).includes(p) &&
        !Object.hasOwn(r.votes, p.id) &&
        (t === 0 || targets(r, p).includes(t)),
    );
    r.votes[p.id] = t;
    if (voters(r).every((q) => Object.hasOwn(r.votes, q.id))) count(r);
    return;
  }
  check(false);
}
// Whitelist every public field. Even the host only sees information for their seat.
export function view(r, p) {
  const { code, c, phase, seq, day, until, paused, duration, events } = r;
  const v = {
    code,
    c,
    phase,
    seq,
    day,
    until,
    paused,
    duration,
    events,
    now: Date.now(),
    me: p.id,
    host: r.players.find((q) => q.key === r.hostKey).id,
    players: r.players.map((q) => ({
      id: q.id,
      name: q.name,
      dead: q.dead,
      ready: phase === "deal" ? q.ready : undefined,
      role: phase === "end" || q.exposed || q.duelled ? q.role : undefined,
    })),
  };
  if (phase === "lobby") return v;
  v.chief = r.chief || 0;
  if (phase === "signup") {
    v.canRun = eligible(r).includes(p);
    v.signed = r.signups[p.id];
    v.count = Object.keys(r.signups).length;
    v.total = eligible(r).length;
  }
  if (["campaign", "elect"].includes(phase)) {
    v.candidates = r.candidates;
    v.runoff = r.runoff;
  }
  if (phase === "badge" && p.id === r.chief) v.targets = targets(r, p);
  v.game = r.game;
  v.ballots = r.ballots;
  if (isClassic(c)) {
    v.card = p.role;
    if (p.pack) v.pack = p.pack;
  } else {
    v.next = (p.id % r.players.length) + 1;
    v.card = get(r, v.next).role;
  }
  // Plain and unconfirmed special wolves must receive exactly the same view.
  v.campOnly = campOnly(r, p);
  v.mine = v.campOnly ? "wolf" : p.awake ? p.role : null;
  v.notes = p.notes;
  if (
    r.bond &&
    (phase !== "night" || r.day > r.bond.day || p.id === r.bond.cupid)
  ) {
    const { pair, cupid, mixed } = r.bond;
    if (phase === "end" || p.id === cupid) v.bond = { pair, mixed, cupid };
    else if (pair.includes(p.id)) v.bond = { pair, mixed };
  }
  if (phase === "end") Object.assign(v, { win: r.win, reason: r.reason });
  if (phase === "talk" || phase === "campaign")
    Object.assign(v, {
      muted: get(r, r.muted)?.dead ? null : r.muted,
      special:
        !p.dead && p.awake
          ? p.role === "knight" && phase === "talk" && !r.tie && !p.duelled
            ? "duel"
            : p.role === "white"
              ? "explode"
              : null
          : null,
      targets: ids(alive(r)).filter((id) => id !== p.id),
      speaker: r.order[r.turn],
      round: r.round,
      tie: r.tie,
      order: r.order,
    });
  if (phase === "vote" || phase === "elect")
    Object.assign(v, {
      tie: r.tie,
      voted: r.votes[p.id],
      canVote: voters(r).includes(p),
      count: Object.keys(r.votes).length,
      total: voters(r).length,
      targets: targets(r, p),
    });
  if (phase === "verdict") v.lastWords = r.lastWords;
  if (phase === "shot")
    Object.assign(v, { shooter: r.shooter, targets: targets(r, p) });
  if (phase === "night") {
    v.firstCall = r.firstCall;
    if (p.key === r.hostKey) v.call = r.step;
    if (isClassic(c)) {
      v.until = 0;
      v.duration = 0;
      if (!r.open.includes(p.id)) return v;
    }
    v.step = r.step;
    v.done = r.done.includes(p.id);
    v.wrong = r.wrong.includes(p.id);
    v.open = r.open.includes(p.id);
    if (v.open) {
      v.targets = targets(r, p);
      v.choice = r.actions[r.step];
      if (r.step === "machine") {
        v.machine = {
          options: machineOptions(r, p),
          learned: p.learned,
          bite: r.actions.bite,
          double: r.actions.double,
          inspect: r.actions.inspect,
          used: r.actions.metalGuard || r.actions.metalPoison,
        };
      }
      if (r.step === "wolf") v.pack = r.open;
      if (r.step === "witch") {
        v.meds = r.meds;
        v.hit = r.meds.save ? r.hit : null;
      }
    }
  }
  return v;
}
