# v1.33 — Complète le vocabulaire N3 (liste JLPT ouverte de jamsinclair/open-anki-jlpt-decks, licence MIT),
# traduit en français dans n3_part*.txt (format : japonais|kana|nature|français).
# Ajoute seulement à la fin de src/data/words.json : nouveaux numéros, rien de changé pour les anciens mots.
# Ordre d'apprentissage : après tous les anciens mots, les plus fréquents d'abord (wordfreq, si installé).
import glob, json, re
P = 'src/data/words.json'
W = json.load(open(P))
have = {w['jp'] for w in W} | {a for w in W for a in w.get('alt', [])}
try:
    from wordfreq import get_frequency_dict
    F = get_frequency_dict('ja')
except Exception:
    F = {}
rows, seen = [], set()
for f in sorted(glob.glob('scripts/vocab/n3_part*.txt')):
    for line in open(f):
        if not line.strip() or line.startswith('#'): continue
        jp, kana, pos, fr = line.rstrip('\n').split('|')
        assert re.fullmatch(r'[ぁ-ゖァ-ヺー]+', kana), (jp, kana)
        if jp in have or jp in seen: continue
        seen.add(jp); rows.append((jp, kana, pos, fr))
def score(r):
    jp, kana = r[0], r[1]
    f = F.get(jp, 0)
    if len(jp) == 1 and not re.fullmatch(r'[ぁ-ゖァ-ヺー]', jp):
        f *= 0.05  # un kanji seul compte aussi dans les mots composés : on le baisse
    if not f and re.fullmatch(r'[ぁ-ゖァ-ヺー]+', jp):
        f = 2e-5  # expression en kana absente du dictionnaire (できれば…) : plutôt courante
    return f or 1e-6
rows.sort(key=lambda r: -score(r))
nid = max(w['id'] for w in W) + 1
o = max(w['o'] for w in W) + 1
for jp, kana, pos, fr in rows:
    W.append({'id': nid, 'jp': jp, 'kana': kana, 'fr': fr, 'pos': pos, 'lvl': 'N3', 'o': o})
    nid += 1; o += 1
json.dump(W, open(P, 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(rows), 'mots N3 ajoutés ;', len(W), 'au total')
