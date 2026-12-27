import { createSqliteD1 } from "../member-reading-sync/sqlite-d1-test-util";
import worker from "../../workers/askbible-sync/src/index.js";

// 插图纠错/修改说明两个测试共用的同步 Worker 测试脚手架（查重门禁要求只留一份）。
export const BASE = "https://sync.askbible.me";
export const IMG = "https://media.askbible.me/read/illust/gen-PSA01.webp";

export function newEnv() {
  const DB = createSqliteD1();
  return { sqlite: DB.sqlite, env: { DB, DEV_MODE: "1" } };
}

export async function call(env: unknown, p: string, body?: unknown, token?: string) {
  const res = await worker.fetch(
    new Request(BASE + p, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    env as never,
  );
  return { status: res.status, data: (await res.json()) as any };
}

export async function login(env: any, sqlite: any, email: string, admin: boolean): Promise<string> {
  const sent = await call(env, "/v1/auth/otp/send", { email });
  const done = await call(env, "/v1/auth/otp/verify", { email, code: sent.data.devCode });
  if (admin) sqlite.prepare("UPDATE users SET is_admin = 1 WHERE email = ?").run(email);
  return done.data.sessionToken;
}
