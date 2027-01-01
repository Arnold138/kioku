import { beforeAll, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import pkg from '../../package.json'
import gloss from '../data/gloss.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { glossLoaded } from '../lib/gloss'
import { compare, localReading, quoted, romajiOf } from '../lib/kaiwa/yomi'
import { katakanaToHiragana } from '../lib/romaji'
import { sceneById } from '../lib/kaiwa/scenes'
import { newThread, type MessageSession, type Msg } from '../lib/kaiwa/messages'

vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (x: unknown) => x }))
vi.stubGlobal('document', { body: {} })
import { FaultSheet, Messages } from '../components/KaiwaMessages'
import { loadPrefs } from '../components/Kaiwa'

beforeAll(() => glossLoaded)
// sa phrase du 01/01/2027, telle que la dictée l'a écrite, et sa correction
const SAID = 'きょうはろくじにおきました そして あさごはんははじじにをたべました'
const GOOD = '今日は六時に起きました。そして、朝ごはんは八時に食べました。'
const WHY = "Tu as mis deux particules à la suite 「にを」. Avec une heure, il faut に. Astuce : に se met après l'heure."

describe('v1.79 — version et sauvegarde', () => {
  it('même version partout, copie de sécurité avant la mise à jour', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.79'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP79) ?? safeGet(LS_BACKUP78)')
    expect(storeSrc).toContain('!safeGet(LS_BACKUP79)) safeSet(LS_BACKUP79, raw)')
  })
  it('une ancienne sauvegarde passe telle quelle, et la fusion entre deux appareils ne perd rien', () => {
    const a = sanitize({ ...emptyState(), cards: { a: { s: 'review', t: 5 } } })
    const b = sanitize({ ...emptyState(), cards: { b: { s: 'review', t: 9 } } })
    expect(Object.keys(a).sort()).toEqual(Object.keys(emptyState()).sort())
    expect(Object.keys(mergeStates(a, b).cards).sort()).toEqual(Object.keys({ ...a.cards, ...b.cards }).sort())
  })
})

describe('v1.79 — un rōmaji lisible', () => {
  it('les phrases de sa capture : des espaces, は lu « wa », plus de kanji au milieu', () => {
    expect(romajiOf('起きていますよ。今日は何をしましたか。', 'きていますよきょうは何をしましたか。')).toBe('okite imasu yo. kyou wa nani o shimashita ka.')
    expect(romajiOf('早いですね。朝ごはんは何を食べましたか。')).toBe('hayai desu ne. asagohan wa nani o tabemashita ka.')
    expect(romajiOf(GOOD)).toBe('kyou wa rokuji ni okimashita. soshite, asagohan wa hachiji ni tabemashita.')
  })
  it('une phrase écrite seulement en kana est coupée aux bons endroits', () => {
    for (const [jp, ro] of [
      ['がっこうへいきました', 'gakkou e ikimashita'], ['ともだちにあいました', 'tomodachi ni aimashita'], ['ははとはなしました', 'haha to hanashimashita'],
      ['しごとがいそがしかったです', 'shigoto ga isogashikatta desu'], ['きょうはなにをしますか', 'kyou wa nani o shimasu ka'], ['さんにんでえいがをみました', 'sannin de eiga o mimashita'],
    ]) expect(romajiOf(jp), jp).toBe(ro)
  })
  it('la lecture donnée avec la phrase tranche quand un kanji se lit de plusieurs façons', () => {
    expect(localReading('新車です').sure).toBe(false)
    const r = localReading('新車です', 'しんしゃです')
    expect(r.sure).toBe(true)
    expect(r.words.map((w) => w.r).join('')).toBe('しんしゃです')
  })
  // liste écrite par le correcteur et le vérificateur : ce que la première version lisait mal
  const LUES = [
    '父は会社員です|chichi wa kaishain desu', '音楽を聴きますか？|ongaku o kikimasu ka', 'どんな映画を観ますか？|donna eiga o mimasu ka',
    '十分かかります|juppun kakarimasu', 'あと十分です|ato juppun desu', '十分後に|juppun go ni', 'もう十分です|mou juubun desu',
    'にじかんかかりました|nijikan kakarimashita', 'くじらがすきです|kujira ga suki desu', 'はいくがすきです|haiku ga suki desu',
    'はい、そうです|hai, sou desu', 'いいえ、ちがいます|iie, chigaimasu', 'わたしははちじにねます|watashi wa hachiji ni nemasu', 'きょうはいえにいます|kyou wa ie ni imasu',
    'きょうはいいてんきですね|kyou wa ii tenki desu ne', 'あなたはいくつですか|anata wa ikutsu desu ka', 'これはいくらですか|kore wa ikura desu ka', 'トイレはどこですか|toire wa doko desu ka',
    'えきはどこですか|eki wa doko desu ka', 'にほんごをべんきょうしています|nihongo o benkyou shite imasu', 'しごとはいそがしいです|shigoto wa isogashii desu', 'しごとはなんですか|shigoto wa nan desu ka',
    'ともだちはにほんじんです|tomodachi wa nihonjin desu', 'きのうともだちとえいがをみました|kinou tomodachi to eiga o mimashita', 'くるまをうんてんします|kuruma o unten shimasu', 'あさごはんにパンをたべました|asagohan ni pan o tabemashita',
    'わたしもいきたい|watashi mo ikitai', 'にちようびはなにをしますか|nichiyoubi wa nani o shimasu ka', 'ラーメンをたべたいです|raamen o tabetai desu', 'わたしはフランスじんです|watashi wa furansujin desu',
    'いまなんじですか|ima nanji desu ka', 'でんしゃでいきます|densha de ikimasu', 'つまといっしょにいきます|tsuma to issho ni ikimasu', 'はやくおきました|hayaku okimashita',
    'にほんはいま何時ですか|nihon wa ima nanji desu ka', '家は駅から近いです|ie wa eki kara chikai desu',
    'はちじにおきました|hachiji ni okimashita', 'きょうははちじはんにおきました|kyou wa hachiji han ni okimashita', 'きょうはいきません|kyou wa ikimasen', 'あしたはいきます|ashita wa ikimasu',
    'わたしはいきたいです|watashi wa ikitai desu', 'がっこうにはいきません|gakkou ni wa ikimasen', 'くるまでいきました|kuruma de ikimashita', 'ともだちがくるまでまちます|tomodachi ga kuru made machimasu',
    'としょかんでほんをかりました|toshokan de hon o karimashita', 'あねははなやではたらいています|ane wa hanaya de hataraite imasu', 'はい、いきます|hai, ikimasu', 'おふろにはいります|ofuro ni hairimasu',
    '一ヶ月間|ikkagetsukan', '三年生です|sannensei desu', '素敵ですね|suteki desu ne', '十分です|juubun desu',
    'こんばんはなにをしますか|konban wa nani o shimasu ka', 'こんばんは|konbanwa',
    '私はやったことない|watashi wa yatta koto nai', 'あにはいしゃです|ani wa isha desu', '八千円|hassen\'en',
    'ともだちはいますか|tomodachi wa imasu ka', 'ペットはいますか|petto wa imasu ka', 'お兄さんはいますか|oniisan wa imasu ka', 'ねこはいません|neko wa imasen', '家にはいません|ie ni wa imasen',
    'お金はいりません|okane wa irimasen', '袋はいらないです|fukuro wa iranai desu', '街はないと思う|machi wa nai to omou', 'おんせんにはいりました|onsen ni hairimashita',
    '食べちゃった|tabechatta', '忘れちゃった|wasurechatta', '飲んじゃった|nonjatta', 'しちゃった|shichatta', '子どもが|kodomo ga',
    '子どもたち|kodomo tachi', '友だちと|tomodachi to', '友だちがいます|tomodachi ga imasu', '学生ではありません|gakusei de wa arimasen', 'では、また明日|de wa, mata ashita',
    '実は|jitsu wa', '雨が降ります|ame ga furimasu', '雪が降りませんでした|yuki ga furimasendeshita', '電車を降ります|densha o orimasu', 'ははははなしています|haha wa hanashite imasu',
    'ははとかいものにいきました|haha to kaimono ni ikimashita', 'ねるまえにほんをよみます|neru mae ni hon o yomimasu', 'はいそうです|hai sou desu', 'なんにんですか|nannin desu ka', '食べればいい|tabereba ii',
    '見ればわかる|mireba wakaru', '起きれば|okireba', '行かなくちゃ|ikanakucha', '来なくちゃ|konakucha', '来られません|koraremasen',
    '行かせてください|ikasete kudasai', '待たされた|matasareta', 'わかんない|wakannai', 'そうなの？|sou na no', 'そっか|sokka',
    '行ってらっしゃい|itterasshai', 'ううん|uun', '三名様|sanmeisama', '何名様ですか|nanmeisama desu ka', '仕事中|shigotochuu',
    '土日|donichi', 'その方がいい|sono hou ga ii', 'お腹が空いた|onaka ga suita', '上手く|umaku', 'お姉ちゃんと|oneechan to',
    'ご馳走様でした|gochisousama deshita', '七時に起きます|shichiji ni okimasu', '二時間かかります|nijikan kakarimasu', '一週間|isshuukan', '二週間後|nishuukan go',
    '三日間|mikkakan', '一月|ichigatsu', '八月|hachigatsu', '十一月|juuichigatsu', '何月ですか|nangatsu desu ka',
    '四月一日|shigatsu tsuitachi', '三百円|sanbyakuen', '二十分|nijuppun', '十時十分|juuji juppun',
    '歩いて十分|aruite juppun', '1人|hitori', '2人で行きました|futari de ikimashita', '1つください|hitotsu kudasai', '3分|sanpun',
    '1月1日|ichigatsu tsuitachi', '5月3日|gogatsu mikka', '一ヶ月|ikkagetsu', '一年|ichinen', '四回|yonkai',
    '四十五分|yonjuugofun', '三本|sanbon', '三匹|sanbiki', '三階|sangai', '何歳ですか|nansai desu ka',
    '十八歳|juuhassai', '何個|nanko', '７時に|shichiji ni', '20日|hatsuka', '10時半|juuji han',
    '何ですか|nan desu ka', 'ようになりました|you ni narimashita', '好きな食べ物|suki na tabemono', '上手に|jouzu ni', '朝ごはん|asagohan',
    'いらっしゃいませ|irasshaimase', '本当に|hontou ni', 'にわにはにわとりがいます|niwa ni wa niwatori ga imasu', 'もものジュース|momo no juusu', '歯が痛いです|ha ga itai desu',
    '今日はいい天気ですね|kyou wa ii tenki desu ne', '明日は友達と会います|ashita wa tomodachi to aimasu', '日本へ行ったことがありますか|nihon e itta koto ga arimasu ka', 'もう食べましたか|mou tabemashita ka', 'どこで買いましたか|doko de kaimashita ka',
    'それはよかったですね|sore wa yokatta desu ne', 'いっしょに行きませんか|issho ni ikimasen ka', 'きのうはやくねました|kinou hayaku nemashita', '昨日話しました|kinou hanashimashita', 'まいにちはしります|mainichi hashirimasu',
    'へえ、すごい！|hee, sugoi', 'わたしはにほんがすきです|watashi wa nihon ga suki desu', 'ビールを二杯飲みました|biiru o nihai nomimashita', 'にほんにいったことがあります|nihon ni itta koto ga arimasu', 'かぞくはごにんです|kazoku wa gonin desu',
    'さんぽにいきます|sanpo ni ikimasu', '一緒に行きましょう|issho ni ikimashou',
  ]
  it.each(LUES)('%s', (x) => {
    const [jp, ro] = x.split('|')
    expect(romajiOf(jp).replace(/[.?!]$/, '')).toBe(ro)
  })
  it('un long texte avec une lecture qui ne colle pas ne bloque pas l’écran', () => {
    const t = '今日は友達と東京の駅で会って、新しい店で寿司を食べました。'
    for (const n of [2, 12]) { const at = performance.now(); localReading(t.repeat(n), 'ぜんぜんちがうよみ'); expect(performance.now() - at).toBeLessThan(400) }
  })
  it('une lecture fournie corrige aussi un mot que l’on croyait sûr', () => {
    expect(romajiOf('1日に会います', 'ついたちにあいます')).toBe('tsuitachi ni aimasu')
    // un mot lu autrement ne dérange pas ses voisins, même collés ou séparés par une virgule
    for (const [jp, k, ro] of [
      ['明日、友達と行きます。', 'あす、ともだちといきます。', 'asu, tomodachi to ikimasu.'],
      ['毎日、家で何をしますか？', 'まいにち、うちでなにをしますか？', 'mainichi, uchi de nani o shimasu ka?'],
      ['今日、日本は寒いです。', 'きょう、にっぽんはさむいです。', 'kyou, nippon wa samui desu.'],
      ['大丈夫、私の家です', 'だいじょうぶ、わたしのうちです', 'daijoubu, watashi no uchi desu'],
      ['日本の方ですか', 'にほんのかたですか', 'nihon no kata desu ka'],
      ['薔薇が好きです', 'ばらがすきです', 'bara ga suki desu'],
      ['明日、家で', 'あす、うちで', 'ashita, ie de'],
    ]) expect(romajiOf(jp, k)).toBe(ro)
    expect(localReading('日本の方ですか').sure).toBe(false)
    expect(romajiOf('新車と家', 'しんしゃといえ')).toBe('shinsha to ie')
  })
  it('sur les phrases de Kioku, presque toutes les lectures sont justes', () => {
    const flat = (x: string) => katakanaToHiragana(x).replace(/[^ぁ-ゖ]/g, '')
    const all = Object.values(gloss as unknown as Record<string, string[][]>)
    const ok = all.filter((ws) => flat(localReading(ws.map((w) => w[0]).join('')).words.map((w) => w.r).join('')) === flat(ws.map((w) => w[1] || w[0]).join('')))
    expect(ok.length / all.length).toBeGreaterThan(0.94)
  })
})

describe('v1.79 — voir sa faute', () => {
  const bad = (x: { said: Array<{ r: string; ok: boolean; gap?: boolean }> }) => x.said.filter((w) => !w.ok).map((w) => w.r)
  it('seuls les mots faux sont marqués', () => {
    const c = compare(SAID, GOOD)
    expect(bad(c)).toEqual(['じじ', 'を'])
    expect(bad(compare('昨日、映画が見ました', '昨日、映画を見ました'))).toEqual(['が'])
    expect(bad(compare('きのう すしを たべました', '昨日、寿司を食べました'))).toEqual([])
  })
  it('une particule oubliée laisse un trou à sa place', () => {
    const c = compare('レストラン行きました', 'レストランに行きました')
    expect(bad(c)).toEqual([])
    expect(c.said.find((w) => w.gap)?.s).toBe('行きました')
    expect(c.correct.filter((w) => !w.ok).map((w) => w.s)).toEqual(['に'])
  })
  it('dans une explication, chaque morceau japonais a son rōmaji, même une particule seule', () => {
    expect(quoted('il lui faut を, et 「八時」').filter((x) => x.ro)).toEqual([{ t: 'を', ro: 'o' }, { t: '八時', ro: 'hachiji' }])
    expect(quoted('Rien de japonais ici.')).toEqual([{ t: 'Rien de japonais ici.' }])
  })
  it('dans une explication, un nombre reste avec son compteur', () => {
    expect(quoted('On dit « 3時に » ou 「2人で」.').filter((x) => x.ro).map((x) => x.ro)).toEqual(['sanji ni', 'futari de'])
  })
  it('un mot illisible reste en japonais, sans faux rōmaji', () => {
    expect(quoted('le mot 「薔薇」')[1]).toEqual({ t: '薔薇', ro: undefined })
  })
})

describe('v1.79 — l’écran', () => {
  const now = Date.now()
  const line: Msg = { id: 2, who: 'me', text: SAID, at: now, fix: { type: 'particule', point: 'を', said: SAID, correct: GOOD, fr: 'x', explain: WHY } }
  const html = (l: Msg, display: 'romaji' | 'kanji' = 'romaji') => renderToStaticMarkup(createElement(Messages, { view: { thread: { ...newThread({ id: 't', scene: 'libre', played: 0, jlpt: 'N5', level: 2, now }), lines: [l] }, typing: false }, session: {} as MessageSession, scene: sceneById('libre')!, prefs: { ...loadPrefs(), display }, setPrefs: () => {}, back: () => {}, end: async () => {} }))
  it('le choix d’écriture et le français sont toujours visibles', () => {
    for (const x of ['Rōmaji', 'Kana', 'Kanji', 'Français']) expect(html(line)).toContain(x)
  })
  it('sous la bulle, « Faute » seulement : l’explication attend qu’il la touche', () => {
    const h = html(line)
    expect(h).toContain('>Faute<')
    expect(h).not.toContain('deux particules')
    expect(h).toContain('<mark class="bad">jiji</mark>')
  })
  const sheet = (l: Msg) => renderToStaticMarkup(createElement(FaultSheet, { line: l, display: 'romaji', close: () => {} }))
  it('le panneau ouvert : sa phrase, la bonne en rōmaji et en japonais, le pourquoi et l’astuce', () => {
    const h = sheet(line)
    for (const x of ['Tu as écrit', '<mark class="good">hachiji</mark>', '<mark class="good">八時</mark>', 'deux particules', 'Astuce', '>ni o</b>']) expect(h, x).toContain(x)
  })
  it('un vocal : la bulle et le panneau montrent ce qui a été entendu', () => {
    const v: Msg = { ...line, voice: { sec: 2, peaks: [0.3] }, text: '東京に行きました', heard: '東京を行きました', fix: { ...line.fix!, correct: '東京に行きました' } }
    expect(html(v)).toContain('<mark class="bad">o</mark>')
    expect(sheet(v)).toContain('<mark class="bad">o</mark>')
    expect(sheet(v)).toContain('Tu as dit')
  })
  it('une petite faute et une phrase à rendre plus naturelle gardent leur nom', () => {
    expect(html({ ...line, fix: { ...line.fix!, light: true } })).toContain('>Petite faute<')
    expect(html({ ...line, fix: { ...line.fix!, type: 'naturel' } })).toContain('>Plus naturel<')
  })
  it('un message de Sora en français donne le rōmaji des mots cités', () => {
    expect(html({ id: 1, who: 'sora', lang: 'fr', text: 'Avec une heure, on met に.', at: now, done: true }, 'kanji')).toContain('ni</b>')
  })
})
