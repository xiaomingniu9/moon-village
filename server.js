import ws from "./vendor/ws.cjs";
import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import { createHash, randomInt } from "node:crypto";
import { fileURLToPath } from "node:url";
import { act, expire, check, join, room, view } from "./game.js";
import { hosting } from "./hosting.js";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const port = Number(process.env.PORT || 8787);
const dir = process.env.ROOM_DIR || "./.rooms";
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const host = hosting(dir);
const rooms = new Map(),
  streams = new Map(),
  timers = new Map();
const lan = () =>
  Object.values(os.networkInterfaces())
    .flat()
    .find(
      (i) =>
        i.family === "IPv4" &&
        !i.internal &&
        /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address),
    )?.address;
// Keep this Mac awake only while someone is connected to a room.
let wake;
function syncPower() {
  if (process.platform !== "darwin") return;
  const busy = [...streams.values()].some((x) => x.size);
  if (busy && !wake) {
    wake = spawn("/usr/bin/caffeinate", ["-i", "-w", String(process.pid)], {
      stdio: "ignore",
    });
    wake.on("error", () => {
      wake = null;
    });
  } else if (!busy && wake) {
    wake.kill();
    wake = null;
  }
}
const bridge = dir + "/public-url";
let publicURL = "";
function readBridge() {
  const value = fs.existsSync(bridge)
    ? fs.readFileSync(bridge, "utf8").trim()
    : "";
  publicURL = /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(value)
    ? value
    : "";
}
readBridge();
setInterval(() => {
  const prev = publicURL;
  readBridge();
  if (prev !== publicURL) for (const r of rooms.values()) publish(r);
}, 2000).unref();
const url = () => "http://" + (lan() || "localhost") + ":" + port;
const json = (res, data, status = 200) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
};
const file = (r) => dir + "/" + r.code + ".json";
function save(r) {
  r.updated = Date.now();
  fs.writeFileSync(file(r) + ".tmp", JSON.stringify(r), { mode: 0o600 });
  fs.renameSync(file(r) + ".tmp", file(r));
  clearTimeout(timers.get(r.code));
  if (r.until && !r.paused)
    timers.set(
      r.code,
      setTimeout(
        () => {
          expire(r);
          save(r);
          publish(r);
        },
        Math.max(1, r.until - Date.now()),
      ),
    );
}
function publish(r, subset = null) {
  const sockets = streams.get(r.code);
  if (!sockets) return;
  const online = new Set(sockets.values()),
    address = publicURL || url();
  for (const [res, key] of sockets) {
    const p = r.players.find((p) => p.key === key);
    if (!p) {
      res.close(4001, "gone");
      continue;
    }
    if (subset && !subset.includes(p.id)) continue;
    const data = view(r, p);
    if (r.phase === "lobby") {
      data.address = address;
      data.invite = r.invite;
    }
    data.players.forEach((q, i) => (q.online = online.has(r.players[i].key)));
    if (res.readyState === ws.OPEN) res.send(JSON.stringify(data));
  }
}
function drop(r) {
  clearTimeout(timers.get(r.code));
  timers.delete(r.code);
  rooms.delete(r.code);
  fs.rmSync(file(r), { force: true });
  r.players = [];
  publish(r);
  streams.delete(r.code);
}
const ttl = 24 * 60 * 60 * 1000;
for (const f of fs.readdirSync(dir).filter((f) => /^\d{6}\.json$/.test(f))) {
  const r = JSON.parse(fs.readFileSync(dir + "/" + f));
  if (Date.now() - r.updated > ttl) drop(r);
  else {
    r.c = {
      mode: "confidence",
      winRule: "edge",
      sheriff: r.phase === "lobby",
      ...r.c,
    };
    rooms.set(r.code, r);
    save(r);
  }
}
setInterval(() => {
  for (const r of rooms.values()) {
    const sockets = streams.get(r.code);
    if (!sockets?.size && Date.now() - r.updated > ttl) drop(r);
    else if (sockets)
      for (const res of sockets.keys()) {
        if (res.readyState !== ws.OPEN) continue;
        if (!res.live) res.terminate();
        else {
          res.live = false;
          res.ping();
        }
      }
  }
}, 12000).unref();
const types = {
  html: "text/html",
  css: "text/css",
  js: "text/javascript",
  png: "image/png",
  webp: "image/webp",
  json: "application/json",
  svg: "image/svg+xml",
  woff2: "font/woff2",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
};
const assets = new Map(
  fs.readdirSync("public").map((f) => {
    const data = fs.readFileSync("public/" + f);
    const etag =
      '"' + createHash("sha256").update(data).digest("hex").slice(0, 20) + '"';
    return ["/" + f, { mime: types[f.split(".").pop()], data, etag }];
  }),
);
function remote(req) {
  const host = req.headers.host;
  const outside = publicURL !== "" && "https://" + host === publicURL;
  if (!outside)
    check(
      [
        "localhost",
        "127.0.0.1",
        ...Object.values(os.networkInterfaces())
          .flat()
          .map((i) => i.address),
      ].includes(host?.split(":")[0]) && !req.headers["cf-ray"],
      "请使用有效的房间地址",
    );
  if (req.headers.origin)
    check(
      req.headers.origin === (outside ? publicURL : "http://" + host),
      "来源无效",
    );
  return outside;
}
// Only a browser on this Mac may read or change the host password.
const onThisMac = (req, outside) =>
  !outside &&
  ["localhost", "127.0.0.1"].includes(req.headers.host.split(":")[0]) &&
  /^(::ffff:)?127\.0\.0\.1$|^::1$/.test(req.socket.remoteAddress);
const cookieOf = (req) =>
  (req.headers.cookie || "")
    .split("; ")
    .find((x) => x.startsWith("moonSeat="))
    ?.slice(9);
const server = http.createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  );
  try {
    const u = new URL(req.url, "http://localhost");
    const path = u.pathname;
    const outside = remote(req);
    const cookie = cookieOf(req);
    if (path === "/api" && req.method === "POST") {
      check(req.headers["content-type"] === "application/json");
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        check(raw.length < 5000);
      }
      const b = JSON.parse(raw);
      if (b.action === "hosting") {
        check(onThisMac(req, outside), "请在运行游戏的 Mac 上查看");
        if (b.password !== undefined) host.set(b.password);
        return json(res, {
          lan: lan() ? url() : "",
          url: publicURL,
          password: host.get(),
        });
      }
      let r = rooms.get(b.code);
      const key = cookie && /^[a-f0-9]{48}$/.test(cookie) ? cookie : null;
      if (b.action === "create") {
        if (outside)
          host.verify(req.headers["cf-connecting-ip"] || "", b.password);
        check(rooms.size < 200, "房间已满");
        let code;
        do {
          code = String(randomInt(100000, 1000000));
        } while (rooms.has(code));
        r = room(code, b.c);
      }
      check(r, "房间不存在或已解散");
      let p = r.players.find((p) => p.key === key);
      if (b.action === "seats") {
        check(
          p || (r.invite && b.invite === r.invite),
          "请使用房主发来的完整邀请链接",
        );
        return json(res, {
          n: r.c.n,
          seated: !!p,
          started: r.phase !== "lobby",
          players: r.players.map(({ id, name }) => ({ id, name })),
        });
      }
      if (["create", "join"].includes(b.action)) {
        if (!p) {
          check(
            b.action === "create" || (r.invite && b.invite === r.invite),
            "请使用房主发来的完整邀请链接",
          );
          p = join(r, b.name, b.seat);
          if (key) p.key = key;
          res.setHeader(
            "Set-Cookie",
            "moonSeat=" +
              p.key +
              "; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800" +
              (outside ? "; Secure" : ""),
          );
          rooms.set(r.code, r);
          save(r);
          publish(r);
        }
        return json(res, { code: r.code });
      }
      check(p, "座位已失效");
      if (b.action === "close") {
        check(r.hostKey === p.key && r.phase === "lobby");
        drop(r);
        return json(res, {});
      }
      if (b.action === "start")
        check(
          r.players.every((q) =>
            [...(streams.get(r.code)?.values() || [])].includes(q.key),
          ),
          "请等所有玩家在线后再开始",
        );
      if (r.until && !r.paused && r.until <= Date.now()) {
        expire(r);
        save(r);
        publish(r);
      }
      act(r, p, b);
      save(r);
      const privateChange =
        b.seq === r.seq && ["open", "skill", "done"].includes(b.action);
      publish(
        r,
        privateChange
          ? r.step === "wolf" && r.open.includes(p.id)
            ? r.open
            : [p.id]
          : null,
      );
      return json(res, {});
    }
    const asset = assets.get(path === "/" ? "/index.html" : path);
    if (!asset) return json(res, { error: "找不到页面" }, 404);
    const { mime, data, etag } = asset;
    const media = mime === "audio/mpeg" || mime === "video/mp4";
    res.setHeader("Content-Type", mime);
    // Always revalidate: a stale recording would not match the current cue sheet.
    res.setHeader("Cache-Control", "private,no-cache");
    res.setHeader("ETag", etag);
    if (req.headers["if-none-match"] === etag && !req.headers.range) {
      res.writeHead(304);
      return res.end();
    }
    if (media) {
      res.setHeader("Accept-Ranges", "bytes");
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
      if (range) {
        const start = Number(range[1]),
          end = Math.min(data.length - 1, Number(range[2] || data.length - 1));
        if (start > end) {
          res.writeHead(416);
          return res.end();
        }
        res.writeHead(206, {
          "Content-Length": end - start + 1,
          "Content-Range": "bytes " + start + "-" + end + "/" + data.length,
        });
        return res.end(data.subarray(start, end + 1));
      }
    }
    res.setHeader("Content-Length", data.length);
    res.end(data);
  } catch (e) {
    if (!res.headersSent)
      json(
        res,
        {
          error:
            e.code || e instanceof TypeError || e instanceof SyntaxError
              ? "请求无效，请重试"
              : e.message,
        },
        400,
      );
    else res.end();
  }
});
const wss = new ws.WebSocketServer({
  noServer: true,
  maxPayload: 1024,
  perMessageDeflate: false,
});
server.on("upgrade", (req, socket, head) => {
  try {
    remote(req);
    const u = new URL(req.url, "http://localhost");
    check(req.headers.origin && u.pathname === "/events");
    const r = rooms.get(u.searchParams.get("room")),
      cookie = cookieOf(req);
    wss.handleUpgrade(req, socket, head, (client) => {
      if (!r?.players.some((p) => p.key === cookie))
        return client.close(4001, "gone");
      if (!streams.has(r.code)) streams.set(r.code, new Map());
      const sockets = streams.get(r.code);
      client.live = true;
      client.on("pong", () => (client.live = true));
      client.on("error", () => client.terminate());
      client.on("close", () => {
        sockets.delete(client);
        syncPower();
        if (rooms.get(r.code) === r) publish(r);
      });
      sockets.set(client, cookie);
      syncPower();
      publish(r);
    });
  } catch {
    socket.destroy();
  }
});
server.listen(port, "0.0.0.0", () => console.log("月隐狼村 " + url()));
