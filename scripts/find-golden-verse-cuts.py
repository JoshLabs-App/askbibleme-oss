#!/usr/bin/env python3
"""找出单节金句朗读里「正文念完、出处还没开始」的时间点，写进 data/scripture/golden-verse-audio-cuts.json。

只按停顿猜会剪错（末句前的停顿可能比出处前的长，出处内部也有停顿），所以用本机 whisper 的逐字时间
对照经文找正文结尾，再贴到最近的停顿。已有时间点的跳过，要重找先从 json 里删。要 mlx_whisper 和 pypinyin：
  ~/.venv-tts/bin/python scripts/find-golden-verse-cuts.py <音频目录，里面是 zh/PRO.3.5.mp3、en/PRO.3.5.mp3>
"""
import difflib, json, pathlib, re, subprocess, sys
import mlx_whisper
from pypinyin import lazy_pinyin

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data/scripture/golden-verse-audio-cuts.json"
TRANSLATION = {"zh": "cuv-simp", "en": "web-en"}


def units(lang, s):
    if lang == "zh":
        return lazy_pinyin("".join(re.findall(r"[一-鿿]", s)))
    return re.findall(r"[a-z]+", s.lower().replace("’", "").replace("'", ""))


def verse_text(lang, key):
    book, chapter, verse = key.split(".")
    rows = json.loads((ROOT / f"public/scripture/{TRANSLATION[lang]}/{book}.json").read_text())["c"][chapter]
    row = rows[int(verse) - 1]
    text = row["t"] if isinstance(row, dict) else row
    # 诗篇标题和译注录音里都没念，留着会把结尾对偏
    return re.sub(r"^（[^）]*）|〔[^〕]*〕", "", text)


def pauses(path):
    log = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af", "silencedetect=n=-40dB:d=0.15", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    return list(zip([float(x) for x in re.findall(r"silence_start: ([0-9.]+)", log)],
                    [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", log)]))


def find(lang, path):
    want = units(lang, verse_text(lang, path.stem))
    heard, ends, starts = [], [], []
    r = mlx_whisper.transcribe(str(path), path_or_hf_repo="mlx-community/whisper-large-v3-turbo",
                               language=lang, word_timestamps=True, condition_on_previous_text=False)
    for seg in r["segments"]:
        for w in seg["words"]:
            for u in units(lang, w["word"]):
                heard.append(u); starts.append(w["start"]); ends.append(w["end"])
    if not heard:
        return None, 0
    score = lambda k: difflib.SequenceMatcher(None, want, heard[:k], autojunk=False).ratio()
    k = max(range(max(1, len(want) - 10), len(heard) + 1), key=lambda k: (score(k), -k), default=len(heard))
    t = ends[k - 1]
    nxt = starts[k] if k < len(heard) else t
    near = [p for p in pauses(str(path)) if p[0] <= nxt + 0.4 and p[1] >= t - 0.4 and p[0] > 0.5]
    if not near:
        return None, score(k)
    # 正文结尾和出处开头之间的那段；有几段时取最长的
    return round(max(near, key=lambda p: p[1] - p[0])[0], 2), score(k)


def main():
    src = pathlib.Path(sys.argv[1])
    cuts = json.loads(OUT.read_text()) if OUT.exists() else {}
    for lang in TRANSLATION:
        cuts.setdefault(lang, {})
        for path in sorted((src / lang).glob("*.mp3")):
            if path.stem in cuts[lang]:
                continue
            cut, ratio = find(lang, path)
            if cut is None or ratio < 0.8:
                print("要人工核对", lang, path.stem, cut, round(ratio, 2))
            if cut is not None:
                cuts[lang][path.stem] = cut
    OUT.write_text("{\n" + ",\n".join(f"{json.dumps(l)}: {json.dumps(c)}" for l, c in cuts.items()) + "\n}\n")
    print({l: len(c) for l, c in cuts.items()})


main()
