#!/usr/bin/env python3
"""金句中文重配：VoxCPM2 克隆 zm_yunjian 参考音 + atempo 0.88（同 data/tts/golden-verse-voice/config.json）。
用法: gen_zh.py <jobs.json> <outdir>   jobs: [{"out":"MAT-8-3","parts":["正文",...],"ref":"马太福音八章三节。"|""}]
"""
import json,sys,subprocess,pathlib,tempfile,os
import numpy as np, soundfile as sf
R='/Users/joshua/orca/workspaces/01AskBible/cory/'
cfg=json.load(open(R+'data/tts/golden-verse-voice/config.json'))
jobs=json.load(open(sys.argv[1])); out=pathlib.Path(sys.argv[2]); out.mkdir(parents=True,exist_ok=True)
from voxcpm import VoxCPM
m=VoxCPM.from_pretrained('openbmb/VoxCPM2',load_denoiser=False)
sr=m.tts_model.sample_rate
CONTROL='('+cfg['control']+')'
def say(t):
    w=m.generate(text=CONTROL+t,reference_wav_path=R+cfg['reference_wav'],cfg_value=cfg['cfg_value'],inference_timesteps=cfg['inference_timesteps'])
    return np.asarray(w,dtype=np.float32)
for j in jobs:
    f=out/(j['out']+'-32kbps.mp3')
    if f.exists(): continue
    segs=[]
    for i,p in enumerate(j['parts']):
        segs.append(say(p+('。' if not p.endswith(('。','！','？','”','」')) else '')+(j['ref'] if (j['ref'] and i==len(j['parts'])-1) else '')))
    gap=np.zeros(int(sr*0.35),dtype=np.float32)
    wav=np.concatenate([x for s in segs for x in (s,gap)][:-1])
    with tempfile.TemporaryDirectory() as t:
        raw=t+'/r.wav'; sf.write(raw,wav,sr)
        subprocess.run(['ffmpeg','-y','-v','error','-i',raw,'-af','atempo=%s'%cfg['post_atempo'],'-ac','1','-ar','24000','-b:a','32k',str(f)],check=True)
    print('ok',j['out'],flush=True)
