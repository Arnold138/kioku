# v1.32 / v1.34 — Ajoute les phrases d'un fichier (phrases_v132.txt par défaut, ou celui donné en argument) à la fin de src/data/sentences.json.
# À lancer depuis la racine, avant blocks.py / build.py / gloss.py. Relancer ne crée pas de doublons.
import json
P = 'src/data/sentences.json'
S = json.load(open(P))
have = {s['jp'] for s in S}
nid = max(s['id'] for s in S) + 1
n = 0
import sys
SRC = sys.argv[1] if len(sys.argv) > 1 else 'scripts/blocks/phrases_v132.txt'
for line in open(SRC):
    if not line.strip() or line.startswith('#'): continue
    lvl, theme, jp, kana, fr, g = line.rstrip('\n').split('|')
    if jp in have: continue
    S.append({'id': nid, 'jp': jp, 'kana': kana, 'fr': fr, 'lvl': lvl, 'theme': theme, 'g': g})
    have.add(jp); nid += 1; n += 1
json.dump(S, open(P, 'w'), ensure_ascii=False, separators=(',', ':'))
print(n, 'phrases ajoutées ;', len(S), 'au total')
