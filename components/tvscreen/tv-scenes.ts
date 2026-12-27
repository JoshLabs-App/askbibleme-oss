/** 电视页要的场景字段：底图和首页用同一张（动效预设的坐标是照它量的），没有才退回视频首帧。 */
export type TvScene = { id: string; title: string; posterSrc?: string; fxPresetId?: string };

type SceneRow = { id: string; title?: string; stillSrc?: string; previewFrameSrc?: string; thumbSrc?: string; fxPresetId?: string };

export function toTvScenes(settings: { videos: readonly SceneRow[]; posterSrc?: string }): TvScene[] {
  return settings.videos.map((v) => ({
    id: v.id,
    title: v.title ?? "",
    posterSrc: v.stillSrc || v.previewFrameSrc || v.thumbSrc || settings.posterSrc || "",
    // 没有配套底图就没法画这个场景的动效，交给慢推
    fxPresetId: v.stillSrc ? v.fxPresetId : undefined,
  }));
}
