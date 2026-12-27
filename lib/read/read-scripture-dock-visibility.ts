/** 章页与地图页常驻；其它读经子页仅在朗读中/准备中显示。对齐 App 统一播放坞规则。 */
export function shouldShowReadScriptureAudioDock(opts: {
  readChapterAudioAvailable: boolean;
  onChapterPage: boolean;
  onMapPage?: boolean;
  playing: boolean;
  scripturePreparing: boolean;
}): boolean {
  // 章页、地图页常驻：译本没有朗读时也出，由坞顶一行说明并给一键换译本（以前直接不出，看着像坏了）
  if (opts.onChapterPage || opts.onMapPage) return true;
  if (!opts.readChapterAudioAvailable) return false;
  return opts.playing || opts.scripturePreparing;
}
