import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { hosting } from "../hosting.js";
import { preset } from "../public/roles.js";

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), "moon-test-"));

test("a private random password is kept across restarts and can be changed", () => {
  const dir = temp();
  const host = hosting(dir);
  assert.match(host.get(), /^[a-z2-9]{8}$/);
  assert.equal(fs.statSync(dir + "/host-password").mode & 0o777, 0o600);
  assert.equal(hosting(dir).get(), host.get());
  for (const bad of [
    "short",
    "has space 1",
    "密码密码密码密码",
    "a".repeat(41),
    null,
  ])
    assert.throws(() => host.set(bad), /8 到 40/);
  host.set("new-secret-1");
  assert.equal(hosting(dir).get(), "new-secret-1");
  host.verify("a", " new-secret-1 ");
  fs.rmSync(dir, { recursive: true });
});
test("guessing is locked per address and for the whole server, then expires", () => {
  const dir = temp();
  const host = hosting(dir);
  const right = host.get();
  for (let i = 0; i < 5; i++)
    assert.throws(() => host.verify("a", "wrong", 1000), /不对/);
  assert.throws(() => host.verify("a", right, 1000), /次数太多/);
  host.verify("b", right, 1000);
  for (let i = 0; i < 45; i++)
    assert.throws(() => host.verify("x" + i, "wrong", 2000), /不对/);
  assert.throws(() => host.verify("b", right, 2000), /次数太多/);
  host.verify("a", right, 2000 + 10 * 60 * 1000);
  assert.throws(() => host.verify("a", undefined, 1e9), /请输入房主密码/);
  fs.rmSync(dir, { recursive: true });
});
test("only the Mac itself sees the password and outside hosts must enter it", async () => {
  const dir = temp(),
    port = 20000 + (process.pid % 20000),
    site = "test-moon.trycloudflare.com";
  fs.writeFileSync(dir + "/public-url", "https://" + site);
  const server = spawn(process.execPath, ["server.js"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, PORT: String(port), ROOM_DIR: dir },
  });
  const post = (body, headers) =>
    new Promise((resolve, reject) => {
      const req = http.request(
        {
          host: "127.0.0.1",
          port,
          path: "/api",
          method: "POST",
          headers: { "Content-Type": "application/json", ...headers },
        },
        async (res) => {
          let text = "";
          for await (const chunk of res) text += chunk;
          resolve(JSON.parse(text));
        },
      );
      req.on("error", reject);
      req.end(JSON.stringify(body));
    });
  const outside = {
    Host: site,
    Origin: "https://" + site,
    "CF-Ray": "test",
    "CF-Connecting-IP": "203.0.113.7",
  };
  const create = { action: "create", name: "房主", seat: 2, c: preset(5) };
  try {
    await new Promise((resolve) => server.stdout.once("data", resolve));
    const { password, url, lan } = await post({ action: "hosting" });
    assert.equal(url, "https://" + site);
    assert.ok(
      lan === "" ||
        (new RegExp(`^http://[\\d.]+:${port}$`).test(lan) &&
          !lan.includes("127.")),
    );
    assert.equal(password, fs.readFileSync(dir + "/host-password", "utf8"));
    for (const headers of [
      outside,
      { Host: "192.168.255.1" },
      { "CF-Ray": "x" },
    ]) {
      const denied = await post({ action: "hosting" }, headers);
      assert.ok(denied.error);
      assert.equal(denied.password, undefined);
    }
    assert.match((await post(create, outside)).error, /请输入房主密码/);
    assert.match(
      (await post({ ...create, password: "wrong" }, outside)).error,
      /房主密码不对/,
    );
    assert.match(
      (await post({ ...create, password }, outside)).code,
      /^\d{6}$/,
    );
    assert.match((await post(create)).code, /^\d{6}$/);
  } finally {
    server.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
