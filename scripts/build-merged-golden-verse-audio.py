#!/usr/bin/env python3
"""把首页金句池里「几节合成一条」的朗读合成一个整段音频。

单节音频末尾都念了出处；这里按 scripts/find-golden-verse-cuts.py 找好的时间点剪掉出处，再把几节接起来，声音和单节保持一致。
有一节没有单节音频或找不到剪切点的，整条改用默认配音 edge-tts（中文云扬 / 英文 Emma）重念，免得一条里两种声音。

用法（仓库根目录）：python3 scripts/build-merged-golden-verse-audio.py
输出 public/audio/golden-verses{,-web-en}/PRO-3-5-6-32kbps.mp3（不进库），再用
scripts/upload-golden-verse-audio-r2-fast.mjs 上传。已存在的跳过，要重做先删。
"""
import concurrent.futures, json, pathlib, re, shutil, subprocess, tempfile, time, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = "https://pub-f30fb48025d841f09c37bb9b52df5354.r2.dev/audio"
LANGS = {
    "zh-CN": ("golden-verses", "zh-CN-YunyangNeural", ""),
    "en": ("golden-verses-web-en", "en-US-EmmaMultilingualNeural", " "),
}
ENCODE = ["-ac", "1", "-ar", "24000", "-b:a", "32k"]
VERSE_GAP = 0.35
CUTS = json.loads((ROOT / "data/scripture/golden-verse-audio-cuts.json").read_text())


def run(*cmd):
    return subprocess.run(cmd, check=True, capture_output=True, text=True)


def fetch(subdir, key, out):
    req = urllib.request.Request(f"{BASE}/{subdir}/{key.replace('.', '-')}-32kbps.mp3", headers={"User-Agent": "Mozilla/5.0"})
    for attempt in range(6):
        try:
            out.write_bytes(urllib.request.urlopen(req, timeout=40).read())
            return True
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return False
        except OSError:
            pass
    raise RuntimeError(f"下载失败 {subdir} {key}")


def speak(voice, text, out):
    for attempt in range(6):
        try:
            return run("edge-tts", "--voice", voice, "--text", text, "--write-media", out)
        except subprocess.CalledProcessError:
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"edge-tts 连续失败：{text[:20]}")


def mean_volume(path):
    return float(re.search(r"mean_volume: (-?[0-9.]+)", run("ffmpeg", "-hide_banner", "-i", path, "-af", "volumedetect", "-f", "null", "-").stderr)[1])


def build(job):
    lang, key, lines = job
    subdir, voice, joiner = LANGS[lang]
    first, last = key.split("-")
    book, chapter, a = first.split(".")
    b = last.split(".")[2]
    out = ROOT / "public/audio" / subdir / f"{book}-{chapter}-{a}-{b}-32kbps.mp3"
    if out.exists():
        return None
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        parts = [tmp / f"{v}.mp3" for v in range(int(a), int(b) + 1)]
        cuts = CUTS[lang[:2]]
        if all(f"{book}.{chapter}.{p.stem}" in cuts for p in parts) and all(
            fetch(subdir, f"{book}.{chapter}.{p.stem}", p) for p in parts
        ):
            chains = [
                f"[{i}]atrim=0:{cuts[f'{book}.{chapter}.{p.stem}'] + 0.08:.3f},asetpts=PTS-STARTPTS,apad=pad_dur={VERSE_GAP}[a{i}]"
                for i, p in enumerate(parts)
            ]
            graph = ";".join(chains) + ";" + "".join(f"[a{i}]" for i in range(len(parts))) + f"concat=n={len(parts)}:v=0:a=1"
            run("ffmpeg", "-y", "-v", "error", *[x for p in parts for x in ("-i", str(p))], "-filter_complex", graph, *ENCODE, str(tmp / "out.mp3"))
            shutil.move(tmp / "out.mp3", out)
            return None
        raw = tmp / "tts.mp3"
        speak(voice, joiner.join(lines), str(raw))
        gain = -22.0 - mean_volume(str(raw))
        run("ffmpeg", "-y", "-v", "error", "-i", str(raw), "-af", f"volume={gain:.1f}dB,alimiter=limit=0.95", *ENCODE, str(tmp / "out.mp3"))
        shutil.move(tmp / "out.mp3", out)
        return f"{lang} {key}"


def main():
    jobs = []
    for lang in LANGS:
        pack = ROOT / f"public/data/home-prayer-pools/home-golden-v2/pack-{lang}.json"
        jobs += [(lang, key, text.split("\n")) for key, _, _, text in json.loads(pack.read_text())["verses"] if "-" in key]
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        spoken = [r for r in pool.map(build, jobs) if r]
    print(f"合并条目音频 {len(jobs)} 个就绪，其中本次整条重念 {len(spoken)} 个：{', '.join(spoken)}")


main()
