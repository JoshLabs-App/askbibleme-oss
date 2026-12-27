import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/auth/AskbibleUserProvider", () => ({ useAskbibleUser: () => ({ user: null }) }));
import { renderToStaticMarkup } from "react-dom/server";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { ReadIllustrationCaption } from "@/components/bible/ReadIllustrationCaption";

const report = { bookId: "ROM", chapter: 6, illustId: "x:gen-ROM06", illustImg: "https://media.askbible.me/read/illust/gen-ROM06.webp", illustTitle: "同死同活" };
const zh = (s: string) => s;
const html = (node: React.ReactNode) => renderToStaticMarkup(<LocaleProvider>{node}</LocaleProvider>);

describe("读经插图图注：只有生成图有「恰当 / 不恰当」", () => {
  it("生成图：简介 + 恰当 + 不恰当，没有「纠错」", () => {
    const out = html(<ReadIllustrationCaption zh={zh} report={report} brief="人从水中举手，旁边是空棺" rateable />);
    expect(out).toContain("人从水中举手，旁边是空棺");
    expect(out).toContain("恰当");
    expect(out).toContain("不恰当");
    expect(out).not.toContain("纠错");
  });
  it("实拍、博物馆、考古图（有详细图注）：只有原来的纠错，没有「不恰当」", () => {
    const out = html(<ReadIllustrationCaption zh={zh} report={{ ...report, illustId: "c:megiddo_gate_2156" }} detail={<p>米吉多城门</p>} />);
    expect(out).toContain("纠错");
    expect(out).not.toContain("不恰当");
  });
  it("路线图：简介 + 纠错，不隐藏", () => {
    const out = html(<ReadIllustrationCaption zh={zh} report={{ ...report, illustId: "route:ACT16" }} brief="按经文画出这一章里人物走过的大致路线" />);
    expect(out).toContain("纠错");
    expect(out).not.toContain("不恰当");
  });
});
