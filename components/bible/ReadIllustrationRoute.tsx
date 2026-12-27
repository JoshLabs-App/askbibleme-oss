"use client";

import { useState } from "react";
import { ReadIllustrationKindTag } from "@/components/bible/ReadIllustration";
import { ReadIllustrationCaption } from "@/components/bible/ReadIllustrationCaption";
import { resolveKandaoTarget } from "@/lib/read/kandao-index";
import { useRouteCoast, type ReadIllustrationChapterRoute, type ReadIllustrationCoastLine } from "@/lib/read/read-illustrations";

type Text = (s: string) => string;

const W = 320;

/** 图框里的海岸线拼成一条 path：先按外框筛，再把挤在一个像素内的点并掉，远景也只有几百个点 */
function coastPath(coast: ReadIllustrationCoastLine[], river: boolean, view: [number, number, number, number], x: (lon: number) => number, y: (lat: number) => number): string {
  let d = "";
  for (const line of coast) {
    if (Boolean(line.river) !== river) continue;
    if (line.box[2] < view[0] || line.box[0] > view[2] || line.box[3] < view[1] || line.box[1] > view[3]) continue;
    let lastX = NaN;
    let lastY = NaN;
    let open = false;
    const last = line.pts.length - 1;
    line.pts.forEach((p, i) => {
      const px = x(p[0]);
      const py = y(p[1]);
      /* 离图框很远的点直接断开，不把整条地中海岸线都写进去 */
      if (px < -W / 4 || px > W * 1.25 || py < -W / 4 || py > W * 1.25) {
        open = false;
        return;
      }
      if (open && i !== last && Math.abs(px - lastX) < 1 && Math.abs(py - lastY) < 1) return;
      d += `${open ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`;
      open = true;
      lastX = px;
      lastY = py;
    });
  }
  return d;
}

/** 路线示意：走向和地名，底下一层很淡的海岸线帮人认方位（不是地图底图，没有国界）。海路用虚线 */
function RouteSvg({ route, zh, tall }: { route: ReadIllustrationChapterRoute; zh: Text; tall?: boolean }) {
  const coast = useRouteCoast(true);
  const pts = route.legs.flatMap((l) => l.pts);
  let minLon = Math.min(...pts.map((p) => p[0]));
  let maxLon = Math.max(...pts.map((p) => p[0]));
  let minLat = Math.min(...pts.map((p) => p[1]));
  let maxLat = Math.max(...pts.map((p) => p[1]));
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  /* 四周留白；太扁太窄的补到固定比例，短途也不至于放得过大 */
  const ratio = tall ? 0.7 : 0.5;
  let w = Math.max((maxLon - minLon) * k, 0.25) * 1.5;
  let h = Math.max(maxLat - minLat, 0.25) * 1.5;
  if (h < w * ratio) h = w * ratio;
  else w = h / ratio;
  const midLon = (minLon + maxLon) / 2;
  const midLat = (minLat + maxLat) / 2;
  /* 图框里一点海岸都没有时（内陆短途）把镜头拉远一点，让最近的海岸或湖进来；路线缩得太小就不拉 */
  const spanPx = (Math.max((maxLon - minLon) * k, maxLat - minLat, 0.0001) / Math.max(w, h / ratio)) * W;
  const inFrame = (zoom: number) =>
    Boolean(coast?.some((line) => {
      if (line.river) return false;
      const hw = ((w / k) * zoom * 0.46);
      const hh = h * zoom * 0.46;
      if (line.box[2] < midLon - hw || line.box[0] > midLon + hw || line.box[3] < midLat - hh || line.box[1] > midLat + hh) return false;
      return line.pts.some((p) => Math.abs(p[0] - midLon) < hw && Math.abs(p[1] - midLat) < hh);
    }));
  if (coast && !inFrame(1)) {
    const zoom = [1.5, 2, 2.5, 3, 3.5].find((z) => spanPx / z >= 40 && inFrame(z));
    if (zoom) {
      w *= zoom;
      h *= zoom;
    }
  }
  minLon = midLon - w / k / 2;
  maxLon = midLon + w / k / 2;
  minLat = midLat - h / 2;
  maxLat = midLat + h / 2;
  const H = Math.round(W * ratio);
  const x = (lon: number) => ((lon - minLon) / (maxLon - minLon)) * W;
  const y = (lat: number) => ((maxLat - lat) / (maxLat - minLat)) * H;
  const coastD = coast ? coastPath(coast, false, [minLon, minLat, maxLon, maxLat], x, y) : "";
  const riverD = coast ? coastPath(coast, true, [minLon, minLat, maxLon, maxLat], x, y) : "";
  const ends = new Set(route.legs.flatMap((l) => [l.from, l.to]));
  const named = [...ends].map((id) => ({ id, place: route.places[id] })).filter((e) => e.place);
  /* 陪衬地点：图框里离路线中心最近的几个，帮人认方位 */
  const usedNames = new Set(named.map((e) => e.place![0]));
  const others = Object.entries(route.places)
    .filter(([id, p]) => !ends.has(id) && p[1] > minLon && p[1] < maxLon && p[2] > minLat && p[2] < maxLat)
    .filter(([, p]) => !named.some((e) => Math.hypot(x(e.place![1]) - x(p[1]), y(e.place![2]) - y(p[2])) < 26))
    .sort((a, b) => Math.hypot(a[1][1] - midLon, a[1][2] - midLat) - Math.hypot(b[1][1] - midLon, b[1][2] - midLat))
    /* 同一个地名在数据里可能有几个 id（如两个「大马士革」）：只留离路线最近的那个，和起止地名重名的也不要 */
    .filter(([, p]) => (usedNames.has(p[0]) ? false : Boolean(usedNames.add(p[0]))))
    .slice(0, tall ? 8 : 5);
  /* 标签不叠字：起止地名先排（上、下、左各试一次），陪衬地名排不下就不写 */
  const boxes: [number, number, number, number][] = [];
  const fits = (b: [number, number, number, number]) =>
    b[0] >= 0 && b[2] <= W && b[1] >= 0 && b[3] <= H && !boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  const put = (text: string, px: number, py: number, size: number, strict: boolean) => {
    const tw = text.length * size * 1.02;
    const tries: [number, number, "start" | "end"][] = [
      [px + 5, py - 5, "start"],
      [px + 5, py + size + 3, "start"],
      [px - 5, py - 5, "end"],
      [px - 5, py + size + 3, "end"],
    ];
    for (const [tx, ty, anchor] of tries) {
      const b: [number, number, number, number] = anchor === "start" ? [tx, ty - size, tx + tw, ty + 2] : [tx - tw, ty - size, tx, ty + 2];
      if (fits(b)) {
        boxes.push(b);
        return { x: tx, y: ty, textAnchor: anchor };
      }
    }
    return strict ? null : { x: tries[0]![0], y: tries[0]![1], textAnchor: "start" as const };
  };
  const namedLabels = named.map(({ id, place }) => ({ id, text: zh(place![0]), at: put(zh(place![0]), x(place![1]), y(place![2]), 10, false)! }));
  const otherLabels = others.map(([id, p]) => ({ id, p, text: zh(p[0]), at: put(zh(p[0]), x(p[1]), y(p[2]), 8.5, true) }));
  return (
    <svg className="read-illust-route-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={zh("路线示意")}>
      {riverD ? <path className="read-illust-route-coast read-illust-route-coast--river" d={riverD} /> : null}
      {coastD ? <path className="read-illust-route-coast" d={coastD} /> : null}
      {otherLabels.map(({ id, p, text, at }) =>
        at ? (
          <g key={id} className="read-illust-route-other">
            <circle cx={x(p[1])} cy={y(p[2])} r={1.6} />
            <text {...at}>{text}</text>
          </g>
        ) : null,
      )}
      {route.legs.map((leg, i) => (
        <polyline
          key={i}
          className={leg.sea ? "read-illust-route-line read-illust-route-line--sea" : "read-illust-route-line"}
          points={leg.pts.map((p) => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(" ")}
        />
      ))}
      {route.legs.map((leg, i) => {
        const end = leg.pts[leg.pts.length - 1]!;
        return <circle key={i} className="read-illust-route-end" cx={x(end[0])} cy={y(end[1])} r={3} />;
      })}
      {route.legs[0] ? <circle className="read-illust-route-start" cx={x(route.legs[0].pts[0]![0])} cy={y(route.legs[0].pts[0]![1])} r={3} /> : null}
      {namedLabels.map(({ id, text, at }) => (
        <text key={id} className="read-illust-route-name" {...at}>
          {text}
        </text>
      ))}
    </svg>
  );
}

const DEBATED = "路线有不同说法，这里画的是其中一种";
const MAP_TITLE = "在地图上看这条路线";

/** 全屏地图层的内容：「看到」地图按这一章的路线取景。卡片打开才渲染，所以点了才加载 */
export function ReadRouteMapBody({ shot, zh }: { shot: NonNullable<ReadIllustrationChapterRoute["shot"]>; zh: Text }) {
  return <iframe className="read-illust-sheet-map read-illust-sheet-map--full" src={shot.map} title={zh(MAP_TITLE)} allow="fullscreen" />;
}
export const READ_ROUTE_MAP_TITLE = MAP_TITLE;

/** 段间的路线图 + 共用图注。有「看到」地图图的章用那张图（读到才取，先按 8:5 占位），点图开全屏地图；
    没有那张图或取不到时退回自绘小图，点开看每一段 */
export function ReadRoutePlate({ route, zh, onOpen }: { route: ReadIllustrationChapterRoute; zh: Text; onOpen: (map: boolean) => void }) {
  const [failedSrc, setFailedSrc] = useState("");
  const shot = route.shot && failedSrc !== route.shot.src720 ? route.shot : null;
  return (
    <figure className="read-illust-plate read-illust-route">
      <button type="button" className="read-illust-plate-btn" onClick={() => onOpen(Boolean(shot))} aria-label={zh(shot ? MAP_TITLE : "本章行程")}>
        {shot ? (
          <picture>
            <source media="(min-width: 700px)" srcSet={shot.src1440} />
            <img
              className="read-illust-route-shot"
              src={shot.src720}
              width={720}
              height={450}
              alt={zh("路线示意")}
              loading="lazy"
              decoding="async"
              onError={() => setFailedSrc(shot.src720)}
            />
          </picture>
        ) : (
          <RouteSvg route={route} zh={zh} />
        )}
      </button>
      <ReadIllustrationCaption
        zh={zh}
        brief="按经文画出这一章里人物走过的大致路线"
        report={{
          bookId: route.book,
          chapter: route.chapter,
          illustId: `route:${route.book}${route.chapter}`,
          illustImg: shot?.src720 ?? "",
          illustTitle: "路线图",
        }}
      />
    </figure>
  );
}

/** 路线卡片的内容（放在共用卡片 ReadIllustrationSheet 里）：大一点的示意图、每一段讲了什么、在地图上看 */
export function ReadRouteSheetBody({ route, zh }: { route: ReadIllustrationChapterRoute; zh: Text }) {
  const [mapOpen, setMapOpen] = useState(false);
  return (
    <>
      <RouteSvg route={route} zh={zh} tall />
      <p className="read-illust-cap">
        <ReadIllustrationKindTag kind="route" zh={zh} />
        <span>{zh("只表示大致走向，不是精确测绘；虚线是海路")}</span>
      </p>
      <ul className="read-illust-sheet-events">
        {route.legs.map((leg, i) => (
          <li key={i}>
            <span className="read-illust-sheet-ref">{zh(leg.ref)}</span>
            <span>{zh(leg.note)}</span>
            {leg.debated ? <span className="read-illust-sheet-debated">{`（${zh(DEBATED)}）`}</span> : null}
          </li>
        ))}
      </ul>
      {mapOpen ? (
        <iframe
          className="read-illust-sheet-map"
          src={route.shot?.map ?? resolveKandaoTarget(route.book, route.chapter, "zh-CN", "askbible-read-route").embedUrl}
          title={zh("在地图上看完整路线")}
          allow="fullscreen"
        />
      ) : (
        <button type="button" className="read-illust-sheet-more read-illust-sheet-mapbtn" onClick={() => setMapOpen(true)}>
          {zh("在地图上看完整路线")}
        </button>
      )}
    </>
  );
}
