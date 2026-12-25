import {
  prepareVoice,
  narrate,
  replay,
  stopVoice,
  audition,
  remind,
  keepAwake,
  needsVideo,
} from "./judge.js";
import icons from "./icons.js";
import {
  roles,
  preset,
  villagers,
  gods,
  specials,
  passive,
  modes,
  modeName,
  isClassic,
  skillText,
  available,
} from "./roles.js";

const $ = (s) => document.querySelector(s),
  app = $("#app"),
  dlg = $("#dialog"),
  music = $("#music");
const keys = Object.keys(roles);
let selectedMode = "classic";
const currentConfig = () => state?.c || { mode: selectedMode };
function switcher(action, mode = "confidence") {
  return (
    '<div class="modes" role="group" aria-label="选择玩法">' +
    Object.entries(modes)
      .map(
        ([k, label]) =>
          `<button type="button" data-do="${action}:${k}" aria-pressed="${k === mode}">${label.slice(0, 2)}模式</button>`,
      )
      .join("") +
    "</div>"
  );
}

const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icon = (name, size = 19) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
const btn = (action, label, style = "", disabled = false) =>
  `<button type="button" data-do="${action}" class="${style}" ${disabled ? "disabled" : ""}>${label}</button>`;
const activeRoles = (c = currentConfig()) =>
  keys.filter((k) => available(k, c));
const packArt = ["wolf", "king", "white", "beauty"];
const art = (k) => {
  const wolf = packArt.indexOf(k),
    i = keys.indexOf(k);
  const sheet =
    wolf >= 0 ? "packArt" : i >= 12 ? "arcana" : i >= 6 ? "extra" : "";
  const x = wolf >= 0 ? (wolf * 100) / 3 : (i % 3) * 50;
  return `<span class="art ${sheet}" style="--x:${x}%;--y:${i % 6 > 2 ? "100%" : "0%"}"></span>`;
};
const card = (k) =>
  `<span class="card ${k}">${art(k)}<b>${roles[k][0]}</b></span>`;
const roleGroups = [
  ["狼人", ["wolf", ...specials]],
  ["神职", gods],
  ["村民", ["villager"]],
];
const gallery = () =>
  `<div class="roleGroups">${roleGroups
    .map(([title, members]) => {
      const shown = members.filter((k) => activeRoles().includes(k));
      return `<section style="--columns:${Math.min(6, shown.length)}"><h3>${title}<small>${shown.length} 种</small></h3><div class="gallery">${shown.map((k) => btn("role:" + k, card(k), "portrait")).join("")}</div></section>`;
    })
    .join("")}</div>`;
const player = (id) => state.players.find((p) => p.id === id);
const me = () => player(state.me),
  host = () => state.me === state.host;
const who = (i) => `${i} 号 · ${esc(player(i).name)}`;
const invite = () =>
  state.address + "/?room=" + state.code + "#" + state.invite;
const external = location.hostname.endsWith(".trycloudflare.com");
const onThisMac = ["localhost", "127.0.0.1"].includes(location.hostname);
const initialLink = location.href;
const lengthLabel = (t) => (t ? t + " 秒" : "不限时");
let retry,
  moveFrom,
  seenNote = "";
const joinCode = new URLSearchParams(location.search).get("room");
let state,
  source,
  toastTimer,
  offset = 0,
  dialogType = "",
  config,
  draft = "",
  seatDraft = 0,
  passDraft = "",
  peek = false,
  enabled = localStorage.muted !== "yes",
  blocked = false,
  preview = false;
function toast(text) {
  const e = $("#toast");
  if (dlg.open) {
    const n = dlg.querySelector(".notice");
    n.textContent = text;
    n.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (n.hidden = true), 3200);
    return;
  }
  e.textContent = text;
  e.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => e.classList.remove("visible"), 3000);
}
function soundIcon() {
  const el = $("#sound");
  el.innerHTML = icon(enabled && !blocked ? "volume-2" : "volume-x", 20);
  el.title = el.ariaLabel = blocked
    ? "点按播放夜间音乐"
    : enabled
      ? "关闭夜间音乐"
      : "开启夜间音乐";
}
function play() {
  blocked = false;
  music.play().catch((e) => {
    if (e.name !== "AbortError") {
      blocked = true;
      soundIcon();
      toast("点击右上角音量键播放音乐");
    }
  });
}
function unlock() {
  if (!enabled || !music.paused) return;
  music.muted = true;
  music
    .play()
    .then(() => {
      if (state?.phase !== "night") {
        music.pause();
        music.currentTime = 0;
      }
      music.muted = false;
    })
    .catch(() => {
      music.muted = false;
    });
}
function syncSound() {
  if (enabled && state?.phase === "night" && host() && !state.paused) {
    music.muted = false;
    if (music.paused) play();
  } else if (!preview) {
    music.pause();
    if (!state?.paused) music.currentTime = 0;
  }
  soundIcon();
}
function toggleSound() {
  if (state && !host()) return;
  enabled = blocked || !enabled;
  blocked = false;
  localStorage.muted = enabled ? "no" : "yes";
  preview = false;
  if (enabled && state?.phase !== "night") {
    preview = true;
    music.muted = false;
    play();
    setTimeout(() => {
      preview = false;
      syncSound();
    }, 4000);
  }
  syncSound();
  toast(enabled ? "夜间音乐已开启" : "夜间音乐已关闭");
}
function home() {
  document.body.className = "home";
  document.title = modes[selectedMode] + " · 月隐狼村";
  const resume = localStorage.room;
  app.innerHTML = `<section class="intro">
 ${switcher("homeMode", selectedMode)}
 <h1>${modes[selectedMode]}</h1>
 <p>${selectedMode === "classic" ? "看好自己的牌，找出隐藏的狼人。" : "看清下家的身份，猜出自己的命运。"}</p>
 <div class="actions">${btn("create", icon("plus", 22) + "创建房间", "gold")}${btn("join", icon("log-in", 21) + "加入房间", "glass")}</div>
 ${onThisMac ? btn("hosting", icon("share-2", 16) + "用手机建房", "text resume") : ""}
 ${resume ? btn("resume", icon("rotate-ccw", 16) + "返回房间 " + esc(resume), "text resume") : ""}
 </section>
 <section class="atlas"><div class="rail"><span></span><h2>角色图鉴</h2><span></span></div>${gallery()}</section>`;
}
function close() {
  dlg.close();
  dialogType = "";
  dlg.innerHTML = "";
}
function modal(type, title, content) {
  dialogType = type;
  dlg.innerHTML = `<div class="panel">${btn("close", icon("x", 21), "circle dismiss").replace("<button", '<button aria-label="关闭"')}<h2>${title}</h2><div class="notice" hidden role="alert"></div>${content}</div>`;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
function guide(mode = currentConfig().mode || "confidence") {
  modal(
    "guide",
    "玩法指南",
    `${switcher("rulesMode", mode)}<div class="prose">
 ${
   mode === "classic"
     ? `<h3>01&emsp;查看自己的牌</h3><p>每人只看自己的身份。收牌后直接进入第一夜，不需要猜身份，也没有睁错眼出局的规则。</p>
 <h3>02&emsp;夜间行动</h3><p>轮到你时，手机会显示行动选项。其他人保持安静，等待天亮。猎人、骑士和白痴的技能自动解锁。</p>
 <h3>03&emsp;狼队选刀</h3><p>狼人能看到同伴和各自的目标。最高票平票或全部空刀则无人被袭击。狼美人随后可单独魅惑。机械狼独自行动，其他狼出局后才接刀。狼美人和机械狼不能自爆。</p>
 <p>第一夜结算后进入第一天，发言一轮后投票放逐。</p>`
     : `<h3>01&emsp;只看下家</h3><p>围坐在一起，按座号顺序发言。你只能看下一号的牌，末号看 1 号。自己的身份要靠推理。</p>
 <h3>02&emsp;第一天</h3><p>首夜无刀，直接从白天开始。依次发言两轮，不投票放逐。设警长时，先竞选再发言。</p>
 <h3>03&emsp;天黑请闭眼</h3><p>听房主设备报角色，闭眼时不用碰手机。决定睁眼的人才低头看自己的手机，点「我要睁眼」并确认。猜对才能用技能，猜错立即失去行动资格，天亮出局，无遗言。每轮口令后留出约 10 秒响应，没确认默认闭眼。已睁眼的玩家行动不限时，完成后立即闭眼。村民全程闭眼。</p><p><strong>大狼单独睁眼</strong> · 狼人一起睁眼时，只知道自己是狼，不知道是哪种狼。狼王、白狼王、狼美人随后各自单独睁眼，确认后才有对应技能。认错大狼同样算睁错眼。</p><p><strong>第三晚强制认身份</strong> · 第三晚结束时，从未正确睁眼的狼人和神职自动出局。大狼必须单独睁眼认出自己是哪种狼，只随狼队睁过眼仍会出局。只需正确确认过一次，村民豁免。任何一晚睁错眼仍会出局。</p>
 <p>狼人只与当晚已睁眼的同伴相认，以最高票选刀，平票或无人选刀则空刀。知道自己是狼后，可以在发言阶段自爆。还没确认大狼身份时按普通狼人自爆，没有额外技能。确认为狼美人后不能自爆。</p>`
 }
 <h3>04&emsp;警长竞选</h3><p>设警长时，首日发言前秘密报名。无人报名则不设警长，一人报名直接当选。多人报名时依次发言，轮到自己可退水。仅未报名者投票，平票者补发言后复选一次，再平票则不设警长。</p><p>每天由警长选择发言方向，自己最后发言。警长放逐票算 1.5 票，出局可移交或撕毁警徽。没有警长时首日随机指定首位。</p>
 <h3>05&emsp;放逐投票</h3><p>法官只公布昨夜出局座号，夜里出局没有遗言。有放逐的白天，发言一轮后投票，不可投自己。最高票平票时，平票者补充发言，其余人再投一次。再平票则无人出局。超时视为弃票。</p><p>放逐后先看票型、听遗言，本人或房主点「进入黑夜」才会天黑。</p>
 <h3>06&emsp;胜负条件</h3><p>狼人全部出局，好人获胜。屠边局中，神职或村民全部出局，狼人获胜。屠城局中，狼人需要让所有好人出局。所有开枪技能完成后再结算，同时达成时好人优先。</p>
 <p>人狼情侣和丘比特组成第三方。第三方须淘汰其他所有玩家，好人和狼队也须清除第三方才能获胜。天亮后请查看「私密信息」确认情侣关系。</p>
 <h3>身份技能</h3>${activeRoles({ mode })
   .map(
     (k) =>
       `<div class="infoRow">${art(k)}<div><strong>${roles[k][0]}</strong><p>${skillText(k, { mode })}</p></div></div>`,
   )
   .join("")}</div>`,
  );
}
function role(k) {
  const [, camp] = roles[k],
    description = skillText(k, currentConfig()),
    items = activeRoles(),
    n = items.indexOf(k);
  modal(
    "role",
    "角色图鉴",
    `<div class="showcase">${btn("role:" + items[(n + items.length - 1) % items.length], icon("chevron-left"), "circle")}${card(k)}${btn("role:" + items[(n + 1) % items.length], icon("chevron-right"), "circle")}</div><div class="camp">${camp}</div><p>${description}</p>`,
  );
}
const nameField = () =>
  `<label>你的昵称<input name="name" maxlength="10" autocomplete="nickname" required placeholder="输入昵称" value="${esc(draft)}"></label>`;
const passField = () =>
  `<label>房主密码<input name="password" type="password" maxlength="40" autocomplete="current-password" autocapitalize="off" required placeholder="在 Mac 的游戏首页查看" value="${esc(passDraft)}"></label>`;
const submitLabel = (ready) =>
  (seatDraft ? `坐 ${seatDraft} 号，${ready}` : "请先选座位") +
  icon("arrow-right");
function seatPicker(n, players = []) {
  return `<div class="pickHead"><h3>${seatDraft ? `你坐 <b>${seatDraft} 号</b>` : "点选你的座位"}</h3><span>${players.length ? `还有 ${n - players.length} 个空位` : `共 ${n} 个座位`}</span></div>
 <div class="picker" role="group" aria-label="选择座位号">${Array.from(
   { length: n },
   (_, i) => {
     const id = i + 1,
       taken = players.find((p) => p.id === id),
       mine = id === seatDraft;
     return `<button type="button" data-do="pick:${id}" aria-pressed="${mine}" ${taken ? "disabled" : ""}><b>${id}</b><small>${taken ? esc(taken.name) : mine ? "我" : "空位"}</small></button>`;
   },
 ).join("")}</div>
 <small class="hint">从 1 号起顺时针数，选你实际坐的位置。</small>`;
}
// The join form shows who already sits where and follows changes while it is open.
let table = null,
  tableTimer;
function joinForm(link = "") {
  clearTimeout(tableTimer);
  table = null;
  seatDraft = 0;
  draft = localStorage.nickname || "";
  if (!link)
    return modal(
      "link",
      "加入房间",
      `<form id="link"><label>邀请链接<input name="link" required type="url" placeholder="粘贴房主分享的链接"></label><button class="gold wide">下一步${icon("arrow-right")}</button></form>`,
    );
  const { code, invite } = parseInvite(link);
  modal(
    "join",
    "加入房间 " + esc(code),
    `<form id="join">${nameField()}<div id="table"><p>正在读取座位…</p></div><button class="gold wide" disabled>${submitLabel("加入房间")}</button></form>`,
  );
  table = { code, invite };
  loadTable();
}
function parseInvite(link) {
  const url = new URL(link),
    code = url.searchParams.get("room"),
    invite = url.hash.slice(1);
  if (!/^\d{6}$/.test(code) || !/^[a-f0-9]{24}$/.test(invite)) throw Error();
  return { url, code, invite };
}
async function loadTable() {
  clearTimeout(tableTimer);
  const current = table;
  const open = () => dialogType === "join" && table === current;
  if (!current || !open()) return;
  try {
    const { code, invite } = current;
    const data = await request("seats", { code, invite });
    if (!open()) return;
    if (data.seated) {
      close();
      return connect(code);
    }
    Object.assign(current, data);
    const rival = data.players.find((p) => p.id === seatDraft);
    if (rival || seatDraft > data.n) {
      toast(
        rival
          ? `${seatDraft} 号刚被${rival.name}选了，请另选座位`
          : "房主减少了座位，请重新选择",
      );
      seatDraft = 0;
    }
    drawTable();
  } catch (e) {
    if (!open()) return;
    if (!current.n) $("#table").innerHTML = `<p>${esc(networkText(e))}</p>`;
  }
  tableTimer = setTimeout(loadTable, 2000);
}
function drawTable() {
  const { n, players, started } = table;
  const closed = started
    ? "游戏已经开始，请等待下一局"
    : players.length >= n
      ? "座位已满，请联系房主"
      : "";
  const html = (closed ? `<p>${closed}</p>` : "") + seatPicker(n, players);
  const box = $("#table"),
    submit = $("#join .gold");
  if (table.html !== html) box.innerHTML = table.html = html;
  if (started)
    box.querySelectorAll("button").forEach((b) => (b.disabled = true));
  submit.disabled = !!closed || !seatDraft;
  submit.innerHTML = submitLabel("加入房间");
}
const ruleText = (c) =>
  (c.winRule === "city" ? "屠城" : "屠边") +
  " · " +
  (c.sheriff ? "设警长" : "不设警长");
function ruleChoice(key, label, choices, value) {
  return `<div class="line ruleChoice"><span>${label}</span><div class="segments" role="group" aria-label="${label}">${Object.entries(
    choices,
  )
    .map(
      ([k, text]) =>
        `<button type="button" data-do="${key}:${k}" aria-pressed="${k === value}" class="${k === value ? "active" : ""}">${text}</button>`,
    )
    .join("")}</div></div>`;
}
function settings(edit = false) {
  const c = config,
    n = edit ? Math.max(5, state.players.at(-1).id) : 5;
  const counter = (field, val, min, max) =>
    `<div class="counter">${btn("less:" + field, icon("minus", 16), "", val <= min)}<b>${val}</b>${btn("more:" + field, icon("plus", 16), "", val >= max)}</div>`;
  const timing = (label, key, opts) =>
    `<div class="line"><span>${label}</span><div class="segments">${opts.map((t) => btn("time:" + key + ":" + t, t ? t + "秒" : "不限时", c[key] === t ? "active" : "")).join("")}</div></div>`;
  const top = $(".settingsFields")?.scrollTop || 0;
  modal(
    "settings",
    edit ? "房间设置" : "创建房间",
    `<form id="${edit ? "config" : "create"}">
 <div class="settingsFields"><div class="modeSettings">${switcher("mode", c.mode)}
 <small>${isClassic(c) ? "看自己的牌，首夜行动，首日投票。" : "看下家的牌，首日发言两轮，不放逐。"}</small></div>
 ${edit ? "" : (external ? passField() : "") + nameField()}
 <div class="line">玩家人数${counter("n", c.n, n, 16)}</div>
 ${edit ? "" : seatPicker(c.n)}
 ${ruleChoice("winRule", "胜负条件", { edge: "屠边", city: "屠城" }, c.winRule)}
 <small class="hint">${c.winRule === "city" ? "所有好人出局，狼人获胜" : "神职或村民全部出局，狼人获胜"}</small>
 ${ruleChoice("sheriff", "警长竞选", { on: "设警长", off: "不设警长" }, c.sheriff ? "on" : "off")}
 <small class="hint">${c.sheriff ? "首日竞选，警长决定发言方向，放逐票算 1.5 票" : "跳过竞选，首日随机选出首位发言者"}</small>
 <div class="line">狼人总数 <small>普通狼人 ${c.w - c.specials.length} 人</small>${counter("w", c.w, Math.max(1, c.specials.length), Math.min(Math.floor((c.n - 1) / 2), c.n - c.gods.length - 1))}</div>
 <div class="line">特殊狼 <small>每选一张替换一名普通狼人</small></div>
 <div class="gods wolves">${specials
   .filter((k) => available(k, c))
   .map((k) =>
     btn(
       "special:" + k,
       art(k) + roles[k][0] + (c.specials.includes(k) ? icon("check", 14) : ""),
       c.specials.includes(k) ? "active" : "",
     ),
   )
   .join("")}</div>
 <div class="line">村民 <small>自动补足</small><strong>${villagers(c)} 人</strong></div>
 <div class="line">神职 <small>已选 ${c.gods.length} 人</small></div>
 <div class="gods">${gods.map((k) => btn("god:" + k, art(k) + roles[k][0] + (c.gods.includes(k) ? icon("check", 14) : ""), c.gods.includes(k) ? "active" : "")).join("")}</div>
 ${timing("每人发言", "speech", [0, 30, 60, 90])}
 </div><button class="gold wide" ${edit || seatDraft ? "" : "disabled"}>${edit ? "保存设置" + icon("arrow-right") : submitLabel("创建 " + c.n + " 人房间")}</button></form>`,
  );
  $(".settingsFields").scrollTop = top;
}
function keepDraft() {
  draft = $("input[name=name]").value;
  passDraft = $("input[name=password]")?.value || "";
}
const hostLink = (label, link) =>
  `<div class="hostLink"><input readonly aria-label="${label}" value="${esc(link)}">${btn("copyHost:" + label, "复制", "glass")}</div>`;
async function hostingDialog(password) {
  let data;
  try {
    data = await request("hosting", { password });
  } catch (e) {
    return toast(networkText(e));
  }
  modal(
    "hosting",
    "用手机建房",
    `<form id="hosting"><h3>手机和这台电脑在同一 Wi-Fi</h3>
 ${data.lan ? hostLink("同网地址", data.lan) : "<p>这台电脑还没有连上局域网。</p>"}
 <h3>手机用其他网络</h3>
 ${data.url ? hostLink("建房链接", data.url) : "<p>外网链接还在准备，请稍后再打开这里。</p>"}
 <label class="hostPass">房主密码<input name="password" minlength="8" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" required value="${esc(data.password)}"></label>
 <button class="gold wide">保存新密码</button></form>
 <p class="small">只有用其他网络建房才需要密码，其他玩家用邀请链接加入。电脑要保持开机联网，重启游戏后外网链接会变，密码不变。</p>`,
  );
  if (password !== undefined) toast("密码已保存");
}
async function copyHost(label) {
  const url = $(`[aria-label="${label}"]`).value;
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    if (!copySelection(url)) return toast("请手动复制上方链接");
  }
  toast(label + "已复制");
}
function editSettings(a, k, val) {
  const edit = $("#config") !== null;
  if (!edit) keepDraft();
  if (a === "mode" || a === "winRule") {
    config[a] = k;
    config.specials = config.specials.filter((role) => available(role, config));
  } else if (a === "sheriff") config.sheriff = k === "on";
  else if (a === "special") {
    const has = config.specials.includes(k);
    if (!has && config.specials.length >= config.w)
      return toast("已选满，请先增加狼人总数或取消一张特殊狼");
    config.specials = has
      ? config.specials.filter((x) => x !== k)
      : [...config.specials, k];
  } else if (a === "god") {
    const has = config.gods.includes(k);
    if (has && config.gods.length === 1) return toast("至少保留一名神职");
    if (!has && villagers(config) === 1) return toast("至少保留一名村民");
    config.gods = has
      ? config.gods.filter((g) => g !== k)
      : [...config.gods, k];
  } else if (a === "time") config[k] = Number(val);
  else {
    const v = config[k] + (a === "more" ? 1 : -1);
    if (k === "n")
      config = {
        ...preset(v, config.mode),
        winRule: config.winRule,
        sheriff: config.sheriff,
        speech: config.speech,
        night: config.night,
      };
    else config.w = v;
    if (seatDraft > config.n) seatDraft = 0;
  }
  settings(edit);
}
const networkText = (e) =>
  e.message === "Failed to fetch" ? "无法连接房主，请检查网络" : e.message;
async function request(action, data = {}) {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout?.(15000),
    body: JSON.stringify({
      action,
      code: state?.code,
      seq: state?.seq,
      ...data,
    }),
  });
  const body = await res.json();
  if (body.error) throw Error(body.error);
  return body;
}
function connect(code) {
  clearTimeout(retry);
  source?.close();
  const socket = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") +
      location.host +
      "/events?room=" +
      code,
  );
  source = socket;
  $("#network").hidden = false;
  socket.onmessage = (e) => {
    if (source !== socket) return;
    const v = JSON.parse(e.data),
      changed = v.seq !== state?.seq;
    $("#network").hidden = true;
    localStorage.room = v.code;
    if (
      !changed &&
      v.phase === "night" &&
      !v.until &&
      !v.open &&
      dialogType === "confirm" &&
      state?.until
    )
      close();
    if (changed) {
      firstLove = 0;
      peek = false;
      if (
        ["confirm", "secret", "move"].includes(dialogType) ||
        state?.phase !== v.phase
      )
        close();
      window.scrollTo(0, 0);
    }
    const previous = state;
    state = v;
    selectedMode = v.c.mode || "confidence";
    remember(v);
    offset = v.now - Date.now();
    preview = false;
    history.replaceState({}, "", "/?room=" + v.code);
    render();
    syncSound();
    keepAwake(!["lobby", "end"].includes(v.phase));
    if (host()) narrate(previous, v, voiceError);
    const note = v.notes?.at(-1);
    if (note && seenNote !== v.game + note) {
      seenNote = v.game + note;
      if (note.includes("睁错眼")) toast("你睁错眼了，详情见私密信息");
      else if (note.includes("截至第三晚"))
        toast("第三晚结束前未确认身份，你已出局");
      else if (v.phase !== "end") toast("行动结果已存入私密信息");
    }
  };
  socket.onclose = (e) => {
    if (source !== socket) return;
    if (e.code === 4001) {
      exit();
      toast("房间已关闭或座位已移除");
      return;
    }
    $("#network").hidden = false;
    $("#network").textContent = "网络中断，正在重连…";
    retry = setTimeout(() => connect(code), 1800);
  };
}
function voiceError() {
  toast("法官语音未播放，请点「重播提示」并检查音量");
}
function exit() {
  stopVoice();
  keepAwake(false);
  clearTimeout(retry);
  source?.close();
  source = null;
  state = null;
  close();
  delete localStorage.room;
  history.replaceState({}, "", "/");
  $("#network").hidden = true;
  $("#sound").hidden = false;
  syncSound();
  home();
}
// A socket update can advance the game before the previous HTTP response arrives.
const pending = new Set();
async function send(action, data = {}) {
  const id = [state?.code, state?.seq, action].join("/");
  if (pending.has(id)) return;
  pending.add(id);
  try {
    const result = await request(action, data);
    if (["join", "create"].includes(action)) {
      localStorage.nickname = data.name.trim();
      close();
      connect(result.code);
    }
    if (["leave", "close"].includes(action)) exit();
    if (["config", "reset", "kick", "move"].includes(action)) close();
  } catch (e) {
    toast(networkText(e));
    if (action === "join") loadTable();
  } finally {
    pending.delete(id);
  }
}
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target,
    fields = Object.fromEntries(new FormData(form));
  unlock();
  if (form.id === "hosting") hostingDialog(fields.password);
  else if (form.id === "link") {
    try {
      const { url } = parseInvite(fields.link);
      if (url.origin === location.origin) return joinForm(url.href);
      if (
        !/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(url.origin) ||
        url.pathname !== "/"
      )
        throw Error();
      location.assign(url.href);
    } catch {
      toast("请粘贴完整的房间邀请链接");
    }
  } else if (form.id === "join") {
    const { code, invite } = table;
    send("join", { code, invite, name: fields.name, seat: seatDraft });
  } else send(form.id, { ...fields, seat: seatDraft, c: config });
});

function lineup() {
  const c = state.c;
  return `<div class="lineup">${[...(c.w > c.specials.length ? ["wolf"] : []), ...c.specials, ...c.gods, "villager"].map((k) => btn("role:" + k, art(k) + roles[k][0] + (k === "wolf" ? " × " + (c.w - c.specials.length) : k === "villager" ? " × " + villagers(c) : ""))).join("")}</div>`;
}
function seats() {
  const v = state;
  return `<div class="seats">${Array.from({ length: v.c.n }, (_, i) => {
    const n = i + 1,
      p = player(n);
    if (!p)
      return btn("seat:" + n, `<b>${n}</b><div>坐这里</div>`, "seat empty");
    const kick = host() && n !== v.host && v.phase === "lobby";
    return `<div class="seat ${p.dead ? "dead" : ""} ${n === v.me ? "self" : ""} ${v.speaker === n ? "speaking" : ""}">
 <b>${n}</b><div>${esc(p.name)}<small>${[n === v.chief ? "警长" : "", n === v.host ? "房主" : "", v.me === n ? "我" : "", p.dead ? "已出局" : !p.online ? "离线" : p.ready ? "已收牌" : v.speaker === n ? "发言中" : ""].filter(Boolean).join(" · ")}</small></div>
 ${p.role ? `<span class="revealed">${roles[p.role][0]}</span>` : kick ? btn("kick:" + n, icon("x", 15), "remove") : !p.online ? icon("wifi-off", 15) : ""}
 </div>`;
  }).join("")}</div>`;
}
function lobby() {
  const v = state,
    full = v.players.length === v.c.n,
    wait = v.c.n - v.players.length;
  return `<div class="layout lobby"><section class="box invite">
 <div class="eyebrow">房间号</div><h2 class="code">${v.code}</h2>
 <div class="seallogo"><img src="wolf.svg" alt=""></div><p class="small">${v.address.startsWith("https") ? "好友可用手机流量或其他 Wi-Fi 加入" : "当前仅限同一局域网内的好友加入"}</p>
 ${btn("invite", icon("share-2", 18) + "邀请好友", "wide gold")}
 </section><section class="box">
 <div class="row"><h2 class="lobbyTitle">${modeName(v.c)} <span>· ${v.c.n} 人局</span></h2>${host() ? btn("config", icon("settings-2", 17) + "调整配置", "text") : ""}</div>
 ${lineup()}<p class="small left roomRules"><strong>${ruleText(v.c)}</strong><span>发言${lengthLabel(v.c.speech)} · 夜间行动不限时</span></p>
 <div class="row divider"><h3>玩家席位</h3>${host() && v.players.length > 1 ? btn("move", icon("users", 16) + "调整座次", "text") : ""}<strong>${v.players.length} / ${v.c.n}</strong></div>
 ${full ? "" : '<p class="small left">按实际座位坐，点空座位可以换。</p>'}${seats()}
 <div class="guideHint">${host() ? btn("audition", icon("volume-2", 17) + "试听法官", "text") : ""}<span>${isClassic(v.c) ? "听到自己的角色再看手机。" : "闭眼不用碰手机。狼人和神职最迟第三晚认身份。"}</span></div>
 ${host() && needsVideo() ? '<p class="small">用手机当房主时，请把系统「自动锁定」设为永不，调高媒体音量，游戏中不要锁屏或切换应用。</p>' : ""}
 ${host() ? btn("start", icon("play", 18) + (full ? "开始游戏" : "还差 " + wait + " 人入座"), "wide gold", !full) : "<p>等待房主开始游戏</p>"}
 ${historyList().length ? btn("ballots", icon("vote") + "历史票型", "text wide") : ""}
 ${btn(host() ? "disband" : "leave", host() ? "解散房间" : "离开房间", "text subtle wide")}
 </section></div>`;
}
function targets(action, pool = state.targets) {
  return `<div class="targets">${pool.map((n) => btn("target:" + action + ":" + n, `<b>${n}</b><span>${esc(state.players[n - 1].name)}</span>`, state.choice?.[state.me] === n ? "selected" : "")).join("")}</div>`;
}
const identity = () =>
  state.campOnly
    ? "你属于狼人阵营"
    : state.mine
      ? "你是" + roles[state.mine][0]
      : "你还未确认自己的身份";
let firstLove = 0;
const machineVerbs = {
  study: "学习身份",
  bite: "袭击",
  double: "发动第二刀",
  metalPoison: "使用毒药",
  metalGuard: "强守",
  inspect: "查验",
};
function machinePanel(v) {
  const m = v.machine;
  const result = v.notes.at(-1);
  return `<h3>${m.learned ? "已学习 · " + roles[m.learned][0] : "选择学习目标"}</h3>
 ${result ? "<p>" + result + "</p>" : ""}
 ${m.bite ? "<p>已选刀 · " + m.bite + " 号" + (m.double ? "、" + m.double + " 号" : "") + "</p>" : ""}
 ${m.used ? "<p>技能已用 · " + m.used + " 号</p>" : ""}
 ${m.options.includes("bite") ? '<p class="small">其他狼人已出局，今晚由你选刀。</p>' : ""}
 ${m.options.map((k) => btn("machine:" + k, machineVerbs[k], "glass wide")).join("")}
 ${btn("done", m.options.length ? "结束行动，跳过剩余选项" : "完成行动", "gold wide")}
 <p class="small">全局只能学习一次。技能和选刀可分开提交。</p>`;
}
function cupidPanel(v) {
  if (v.bond)
    return (
      "<h3>已牵线</h3><p>" +
      v.bond.pair.join(" 号、") +
      " 号已结为情侣。请闭眼。</p>"
    );
  if (v.targets.length < 2)
    return "<p>没有足够的存活玩家。</p>" + btn("done", "结束行动", "gold wide");
  return `<h3>${firstLove ? "选择第二位情侣" : "选择第一位情侣"}</h3>
 <p>${firstLove ? "已选 " + who(firstLove) : "选择两名其他玩家，一人出局，另一人殉情。"}</p>
 ${targets(
   "pair",
   v.targets.filter((n) => n !== firstLove),
 )}
 ${firstLove ? btn("again", "重新选择", "text wide") : ""}`;
}
function bondSummary(v) {
  const b = v.bond;
  if (!b) return "";
  const couple = b.pair.map((n) => n + " 号").join("、");
  return `<p>${couple} 结为情侣。一人出局，另一人殉情。</p><p>${b.mixed ? "丘比特与情侣组成第三方，其他玩家全部出局才赢。" : "情侣同阵营，双方阵营不变，丘比特归好人。"}</p>`;
}
function nightBody() {
  const v = state,
    s = v.step;
  if (me().dead) return "<p>你已出局，等待天亮。</p>";
  if (isClassic(v.c) && !v.open)
    return "<p>无需操作，请保持安静，等待法官提示。</p>";
  if (v.wrong)
    return `<h3>睁眼身份错误</h3><p>你将在天亮时出局。请保持安静。</p>`;
  if (!v.open && !v.until)
    return "<p>本轮睁眼已结束，请保持闭眼，无需操作。</p>";
  if (!v.open)
    return `<p>闭眼时不用碰手机。<br>如果你认为自己是${s === "wolf" ? "狼队成员" : roles[s][0]}，请确认睁眼。</p>
  ${btn("open", icon("eye") + "我要睁眼", "gold wide")}
  <p class="small">未确认默认闭眼 · 睁眼后行动不限时</p>`;
  const done = '<p class="success">行动已提交，请闭眼。</p>';
  if (v.done && s === "wolf")
    return (
      "<p>已睁眼的狼人 · " +
      v.pack.map((n) => n + " 号").join("、") +
      "</p>" +
      done
    );
  if (passive.includes(s))
    return (
      "<h3>已确认 · " +
      roles[s][0] +
      "</h3><p>" +
      roles[s][2] +
      '</p><p class="success">看完请闭眼。</p>'
    );
  if (s === "cupid") return cupidPanel(v);
  if (v.done) return done;
  if (s === "machine") return machinePanel(v);
  if (s === "wolf")
    return `<h3>${identity()}</h3>${v.campOnly ? '<p class="small">具体是哪种狼还未确认，稍后大狼会单独睁眼。</p>' : ""}<p>已睁眼的狼人 · ${v.pack.map((n) => n + " 号").join("、")}</p><p class="small">${v.pack.map((n) => n + " 号 → " + (v.choice?.[n] === 0 ? "空刀" : v.choice?.[n] ? v.choice[n] + " 号" : "未选")).join("&emsp;")}</p><h3>选择袭击目标</h3>${targets("wolf")}${btn("empty", "我选择空刀", "text")}${btn("done", "确认选择", "gold wide", v.choice?.[v.me] === undefined)}<p class="small">确认前可改选，最高票平票则空刀。</p>`;
  if (v.choice)
    return ["medium", "seer"].includes(s)
      ? `<h3>${v.notes.at(-1)}</h3>${btn("done", "记住了，结束查验", "gold wide")}`
      : done;
  if (s === "witch")
    return `<p>${!v.meds.save ? "解药已用完，无法查看刀口" : v.hit ? "今晚被刀的是 " + who(v.hit) : "今晚无人被刀"}</p>
 ${v.meds.save && v.hit ? btn("save", v.me === v.hit ? "无法自救" : "使用解药", "gold wide", v.me === v.hit) : ""}
 ${v.meds.poison ? "<h3>选择用毒目标</h3>" + targets("poison") : "<p>毒药已用完</p>"}${btn("done", "今晚不用药", "glass wide")}<p class="small">每晚限用一瓶药。</p>`;
  return `<h3>选择${{ guard: "守护", seer: "查验", medium: "查验", beauty: "魅惑", elder: "禁言" }[s]}目标</h3>${targets(s)}${btn("done", "放弃本次技能", "glass wide")}<p class="small">${skillText(s, v.c)}</p>`;
}
const labels = {
  signup: "警长报名",
  campaign: "竞选发言",
  elect: "警长投票",
  direction: "发言顺序",
  badge: "移交警徽",
  deal: "查看下家",
  talk: "依次发言",
  vote: "放逐投票",
  night: "天黑请闭眼",
  shot: "出局技能",
  verdict: "投票结果",
  end: "本局结束",
};
function gameBody() {
  const v = state,
    p = me(),
    mine = v.me;
  const classic = isClassic(v.c),
    openingDay = !classic && v.day === 1;
  if (v.paused) return "<h2>游戏已暂停</h2><p>等待房主继续</p>";
  if (v.phase === "deal")
    return `<h2>${classic ? "查看你的身份牌" : "你的下家是 " + who(v.next)}</h2>
 ${
   p.ready
     ? "<p>已收牌，等待其他玩家。</p>"
     : `<button data-do="peek" class="flip">${peek ? card(v.card) : '<span class="back"><img src="/wolf.svg" alt="">点击翻牌</span>'}</button>
 <p class="small">${classic ? (peek ? skillText(v.card, v.c) : "请遮好屏幕，只看自己的牌。") : peek ? "这是下家的身份，请保密。" : "请遮好屏幕，只看下家的牌。"}</p>
 ${peek ? btn("ready", "记住了，收牌", "gold wide") : ""}`
 }
 <p class="small">${v.players.filter((q) => q.ready).length} / ${v.c.n} 人已收牌</p>`;
  if (v.phase === "signup")
    return `<div class="restMoon">${icon("crown", 44)}</div><h2>竞选警长</h2><p>警长决定发言方向，放逐票算 1.5 票。<br>只有未报名的玩家能投票选警长。</p>
 ${!v.canRun ? "<p>你本轮无法参选。</p>" : v.signed === undefined ? btn("signup:yes", "上警参选", "wide gold") + btn("signup:no", "不上警", "wide glass") : "<h3>" + (v.signed ? "已报名参选" : "已选择不上警") + "</h3>"}
 <p class="small">${v.count} / ${v.total} 人已选择 · 超时默认不上警</p>`;
  if (v.phase === "direction")
    return `<h2>${mine === v.chief ? "选择发言方向" : "等待警长选择发言方向"}</h2><p>从警长身旁开始，${who(v.chief)} 最后发言。</p>${mine === v.chief ? btn("direction:1", "按座号递增", "wide gold") + btn("direction:-1", "按座号递减", "wide glass") : ""}<p class="small">超时默认按座号递增</p>`;
  if (v.phase === "badge")
    return `<h2>${mine === v.chief ? "将警徽交给谁？" : "等待 " + who(v.chief) + " 处理警徽"}</h2>${mine === v.chief ? targets("badge") + btn("destroy", "撕毁警徽", "text danger wide") : ""}<p class="small">超时自动撕毁警徽，本局不再竞选。</p>`;
  const campaign = v.phase === "campaign";
  if (v.phase === "talk" || campaign)
    return `<div class="eyebrow">${campaign ? (v.runoff ? "警长复选发言" : "竞选警长") : v.tie ? "平票补充发言" : openingDay ? "第 " + v.round + " / 2 轮发言" : "依次发言"}</div>
 <div class="speaker">${v.speaker}</div><h2>${v.speaker === mine ? "轮到你发言" : esc(v.players[v.speaker - 1].name) + " 正在发言"}</h2>
 <p>${campaign ? "候选人依次发言，再由未报名的玩家投票。" : openingDay ? "第一天发言两轮，不放逐" : v.tie ? "补充发言后，由其余存活玩家再投一次。" : "本轮发言结束后进行放逐投票。"}</p>
 <div class="order">${v.order.map((n) => `<span class="${n === v.speaker ? "on" : ""}">${n}</span>`).join("")}</div>
 ${v.speaker === mine ? btn("next", "结束发言 " + icon("arrow-right"), "gold wide") : host() ? btn("pass", "跳过当前发言", "glass wide") : ""}
 ${campaign && mine === v.speaker ? btn("withdraw", "退水，退出竞选", "text wide") : ""}
 ${v.muted ? '<p class="small">' + who(v.muted) + " 今天被禁言，仍可投票。</p>" : ""}
 ${v.special ? btn("daySkill", v.special === "duel" ? "骑士决斗" : "白狼王自爆带人", "glass wide") : ""}
 ${["wolf", "king"].includes(v.mine) && !p.dead ? btn("explode", "狼人自爆", "text danger wide") : ""}`;
  if (
    v.phase === "night" &&
    !classic &&
    v.until &&
    !v.open &&
    !v.wrong &&
    !p.dead &&
    v.until - Date.now() - offset > 12000
  )
    return `<div class="restMoon">${icon("moon", 45)}</div><h2>${v.firstCall ? "天黑请闭眼" : "请闭眼"}</h2><p>听法官报角色，闭眼无需操作。</p><span id="waitingCall"></span>`;
  if (v.phase === "night" && classic && !v.open)
    return `<div class="restMoon">${icon("moon", 45)}</div><h2>天黑请闭眼</h2>${nightBody()}`;
  if (v.phase === "night")
    return `<div class="nightIcon">${art(v.step)}</div><h2>${roles[v.step][0]}${classic ? "行动" : "请睁眼"}</h2>${nightBody()}`;
  const election = v.phase === "elect";
  if (v.phase === "vote" || election)
    return `<h2>${election ? (v.runoff ? "警长复选" : "投票选警长") : v.tie ? "平票再投" : "投票放逐"}</h2>
 ${election ? "<p>候选座号 · " + v.candidates.join("、") + "</p>" : v.chief ? "<p class='small'>" + v.chief + " 号警长的放逐票算 1.5 票</p>" : ""}
 <p>已有 ${v.count} / ${v.total} 人投票</p>
 ${!v.canVote ? "<p>本轮无需投票</p>" : v.voted !== undefined ? "<p>你已" + (v.voted ? "投给 " + who(v.voted) : "弃票") + "</p>" : targets("vote") + btn("abstain", "本轮弃票", "text wide")}`;
  if (v.phase === "verdict") {
    const last = v.lastWords,
      names = v.players.map((q) => q.name);
    return `<h2>${last ? who(last) + (last === mine ? "，请发表遗言" : " 发表遗言") : "投票结束"}</h2>
 <p>${last ? "说完后进入黑夜。还不用闭眼。" : "可以先看看票型，稍后自动进入黑夜。"}</p>
 ${last === mine ? btn("next", "遗言说完了，进入黑夜", "gold wide") : host() ? btn("next", last ? "结束遗言，进入黑夜" : "进入黑夜", "glass wide") : ""}
 <div class="voteResult">${results({ players: names, ballots: v.ballots.slice(-1) })}</div>`;
  }
  if (v.phase === "shot")
    return `<h2>${who(v.shooter)} 可开枪</h2>${v.shooter === mine ? "<p>你可以开枪带走一人</p>" + targets("shoot") + btn("hold", "放弃开枪", "text wide") : "<p>等待玩家选择</p>"}`;
  return `<div class="ending">${icon("crown", 52)}<h2>${v.win}阵营获胜</h2><p>${v.reason}</p>${bondSummary(v)}<h3>你的身份是${roles[p.role][0]}</h3>${card(p.role)}${host() ? btn("reset", "再来一局", "wide gold") : "<p>等待房主重开</p>"}</div>`;
}
function game() {
  const v = state,
    last = v.events.at(-1);
  return `<div class="bar"><span>${icon(v.phase === "night" ? "moon" : "sun")}第 ${v.day} ${v.phase === "night" ? "夜" : "天"}&emsp;·&emsp;${isClassic(v.c) && v.phase === "deal" ? "查看身份" : labels[v.phase]}</span><span>${modeName(v.c).slice(0, 2)}局 · ${v.code}</span></div>
 <div class="layout play"><section class="box stage">
 ${v.until && !(v.phase === "night" && (v.open || v.wrong || me().dead)) ? '<div class="timer"><div class="meter"></div><b id="clock"></b></div>' : ""}
 ${last && v.phase !== "night" ? `<div class="summary">${last.msg}</div>` : ""}
 ${!isClassic(v.c) && v.day === 3 && ["talk", "vote", "night"].includes(v.phase) ? '<div class="summary reminder"><strong>第三晚强制认身份</strong><br>今晚结束前，狼人和神职须至少正确睁眼一次，大狼须单独睁眼认出具体狼种。此前已确认的玩家和村民无需再认。</div>' : ""}
 ${v.bond && v.phase !== "night" && v.phase !== "end" ? btn("secret", icon("eye", 16) + "查看牵线结果", "text") : ""}
 ${gameBody()}
 ${host() && !v.paused ? `<div class="judgeControls">${btn("announce", icon("volume-2", 15) + "重播提示", "text subtle")}${v.phase === "night" ? btn("forceStep", "结束当前环节", "text subtle") : ""}</div>` : ""}</section><section class="box roster">
 <div class="row"><h3>我是 ${v.me} 号${v.chief === v.me ? " · 警长" : ""}${me().dead ? " · 已出局" : ""}</h3>${btn("secret", icon("eye", 16) + "私密信息", "text")}</div>
 ${seats()}
 <div class="row divider">${btn("ballots", icon("vote", 16) + "投票记录", "text")}${btn("history", "法官记录", "text")}${btn("setup", "本局配置", "text")}</div>
 ${host() && v.phase !== "end" ? `<div class="row">${btn("pause", icon(v.paused ? "play" : "pause", 16) + (v.paused ? "继续游戏" : "暂停游戏"), "text subtle")}${btn("stop", "结束本局", "text subtle")}</div>` : ""}
 </section></div>`;
}
function render() {
  document.title = modeName(state.c) + " · 月隐狼村";
  document.body.className = "inside " + state.phase;
  $("#sound").hidden = !host();
  app.innerHTML = state.phase === "lobby" ? lobby() : game();

  clock();
}
let waiting = "",
  waitingSince = 0;
// Night skills have no deadline. Only the host device repeats a public reminder.
function remindIdle() {
  if (!state || !host() || state.phase !== "night" || state.paused) {
    waiting = "";
    return;
  }
  if (state.until && state.until - Date.now() - offset > 0) return;
  const step = state.game + state.seq;
  if (waiting !== step) {
    waiting = step;
    waitingSince = Date.now();
  } else if (Date.now() - waitingSince > 40000) {
    waitingSince = Date.now();
    remind().catch(voiceError);
  }
}
function clock() {
  remindIdle();
  const el = $("#clock");
  if (!el || !state) return;
  const remain = Math.max(0, state.paused || state.until - Date.now() - offset);
  if ($("#waitingCall")) {
    if (remain <= 12000) return render();
    el.textContent = "请听法官提示";
    $(".meter").style.width = "100%";
    return;
  }
  const opening = state.phase === "night";
  el.textContent =
    (opening ? "睁眼响应 · " : "") + Math.ceil(remain / 1000) + " 秒";
  el.classList.toggle("danger", remain <= 5000);
  $(".meter").style.width = Math.min(100, remain / state.duration / 10) + "%";
}
setInterval(clock, 200);
function confirmAction(label, description, action, style = "gold") {
  modal(
    "confirm",
    label,
    `<p>${description}</p><div class="actions">${btn("close", "取消", "glass")}${btn("confirm", label, style)}</div>`,
  );
  $("[data-do=confirm]").onclick = () => {
    close();
    action();
  };
}
function copySelection(link) {
  const field = document.createElement("textarea");
  field.readOnly = true;
  field.value = link;
  field.style.cssText =
    "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
  const previous = document.activeElement;
  document.body.append(field);
  try {
    field.focus({ preventScroll: true });
    field.select();
    field.setSelectionRange(0, link.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    previous?.focus({ preventScroll: true });
  }
}
async function inviteFriends() {
  const url = invite();
  const data = {
    title: modeName(state.c),
    text: "来玩" + modeName(state.c) + "，房间 " + state.code,
    url,
  };
  try {
    if (
      typeof navigator.share === "function" &&
      (!navigator.canShare || navigator.canShare(data))
    ) {
      await navigator.share(data);
      return;
    }
  } catch (error) {
    if (error.name === "AbortError") return;
  }
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    if (!copySelection(url)) {
      modal(
        "url",
        "邀请链接",
        `<p>浏览器未允许自动复制，请手动复制下方链接。</p><input aria-label="邀请链接" readonly value="${esc(url)}">`,
      );
      dlg.querySelector("input").select();
      return;
    }
  }
  toast("邀请链接已复制");
}
function moveDialog() {
  const options = state.players
    .map((p) => btn("swap:" + p.id, who(p.id), "glass wide", p.id === moveFrom))
    .join("");
  modal(
    "move",
    "调整座次",
    "<p>" +
      (moveFrom
        ? "选择要与 " + who(moveFrom) + " 交换的玩家"
        : "两人坐反了时，依次点这两人交换座号。") +
      "</p>" +
      options,
  );
}
document.addEventListener("click", (e) => {
  const button = e.target.closest("[data-do]");
  if (!button || button.disabled) return;
  if (state && host() && !["lobby", "end"].includes(state.phase))
    prepareVoice().catch(() => {});
  const [a, k, v] = button.dataset.do.split(":"),
    t = Number(v);
  switch (a) {
    case "close":
      return close();
    case "sound":
      return toggleSound();
    case "homeMode":
      selectedMode = k;
      return home();
    case "rulesMode":
      return guide(k);
    case "rules":
      return guide();
    case "role":
      return role(k);
    case "create":
      draft = localStorage.nickname || "";
      seatDraft = 0;
      passDraft = "";
      config = preset(9, selectedMode);
      return settings();
    case "config":
      config = { mode: "confidence", ...structuredClone(state.c) };
      return settings(true);
    case "winRule":
    case "sheriff":
    case "mode":
    case "less":
    case "more":
    case "time":
    case "special":
    case "god":
      return editSettings(a, k, v);
    case "join":
      return joinForm();
    case "resume":
      return connect(localStorage.room);
    case "invite":
      return inviteFriends();
    case "forceStep":
      return confirmAction(
        "结束当前环节",
        "仅在有人无法操作时使用。还没行动的人将自动跳过。" +
          (!isClassic(state.c) && state.day === 3
            ? "这是最后一次认身份的机会。"
            : ""),
        () => send("endStep"),
      );
    case "move":
      moveFrom = 0;
      return moveDialog();
    case "hosting":
      return hostingDialog();
    case "copyHost":
      return copyHost(k);
    case "pick":
      seatDraft = +k;
      if (dialogType === "join") return drawTable();
      keepDraft();
      return settings();
    case "seat":
      return send("seat", { t: +k });
    case "swap":
      if (!moveFrom) {
        moveFrom = +k;
        return moveDialog();
      }
      return send("move", { t: moveFrom, to: +k });
    case "kick":
      return confirmAction("移出玩家", "将 " + who(+k) + " 移出房间？", () =>
        send("kick", { t: +k, name: player(+k).name }),
      );
    case "disband":
      return confirmAction("解散房间", "所有人都会离开这个房间。", () =>
        send("close"),
      );
    case "stop":
      return confirmAction("结束本局", "本局进度将清空，所有人返回房间。", () =>
        send("reset"),
      );
    case "pass":
      return confirmAction(
        "跳过发言",
        "立即结束 " + who(state.speaker) + " 的发言？",
        () => send("next"),
      );
    case "audition":
      return audition().catch(voiceError);
    case "announce":
      return replay(state).catch(voiceError);
    case "start":
      prepareVoice().catch(voiceError);
      unlock();
      return send("start");
    case "peek":
      peek = !peek;
      return render();
    case "open":
      return confirmAction(
        "确认睁眼",
        "你确定自己是" +
          (state.step === "wolf"
            ? "狼人阵营（含特殊狼）"
            : roles[state.step][0]) +
          "？猜错将出局。",
        () => send("open"),
      );
    case "daySkill":
      return modal(
        "confirm",
        state.special === "duel" ? "选择决斗目标" : "选择自爆目标",
        targets(state.special),
      );
    case "explode":
      return confirmAction("确认自爆", "你将公开狼人身份并立即出局。", () =>
        send("explode"),
      );
    case "empty":
      return send("skill", { t: 0 });
    case "signup":
      return send("signup", { run: k === "yes" });
    case "direction":
      return send("direction", { t: +k });
    case "withdraw":
      return confirmAction("确认退水", "退水后不能再参选或投票选警长。", () =>
        send("withdraw"),
      );
    case "destroy":
      return confirmAction("撕毁警徽", "本局之后将不再设警长。", () =>
        send("badge", { t: 0 }),
      );
    case "abstain":
      return confirmAction("确认弃票", "弃票后无法更改。", () =>
        send("vote", { t: 0 }),
      );
    case "hold":
      return confirmAction("放弃开枪", "将无法再发动技能。", () =>
        send("shoot", { t: 0 }),
      );
    case "save":
      return confirmAction("使用解药", "救下 " + who(state.hit) + "？", () =>
        send("skill", { kind: "save", t: state.hit }),
      );
    case "again":
      firstLove = 0;
      return render();
    case "machine":
      return modal(
        "confirm",
        machineVerbs[k],
        targets(
          k,
          k === "metalGuard" ? [state.me, ...state.targets] : state.targets,
        ),
      );
    case "target": {
      if (k === "pair") {
        if (!firstLove) {
          firstLove = t;
          return render();
        }
        const first = firstLove;
        return confirmAction(
          "确认牵线",
          who(first) + " 和 " + who(t) + " 将结为情侣，提交后不可更改。",
          () => send("skill", { t: first, to: t, kind: k }),
        );
      }
      if (k === "wolf") return send("skill", { t });
      const verb = {
        ...machineVerbs,
        medium: "查验身份",
        vote: "投给",
        badge: "移交警徽给",
        guard: "守护",
        seer: "查验",
        poison: "毒杀",
        shoot: "射击",
        explode: "自爆带走",
        duel: "决斗",
        beauty: "魅惑",
        elder: "禁言",
      }[k];
      return confirmAction(
        "确认" + (k === "vote" ? "投票" : verb),
        verb + " " + who(t) + "？提交后不可更改。",
        () =>
          send(
            ["vote", "shoot", "explode", "duel", "badge"].includes(k)
              ? k
              : "skill",
            {
              t,
              kind: k,
            },
          ),
      );
    }
    case "secret":
      return modal(
        "secret",
        "私密信息",
        `${isClassic(state.c) ? (state.pack ? "<p>狼队座号 · " + state.pack.join("、") + "</p>" : "") : "<p>下家 " + who(state.next) + " 是" + roles[state.card][0] + "</p>"}<h3>${identity()}</h3>${bondSummary(state)}${state.notes.map((x) => "<p>" + x + "</p>").join("")}${btn("close", "收起", "gold wide")}`,
      );
    case "setup":
      return modal(
        "setup",
        "本局配置",
        lineup() +
          `<p>${modeName(state.c)} · ${state.c.n} 人局<br>${ruleText(state.c)}<br>发言${lengthLabel(state.c.speech)} · 夜间行动不限时</p>`,
      );
    case "ballots":
      return voteLog();
    case "past":
      return voteLog(k);
    case "history":
      return modal(
        "history",
        "法官记录",
        `<div class="prose"><p>${isClassic(state.c) ? "第 1 夜 · 查看自己的身份，入夜行动" : "第 1 天 · 看下家，发言两轮"}</p>${state.events.map((x) => `<p>第 ${x.day} 天 · ${x.msg}</p>`).join("")}</div>`,
      );
    case "done":
      if (state.machine?.options.length)
        return confirmAction(
          "结束行动",
          "剩余选项将跳过，未使用的一次性技能会保留。",
          () => send("done"),
        );
      return send("done");
    case "reset":
    case "next":
    case "ready":
    case "leave":
    case "pause":
      return send(a);
  }
});
dlg.addEventListener("click", (e) => {
  if (e.target === dlg) close();
});
document.addEventListener("visibilitychange", () => {
  keepAwake(!!state && !["lobby", "end"].includes(state.phase));
  if (document.hidden) {
    if (dialogType === "secret") close();
    if (peek) {
      peek = false;
      render();
    }
  } else if (state) connect(state.code);
});
$("#rules").innerHTML = icon("book-open", 18) + "玩法指南";
soundIcon();
home();
if (joinCode && /^\d{6}$/.test(joinCode)) {
  if (localStorage.room === joinCode) connect(joinCode);
  else
    try {
      joinForm(initialLink);
    } catch {
      joinForm();
      toast("邀请链接不完整，请粘贴房主发来的完整链接");
    }
}

function historyList() {
  try {
    return JSON.parse(localStorage.ballots || "[]");
  } catch {
    return [];
  }
}
function remember(v) {
  if (!v.ballots?.length) return;
  const past = historyList();
  const prior = past.find((x) => x.game === v.game);
  if (prior && prior.ballots.length === v.ballots.length && prior.win === v.win)
    return;
  const entry = {
    mode: v.c.mode,
    game: v.game,
    code: v.code,
    players: v.players.map((p) => p.name),
    ballots: v.ballots,
    win: v.win,
  };
  try {
    localStorage.ballots = JSON.stringify(
      [entry, ...past.filter((x) => x.game !== v.game)].slice(0, 10),
    );
  } catch {
    toast("设备存储空间不足，仅可查看本局票型");
  }
}
function results(x) {
  const label = (i) => i + " 号 " + esc(x.players[i - 1]);
  return (
    x.ballots
      .slice()
      .reverse()
      .map((b) => {
        const counts = x.players
          .map((_, i) => ({
            id: i + 1,
            n: b.rows.reduce(
              (n, r) => n + (r.to === i + 1 ? r.weight || 1 : 0),
              0,
            ),
          }))
          .filter((q) => q.n)
          .sort((a, b) => b.n - a.n);
        const totalWeight = b.rows.reduce((n, r) => n + (r.weight || 1), 0);
        const absent = b.rows.filter((r) => !r.to).length;
        const result =
          b.high.length === 1
            ? b.high[0] +
              (b.election ? " 号当选" : b.spared ? " 号翻牌留场" : " 号出局")
            : b.high.length && !b.runoff
              ? "平票补发言"
              : b.election
                ? "未选出警长"
                : "无人出局";
        const bars = counts
          .map(
            (q) =>
              `<div class="tally"><span>${label(q.id)}</span><i style="width:${(q.n / totalWeight) * 100}%"></i><b>${q.n} 票</b></div>`,
          )
          .join("");
        const votes = b.rows
          .map(
            (r) =>
              `<div class="ballot"><span>${label(r.from)}${r.weight === 1.5 ? "<small>警长 · 1.5 票</small>" : ""}</span>${icon("arrow-right", 14)}<span>${r.to ? label(r.to) : r.to === null ? "超时未投" : "弃票"}</span></div>`,
          )
          .join("");
        return `<section class="report"><div class="row"><h3>第 ${b.day} 天 · ${b.election ? "竞选" : "放逐"}${b.runoff ? "复投" : "首投"}</h3><strong>${result}</strong></div>${bars}<p class="small left">共 ${b.rows.length} 人 · 弃票及超时 ${absent} 人</p>${votes}</section>`;
      })
      .join("") || "<p>投票结束后，所有人都能看到本轮票型。</p>"
  );
}
function voteLog(index) {
  const past = historyList();
  const current = state?.ballots && {
    game: state.game,
    mode: state.c.mode,
    players: state.players.map((p) => p.name),
    ballots: state.ballots,
    code: state.code,
    win: state.win,
  };
  const x = index === undefined ? current || past[0] : past[Number(index)];
  if (!x) return toast("暂无投票记录");
  const links = past
    .map((item, i) =>
      item.game === x.game
        ? ""
        : btn(
            "past:" + i,
            `${modeName(item)} · ${esc(item.code)} · ${item.ballots.length} 轮 · ${item.win ? esc(item.win) + "胜" : "未结算"}`,
            "glass wide",
          ),
    )
    .join("");
  modal(
    "votes",
    "投票记录",
    `<p>${modeName(x)} · ${esc(x.code)} · ${x.win ? esc(x.win) + "阵营获胜" : "未结算"}</p>${results(x)}${links ? "<h3>其他对局</h3>" + links : ""}<p class="small">本设备保留最近 10 场有投票的对局。</p>`,
  );
}
