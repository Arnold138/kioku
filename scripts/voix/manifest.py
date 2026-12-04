"""v1.27 — Liste des sons enregistrés (public/ja2/index.json, public/fr/index.json).
L'app s'en sert pour tout télécharger d'avance (écoute sans réseau) et pour savoir quels textes ont la voix enregistrée.
v1.28 : la voix japonaise (Kurono) est dans public/ja2.
Usage : python3 scripts/voix/manifest.py  (à relancer après ja.py / fr.py)
"""
import json, os
ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'public')
for lang in ('ja2', 'fr'):
    d = os.path.join(ROOT, lang)
    keys = sorted(f[:-4] for f in os.listdir(d) if f.endswith('.m4a'))
    json.dump(keys, open(os.path.join(d, 'index.json'), 'w'), separators=(',', ':'))
    print(lang, len(keys))
