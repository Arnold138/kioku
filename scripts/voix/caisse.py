"""v1.60 — « À la caisse » : les prix, heures, dates et quais à reconnaître à l'oreille.
Écrit src/data/caisse.json : [genre, niveau, ce qu'il faut taper, phrase japonaise, lecture en kana].
« Ce qu'il faut taper » : # pour un prix (3860), h:mm pour une heure, m/j pour une date, le numéro pour un quai,
h:mm|q pour une heure et un quai.
Ensuite : ja.py (voix ; il vérifie que la lecture entendue est bien celle écrite ici), puis manifest.py.
Usage : python3 scripts/voix/caisse.py
"""
import json, os, random

K = '〇一二三四五六七八九'
def kanji(n):
    out = ''
    for u, s in ((10000, '万'), (1000, '千'), (100, '百'), (10, '十')):
        d, n = divmod(n, u)
        if d: out += (K[d] if d > 1 or u == 10000 else '') + s
    return out + (K[n] if n else '')

D = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう']
HUND = {3: 'さんびゃく', 6: 'ろっぴゃく', 8: 'はっぴゃく', 1: 'ひゃく'}
THOU = {3: 'さんぜん', 8: 'はっせん', 1: 'せん'}
def kana(n):
    out = ''
    d, n = divmod(n, 10000)
    if d: out += D[d] + 'まん'
    d, n = divmod(n, 1000)
    if d: out += THOU.get(d, D[d] + 'せん')
    d, n = divmod(n, 100)
    if d: out += HUND.get(d, D[d] + 'ひゃく')
    d, n = divmod(n, 10)
    if d: out += (D[d] if d > 1 else '') + 'じゅう'
    return out + D[n]

HOUR = ['', 'いち', 'に', 'さん', 'よ', 'ご', 'ろく', 'しち', 'はち', 'く', 'じゅう', 'じゅういち', 'じゅうに']
def minute(m):
    t, u = divmod(m, 10)
    tens = '' if not t else ('' if t == 1 else D[t]) + 'じゅう'
    if u == 0: return tens[:-3] + 'じゅっぷん'
    return tens + {1: 'いっぷん', 3: 'さんぷん', 4: 'よんぷん', 6: 'ろっぷん', 8: 'はっぷん'}.get(u, D[u] + 'ふん')
DAY = {1: 'ついたち', 2: 'ふつか', 3: 'みっか', 4: 'よっか', 5: 'いつか', 6: 'むいか', 7: 'なのか', 8: 'ようか', 9: 'ここのか', 10: 'とおか',
       14: 'じゅうよっか', 20: 'はつか', 24: 'にじゅうよっか'}
def day(d):
    if d in DAY: return DAY[d]
    t, u = divmod(d, 10)
    return ('' if t == 1 else D[t]) + 'じゅう' + {7: 'しち', 9: 'く'}.get(u, D[u]) + 'にち'
MONTH = ['', 'いち', 'に', 'さん', 'し', 'ご', 'ろく', 'しち', 'はち', 'く', 'じゅう', 'じゅういち', 'じゅうに']

def main():
    r = random.Random(60)
    out = []
    add = lambda *x: out.append(list(x))
    # prix : trois, quatre puis cinq chiffres
    say = [('{}円です。', '{}えん です'), ('{}円になります。', '{}えん に なります'), ('お会計は{}円です。', 'おかいけい は {}えん です')]
    tricky = {1: [300, 330, 600, 680, 800, 860], 2: [3300, 3860, 8600, 8380, 1600, 6800, 3080, 8800], 3: [13600, 18600, 33000, 86800]}
    pools = {1: range(110, 1000, 10), 2: range(1010, 10000, 10), 3: range(10100, 99000, 100)}
    for lvl, n in ((1, 30), (2, 35), (3, 30)):
        t = tricky[lvl]
        for i, p in enumerate(sorted(t + r.sample([x for x in pools[lvl] if x not in t], n - len(t)))):
            a, b = say[i % 3]
            add('prix', lvl, str(p), a.format(kanji(p)), b.format(kana(p)))
    # heures : pile et demie, de 5 en 5, puis toutes les minutes
    for h in range(1, 13):
        add('heure', 1, f'{h}:00', f'{kanji(h)}時です。', f'{HOUR[h]}じ です')
        add('heure', 1, f'{h}:30', f'{kanji(h)}時半です。', f'{HOUR[h]}じはん です')
    five = [(h, m) for h in range(1, 13) for m in range(5, 60, 5) if m != 30]
    every = [(h, m) for h in range(1, 13) for m in range(1, 60) if m % 5]
    for i, (h, m) in enumerate(sorted(r.sample(five, 30))):
        add('heure', 2, f'{h}:{m:02}', f'{kanji(h)}時{kanji(m)}分です。', f'{HOUR[h]}じ {minute(m)} です')
    for i, (h, m) in enumerate(sorted(r.sample(every, 30))):
        add('heure', 3, f'{h}:{m:02}', f'電車は{kanji(h)}時{kanji(m)}分に出ます。', f'でんしゃ は {HOUR[h]}じ {minute(m)} に でます')
    # dates : les premiers jours du mois (les plus pièges), puis tout, puis dans une phrase
    first = [(m, d) for m in range(1, 13) for d in range(1, 11)]
    rest = [(m, d) for m in range(1, 13) for d in range(11, 29)]
    for lvl, pool, n, a, b in ((1, first, 30, '{}月{}日です。', '{}がつ {} です'), (2, rest, 30, '{}月{}日です。', '{}がつ {} です'),
                               (3, [x for x in first + rest], 30, '予約は{}月{}日です。', 'よやく は {}がつ {} です')):
        for m, d in sorted(r.sample(pool, n)):
            add('date', lvl, f'{m}/{d}', a.format(kanji(m), kanji(d)), b.format(MONTH[m], day(d)))
    # quais : 1 à 10, 11 à 23, puis l'heure et le quai ensemble
    for n in range(1, 24):
        if n <= 10: add('quai', 1, str(n), f'{kanji(n)}番線です。', f'{kana(n)}ばんせん です')
        else: add('quai', 2, str(n), f'{kanji(n)}番線から出ます。', f'{kana(n)}ばんせん から でます')
    for h, m in sorted(r.sample(five, 25)):
        n = r.randint(1, 23)
        add('quai', 3, f'{h}:{m:02}|{n}', f'{kanji(h)}時{kanji(m)}分、{kanji(n)}番線です。', f'{HOUR[h]}じ {minute(m)}、 {kana(n)}ばんせん です')
    f = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'data', 'caisse.json')
    with open(f, 'w') as o:
        o.write('[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in out) + '\n]\n')
    print(len(out), 'phrases')

if __name__ == '__main__':
    main()
