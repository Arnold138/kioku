"""v1.28 — Enregistre le japonais (mots, phrases, blocs) avec VOICEVOX, voix « 玄野武宏 » (Kurono Takehiro), style normal,
lue posément (choisie par Arnold). Crédit obligatoire : « VOICEVOX:玄野武宏 ».

Usage : python3 scripts/voix/ja.py <dossier_voicevox> [--check]
  <dossier_voicevox> contient : 4.vvm, open_jtalk_dic_utf_8-1.11/, voicevox_onnxruntime-linux-x64-1.17.3/
Fichiers : public/ja2/<clé>.m4a, clé = frKey(kana || jp) (comme l'app appelle speak()).
On fait lire l'écriture japonaise (meilleure intonation, particules justes) ; si la lecture trouvée
ne correspond pas aux kana de la carte, on fait lire les kana (lecture sûre).
"""
import json, os, re, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(__file__))
from fr import key  # même clé que l'app

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
OUT = os.path.join(ROOT, 'public', 'ja2')
STYLE = 11  # 玄野武宏 ノーマル (v1.28 : plus naturel, choisi par Arnold)
MODEL = '4.vvm'
SPEED = 0.85  # posé, articulé
INTONATION = 1.15
PAUSE = 1.6  # virgules un peu plus marquées

H2K = {chr(c): chr(c + 0x60) for c in range(0x3041, 0x3097)}
def kata(s): return ''.join(H2K.get(ch, ch) for ch in s)

ROWS = {'ア': 'アカガサザタダナハバパマヤャラワァ', 'イ': 'イキギシジチヂニヒビピミリィ', 'ウ': 'ウクグスズツヅヌフブプムユュルゥ',
        'エ': 'エケゲセゼテデネヘベペメレェ', 'オ': 'オコゴソゾトドノホボポモヨョロヲォ'}
VOWEL = {ch: v for v, chars in ROWS.items() for ch in chars}

def norm(k):
    """Lecture comparable : katakana, sans ponctuation ; voyelles longues (ー, おう, えい) et particules ramenées pareil."""
    k = kata(re.sub(r'[\s、。！？!?「」『』・,.〜~]', '', k))
    out = []
    for ch in k:
        prev = out[-1] if out else ''
        if ch == 'ー' and prev in VOWEL: ch = VOWEL[prev]
        elif ch == 'ウ' and VOWEL.get(prev) == 'オ': ch = 'オ'
        elif ch == 'イ' and VOWEL.get(prev) == 'エ': ch = 'エ'
        out.append(ch)
    k = ''.join(out)
    return k.replace('ハ', 'ワ').replace('ヘ', 'エ').replace('ヲ', 'オ').replace('ヅ', 'ズ').replace('ヂ', 'ジ')

def items():
    d = lambda f: json.load(open(os.path.join(ROOT, 'src', 'data', f)))
    out = {}
    for w in d('words.json'):
        out[(w['kana'] or w['jp']).strip()] = (w['jp'], w['kana'] or w['jp'])
    for s in d('sentences.json'):
        out[(s.get('kana') or s['jp']).strip()] = (s['jp'], s.get('kana') or s['jp'])
    for c in d('chunks.json'):
        out[c['kana'].strip()] = (c['jp'], c['kana'])
    # v1.26 : aussi les morceaux qu'on peut toucher pour les entendre (blocs des phrases, variantes, mots des phrases)
    for sb in d('blocks.json').values():
        for b in sb['b']:
            out.setdefault(b[1].strip(), (b[0], b[1]))
        v = sb.get('v')
        if v:
            out.setdefault(v['kana'].strip(), (v['jp'], v['kana']))
    for words in d('gloss.json').values():
        for w in words:
            if w[1].strip():
                out.setdefault(w[1].strip(), (w[0], w[1]))
    out.pop('', None)
    return out

def till():
    """v1.60 : « À la caisse » (caisse.py), dit à vitesse normale, comme un employé."""
    return {x[4]: (x[3], x[4]) for x in json.load(open(os.path.join(ROOT, 'src', 'data', 'caisse.json')))}

def street():
    """v1.64 : « Le vrai parlé » (parle.json) : la version de la rue, puis celle des livres. Les crochets ne servent qu'à l'écran."""
    plain = lambda k: re.sub(r'[\[\]]', '', k)
    d = json.load(open(os.path.join(ROOT, 'src', 'data', 'parle.json')))
    return {plain(x[i + 1]): (x[i], plain(x[i + 1])) for x in d for i in (1, 3)}

def order():
    """v1.65 : « La commande » (commande.json) : le serveur répète chaque plat avec son compteur, de 1 à 6. Même texte que clipOf() dans src/lib/order.ts."""
    d = json.load(open(os.path.join(ROOT, 'src', 'data', 'commande.json')))
    unit = {'hai': '杯', 'hon': '本', 'mai': '枚', 'tsu': 'つ'}
    out = {k: (jp, k) for jp, k in d['serveur']}
    for _, c, jp, kana, _ in d['plats']:
        for n in range(6):
            out[f"{kana}、{d['lectures'][c][n]}。"] = (f"{jp}、{'一二三四五六'[n]}{unit[c]}。", f"{kana}、{d['lectures'][c][n]}。")
    return out

def station():
    """v1.66 : « Les annonces » (annonces.json), la version claire. Celle de la gare est faite après, par hall()."""
    return {x[3]: (x[2], x[3]) for x in json.load(open(os.path.join(ROOT, 'src', 'data', 'annonces.json')))}

def signs():
    """v1.68 : « Les panneaux » (panneaux.json)."""
    return {x[4]: (x[3], x[4]) for x in json.load(open(os.path.join(ROOT, 'src', 'data', 'panneaux.json')))}

def moves():
    """v1.70 : « Les mots qui bougent » (bougent.json), la phrase entière."""
    return {x[4]: (x[3], x[4]) for x in json.load(open(os.path.join(ROOT, 'src', 'data', 'bougent.json')))}

def whom():
    """v1.70 : « À qui tu parles ? » (aqui.json), à vitesse normale."""
    return {k: (jp, k) for x in json.load(open(os.path.join(ROOT, 'src', 'data', 'aqui.json'))) for jp, k in x[1:]}

def twins():
    """v1.71 : « Les verbes jumeaux » (jumeaux.json). Même texte que twinLine() dans src/lib/twins.ts."""
    d = json.load(open(os.path.join(ROOT, 'src', 'data', 'jumeaux.json')))
    return {f'{n[1]}{p}{v[1]}。': (f'{n[0]}{p}{v[0]}。', f'{n[1]}{p}{v[1]}。') for _, _, n, a, b in d for p, v in (('が', a), ('を', b))}

def hall():
    """v1.66 : la version de la gare (clé : texte + ♪) : un petit carillon à nous, puis la voix dans un haut-parleur, avec l'écho et le bruit du quai."""
    chime = "aevalsrc='0.22*(sin(2*PI*659*t)*exp(-4*t)+gte(t,0.3)*sin(2*PI*784*t)*exp(-4*max(0,t-0.3))+gte(t,0.6)*sin(2*PI*523*t)*exp(-3*max(0,t-0.6)))':d=1.4:s=24000"
    for k in station():
        src, out = (os.path.join(OUT, key(x) + '.m4a') for x in (k, k + '♪'))
        if os.path.exists(out): continue
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', chime, '-i', src, '-f', 'lavfi', '-i', 'anoisesrc=c=brown:a=0.05:r=24000:d=30:seed=7',
                        '-filter_complex', '[1]aresample=24000,highpass=f=350,lowpass=f=3600,aecho=0.8:0.7:70|140:0.26|0.15,volume=1.4,apad=pad_dur=0.3[v];[0][v]concat=n=2:v=0:a=1[x];[x][2]amix=2:duration=first:normalize=0,alimiter=limit=0.95',
                        '-ac', '1', '-c:a', 'aac', '-b:a', '48k', out], check=True)

def main():
    base = sys.argv[1]
    check = '--check' in sys.argv
    from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile
    ort = Onnxruntime.load_once(filename=os.path.join(base, 'voicevox_onnxruntime-linux-x64-1.17.3/lib/libvoicevox_onnxruntime.so.1.17.3'))
    syn = Synthesizer(ort, OpenJtalk(os.path.join(base, 'open_jtalk_dic_utf_8-1.11')))
    with VoiceModelFile.open(os.path.join(base, MODEL)) as m:
        syn.load_voice_model(m)
    os.makedirs(OUT, exist_ok=True)
    fast = {**{k: 1.0 for k in {**till(), **order(), **station(), **whom()}}, **{k: 1.1 for k in street()}}  # vitesse de ce qui n'est pas lu posément
    todo = {**twins(), **whom(), **moves(), **signs(), **items(), **till(), **street(), **order(), **station()}
    mism = []
    skipped = []
    n = 0
    with tempfile.TemporaryDirectory() as tmp:
        for k, (jp, kana) in todo.items():
            out = os.path.join(OUT, key(k) + '.m4a')
            if os.path.exists(out) and not check:
                continue
            try:
                q = syn.create_audio_query(jp, STYLE)
                heard = ''.join(m.text for ap in q.accent_phrases for m in ap.moras)
                if norm(heard) != norm(kana):
                    mism.append((jp, kana, heard))
                    q = syn.create_audio_query(re.sub(r'\s+', '', kana), STYLE)
            except Exception:
                # texte illisible pour la voix (symbole seul…) : l'app prendra la voix de l'appareil
                skipped.append(k)
                continue
            if check:
                continue
            q.speed_scale = fast.get(k, SPEED)
            q.intonation_scale = INTONATION
            q.pre_phoneme_length = 0.15
            q.post_phoneme_length = 0.2
            for ap in q.accent_phrases:
                pm = ap.pause_mora
                if pm is None: continue
                if isinstance(pm, dict): pm['vowel_length'] = max(0.35, pm['vowel_length'] * PAUSE)
                else: pm.vowel_length = max(0.35, pm.vowel_length * PAUSE)
            wav = os.path.join(tmp, 'a.wav')
            open(wav, 'wb').write(syn.synthesis(q, STYLE))
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-ac', '1', '-c:a', 'aac', '-b:a', '64k', out], check=True)
            n += 1
            if n % 200 == 0:
                print(n, flush=True)
    if not check: hall()
    print(len(todo), 'textes ;', len(mism), 'lus depuis les kana ;', len(skipped), 'impossibles :', skipped[:20])
    json.dump(mism, open(os.path.join(tempfile.gettempdir(), 'ja-mismatch.json'), 'w'), ensure_ascii=False, indent=0)

if __name__ == '__main__':
    main()
