import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, describe, it } from "node:test";
import worker from "../src/index.js";

const { entries } = JSON.parse(readFileSync(new URL("../../../data/bible/teochew-nt-audio-manifest.json", import.meta.url), "utf8"));
const realFetch = globalThis.fetch;
const ask = (path, init) => worker.fetch(new Request(`https://askbible.me/api/audio/teochew/${path}`, init), {});

describe("潮汕语录音转接", () => {
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("清单里 260 章都放行，并且正好取原来那个文件", async () => {
    const asked = [];
    globalThis.fetch = async (url) => (asked.push(String(url)), new Response("x"));
    for (const e of entries) assert.equal((await ask(e.remotePath)).status, 200, e.remotePath);
    assert.deepEqual(asked, entries.map((e) => e.remoteUrl));
  });

  it("拖动进度：区间请求原样转，206 原样回", async () => {
    let sent;
    globalThis.fetch = async (_u, init) => {
      sent = init.headers.get("range");
      return new Response("abc", { status: 206, headers: { "Content-Range": "bytes 5-7/100", "Content-Length": "3", "X-Powered-By": "ASP.NET" } });
    };
    const r = await ask(entries[0].remotePath, { headers: { Range: "bytes=5-7", Cookie: "secret=1" } });
    assert.equal(sent, "bytes=5-7");
    assert.equal(r.status, 206);
    assert.equal(r.headers.get("Content-Range"), "bytes 5-7/100");
    assert.equal(r.headers.get("Content-Type"), "audio/mpeg");
    assert.equal(r.headers.get("X-Powered-By"), null);
  });

  it("不是录音文件名一律不转；对方出错给 502", async () => {
    globalThis.fetch = async () => assert.fail("不该往外请求");
    for (const p of ["read/../admin", "read/x.mp3", "read/B28___01_Matthew_______N1CFRUNV.mp3", "index.html", "read/http:%2F%2Fevil.com"]) {
      assert.equal((await ask(p)).status, 404, p);
    }
    assert.equal((await ask(entries[0].remotePath, { method: "POST" })).status, 405);
    globalThis.fetch = async () => new Response("<html>", { status: 500 });
    assert.equal((await ask(entries[0].remotePath)).status, 502);
    globalThis.fetch = async () => {
      throw new Error("down");
    };
    assert.equal((await ask(entries[0].remotePath)).status, 502);
  });
});
