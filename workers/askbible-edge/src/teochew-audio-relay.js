/**
 * 潮汕语新约录音转接（D-536）：众生命堂的录音只有 http，https 网页放不了，从这里边取边传，不存副本。
 * 只认录音文件名，地址写死，不能拿来转别的东西。
 */
const UPSTREAM = "http://info.tstscc.org:9090/teochew/read/";
const ROUTE = /^\/api\/audio\/teochew\/read\/(B(?:0[1-9]|1\d|2[0-7])___?\d{2,3}_[A-Za-z0-9]{1,14}_+N1CFRUNV\.mp3)$/;
const PASS_HEADERS = ["content-length", "content-range", "etag", "last-modified"];

export function isTeochewAudioPath(pathname) {
  return pathname.startsWith("/api/audio/teochew/");
}

const plain = (status) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } });

export async function handleTeochewAudio(request, pathname) {
  const file = ROUTE.exec(pathname)?.[1];
  if (!file) return plain(404);
  if (request.method !== "GET" && request.method !== "HEAD") return plain(405);

  const ask = new Headers();
  for (const name of ["range", "if-range"]) {
    const v = request.headers.get(name);
    if (v) ask.set(name, v);
  }
  let upstream;
  try {
    upstream = await fetch(UPSTREAM + file, { method: request.method, headers: ask });
  } catch {
    return plain(502);
  }
  // 416 要原样给播放器，它会自己重新要；别的异常（含对方的报错网页）不当录音传出去
  const ok = upstream.status === 200 || upstream.status === 206;
  if (!ok) {
    await upstream.body?.cancel();
    return plain(upstream.status === 404 || upstream.status === 416 ? upstream.status : 502);
  }
  const headers = new Headers({
    "Content-Type": "audio/mpeg",
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=86400",
    "Access-Control-Allow-Origin": "*",
    "X-Content-Type-Options": "nosniff",
  });
  for (const name of PASS_HEADERS) {
    const v = upstream.headers.get(name);
    if (v) headers.set(name, v);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
