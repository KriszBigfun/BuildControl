"""Speaks every line of the game with the CC0 Hungarian Piper voices and packs the clips.

usage: voices.py MODELS_DIR WORK_DIR   (MODELS_DIR holds anna/ berta/ imre/ from the sherpa-onnx "tts-models" release)
A pack is a plain MP3 (clips one after another); voice.json maps a line to [pack, byte offset, byte length, seconds].
"""
import hashlib, json, os, re, subprocess, sys
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__)); GAME = os.path.join(HERE, '..', '..')
MODELS, WORK = sys.argv[1], sys.argv[2]
# voice: model, speech rate, size of the speaker (pitch and timbre together), tone filter
V = {
    'ilona': ('berta', .98, .97, 'treble=g=1.5:f=4500'), 'nora': ('anna', 1.06, .97, 'treble=g=2:f=5000'), 'gergo': ('imre', 1.0, 1.0, 'equalizer=f=2600:t=q:w=1:g=2'),
    'viktor': ('imre', .92, .915, 'bass=g=3:f=160,equalizer=f=3200:t=q:w=1:g=2'), 'feri': ('imre', .86, .955, 'equalizer=f=900:t=q:w=1:g=2,tremolo=f=5.5:d=0.05,treble=g=2:f=4500'),
    'mesel': ('berta', .86, .93, 'bass=g=2:f=180,aecho=0.8:0.75:38|71:0.16|0.10'), 'zsofi': ('anna', 1.05, 1.045, 'bass=g=3:f=200,treble=g=3:f=6000'),
    'bela': ('imre', .92, .925, 'bass=g=3:f=150,treble=g=3:f=4500'), 'volt': ('imre', 1.04, 1.05, 'bass=g=2:f=180,treble=g=4:f=4500'),
    'hir': ('anna', 1.1, .985, 'treble=g=2:f=5500'), 'reklam': ('imre', 1.08, .97, 'bass=g=3:f=170,treble=g=2:f=5000'), 'reklam2': ('berta', 1.08, 1.05, 'treble=g=3:f=5000'),
}
SAY = [(r'\bFM\b', 'efem'), (r'\bJazz\b', 'dzsessz'), (r'\bjazz', 'dzsessz'), (r'\bDJ\b', 'dídzsé'), (r'\bDr\.', 'doktor'), (r'„|”', ''), (r'…', ','), (r'1800 millió', 'ezernyolcszáz millió'), (r'2500 millió', 'kétezer-ötszáz millió')]


def lines():
    """(pack, key, voice, text) of everything that is spoken."""
    out = os.path.join(WORK, 'lines'); os.makedirs(out, exist_ok=True); src = os.path.join(out, 'l.ts')
    open(src, 'w').write("import { SPOKEN, lineKey } from '%s/src/audio/script';\nimport fs from 'node:fs';\nconst story = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));\nconst L = [...story.map(([w, t, s]) => ['tortenet', lineKey(w, t), w, s || t]), ...Object.entries(SPOKEN).flatMap(([p, a]) => a.map(q => [p, q.id, q.v, q.text]))];\nfs.writeFileSync(process.argv[3], JSON.stringify(L));\n" % os.path.abspath(GAME))
    open(out + '/none.mjs', 'w').write('export default {}')
    s = open(os.path.join(GAME, 'src/sim/story.ts')).read(); q = r"'((?:[^'\\]|\\.)*)'"
    story = [[m[0], m[1], ''] for m in re.findall(r"who: '(\w+)', text: " + q, s)] + [[m[0], '*' + m[1], m[1]] for m in re.findall(r"who: '(\w+)', text: `[^`]*`, say: " + q, s)]
    json.dump(story, open(os.path.join(out, 'story.json'), 'w'))
    subprocess.run(['npx', 'vite', 'build', '--ssr', src, '--outDir', out + '/js', '--config', out + '/none.mjs', '--logLevel', 'error'], cwd=GAME, check=True)
    js = [f for f in os.listdir(out + '/js') if f.endswith(('js', 'mjs'))][0]
    subprocess.run(['node', out + '/js/' + js, out + '/story.json', out + '/all.json'], check=True)
    return json.load(open(out + '/all.json'))


TTS = {}
def speak(job):
    import wave
    from piper import PiperVoice, SynthesisConfig
    pack, key, voice, text = job; model, rate, size, tone = V[voice]
    for a, b in SAY: text = re.sub(a, b, text)
    mp3 = os.path.join(WORK, 'clips', hashlib.sha1(repr((V[voice], text)).encode()).hexdigest()[:16] + '.mp3')
    if not os.path.exists(mp3):
        if model not in TTS:
            TTS[model] = PiperVoice.load(os.path.join(MODELS, model, f'hu_HU-{model}-medium.onnx'))
        wav = mp3[:-4] + '.wav'
        with wave.open(wav, 'wb') as w: TTS[model].synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=size / rate, noise_scale=.62, noise_w_scale=.8))
        af = f'asetrate={int(22050 * size)},aresample=22050,highpass=f=70,{tone},acompressor=threshold=-20dB:ratio=3:attack=6:release=120:makeup=2,loudnorm=I=-17:TP=-2:LRA=7,aresample=22050,silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.08,areverse'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-af', af, '-ac', '1', wav + '.2.wav'], check=True)
        subprocess.run(['lame', '--quiet', '--nores', '-t', '-m', 'm', '-b', '48', '--resample', '22.05', wav + '.2.wav', mp3], check=True); os.remove(wav); os.remove(wav + '.2.wav')
    n = os.path.getsize(mp3); return pack, key, mp3, n, round(n / 6000, 2)


if __name__ == '__main__':
    os.makedirs(os.path.join(WORK, 'clips'), exist_ok=True); L = lines(); dst = os.path.join(GAME, 'public', 'audio'); os.makedirs(dst, exist_ok=True); idx, files = {}, {}
    print(len(L), 'lines'); sys.stdout.flush()
    with ProcessPoolExecutor(4) as ex:
        for pack, key, mp3, n, sec in ex.map(speak, L, chunksize=8):
            f = files.setdefault(pack, bytearray()); idx[key] = [pack, len(f), n, sec]; f += open(mp3, 'rb').read()
    for k, b in files.items(): open(os.path.join(dst, f'hang-{k}.mp3'), 'wb').write(b); print(k, len(b) // 1024, 'KB', round(len(b) / 6000), 's')
    json.dump(idx, open(os.path.join(GAME, 'src', 'audio', 'voice.json'), 'w'), separators=(',', ':'))
