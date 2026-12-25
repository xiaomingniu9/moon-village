import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import { check } from "./game.js";

// Creating a room from outside the local network needs this password.
const letters = "abcdefghjkmnpqrstuvwxyz23456789";
const lockout = 10 * 60 * 1000;
const perAddress = 5,
  perServer = 50;
const digest = (text) => createHash("sha256").update(text).digest();

export function hosting(dir) {
  const file = dir + "/host-password";
  const failures = [];
  const save = (value) => {
    fs.writeFileSync(file + ".tmp", value, { mode: 0o600 });
    fs.renameSync(file + ".tmp", file);
    return value;
  };
  let password = fs.existsSync(file)
    ? fs.readFileSync(file, "utf8").trim()
    : "";
  if (!password)
    password = save(
      Array.from({ length: 8 }, () => letters[randomInt(letters.length)]).join(
        "",
      ),
    );
  return {
    get: () => password,
    set(value) {
      check(
        typeof value === "string" && /^[\x21-\x7e]{8,40}$/.test(value),
        "密码需要 8 到 40 个字母、数字或符号，不能有空格",
      );
      password = save(value);
      failures.length = 0;
    },
    verify(address, attempt, now = Date.now()) {
      while (failures.length && failures[0].at <= now - lockout)
        failures.shift();
      check(
        failures.length < perServer &&
          failures.filter((f) => f.address === address).length < perAddress,
        "密码错误次数太多，请 10 分钟后再试",
      );
      check(typeof attempt === "string" && attempt.trim(), "请输入房主密码");
      if (timingSafeEqual(digest(attempt.trim()), digest(password))) return;
      failures.push({ address, at: now });
      check(false, "房主密码不对，请重新输入");
    },
  };
}
