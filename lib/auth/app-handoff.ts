/**
 * 兄弟 App 借用寻到的登录（D-299 一处登录）：对方打开 https://xd.askbible.me/login?handoff=<app>，
 * 这里签一张 60 秒一次性票据，定向交回那个 App。只认下面名单里的包名，不接受外部传回跳地址。
 */
const HANDOFF_APPS = {
  kandao: { scheme: "seebible", androidPackage: "me.askbible.seebible", webUrl: "https://kd.askbible.me/auth-return" },
  tingdao: { scheme: "tingdao", androidPackage: "app.joshlabs.tingdao", webUrl: "https://td.askbible.me/web" },
  chadao: { scheme: "chadao", androidPackage: "app.joshlabs.chadao", webUrl: "https://cd.askbible.me/app/" },
  tovcore: { scheme: "tovcore", androidPackage: "com.tovcore.app", webUrl: "https://tovcore.com/" },
} as const;

export type HandoffApp = keyof typeof HANDOFF_APPS;

export function parseHandoffApp(raw: string | null | undefined): HandoffApp | null {
  return raw && Object.hasOwn(HANDOFF_APPS, raw) ? (raw as HandoffApp) : null;
}

export function handoffWebUrl(app: HandoffApp): string {
  return HANDOFF_APPS[app].webUrl;
}

/** `ssoUrl` 是 decorateSiblingAppSsoUrl 的结果；没签到票据时返回 null，不空跑一趟。 */
export function buildHandoffIntentUrl(app: HandoffApp, ssoUrl: string): string | null {
  const ticket = new URLSearchParams(new URL(ssoUrl).hash.slice(1)).get("sso");
  if (!ticket || !/^[a-f0-9]{64}$/i.test(ticket)) return null;
  const { scheme, androidPackage } = HANDOFF_APPS[app];
  const route = encodeURIComponent(`/auth-return#sso=${ticket}`);
  return `intent://open?route=${route}#Intent;scheme=${scheme};package=${androidPackage};end`;
}
