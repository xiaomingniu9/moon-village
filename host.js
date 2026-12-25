import { lookup } from "node:dns/promises";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const dir = process.env.ROOM_DIR || "./.rooms";
const marker = dir + "/public-url";
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const clear = () => fs.rmSync(marker, { force: true });
clear();
await import("./server.js");
const bin = process.env.TUNNEL_BIN || "./vendor/cloudflared";
let tunnel,
  stopping = false,
  retries = 0;
function start() {
  if (!fs.existsSync(bin) || process.env.LOCAL_ONLY === "1") return;
  tunnel = spawn(
    bin,
    [
      "tunnel",
      "--no-autoupdate",
      "--protocol",
      "http2",
      "--url",
      "http://127.0.0.1:" + (process.env.PORT || 8787),
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  let address = "";
  tunnel.stderr.on("data", (chunk) => {
    const str = chunk.toString();
    const link = str.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0];
    if (link) address = link;
    if (address && str.includes("Registered tunnel connection")) {
      const current = tunnel;
      async function activate() {
        if (stopping || current !== tunnel || current.exitCode !== null) return;
        try {
          await lookup(new URL(address).hostname);
        } catch {
          setTimeout(activate, 10000).unref();
          return;
        }
        if (stopping || current !== tunnel || current.exitCode !== null) return;
        fs.writeFileSync(marker, address, { mode: 0o600 });
        retries = 0;
        console.log("外网邀请已启用");
      }
      setTimeout(activate, 12000).unref();
    }
    if (str.includes(" ERR "))
      console.error(str.replaceAll(address || "no-url", "[tunnel]"));
  });
  tunnel.on("error", (e) => console.error(e.message));
  tunnel.on("close", () => {
    clear();
    if (!stopping) setTimeout(start, Math.min(120000, 3000 * 2 ** retries++));
  });
}
start();
for (const sig of ["SIGTERM", "SIGINT"])
  process.on(sig, () => {
    stopping = true;
    clear();
    tunnel?.kill();
    process.exit(0);
  });
