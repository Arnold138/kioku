// v1.61 — Kioku 会話 : les tournures de chaque niveau, et celles qu'Arnold sort vraiment tout seul.
// Une tournure compte quand elle est dans une phrase à lui : pas une phrase de Sora répétée, ni une correction redite,
// ni une idée lue à l'écran. Dans le doute, elle ne compte pas.
import type { Jlpt } from './level'
import { near, oral } from './oral'
import { bare } from './struggle'

export interface Form { id: string; j: Jlpt; jp: string; fr: string; re: RegExp }

const f = (j: Jlpt, id: string, jp: string, fr: string, re: RegExp): Form => ({ id: `${j}:${id}`, j, jp, fr, re })

export const FORMS: Form[] = [
  f('N5', 'mashita', '〜ました', 'le passé', /ました(?!ら)/),
  f('N5', 'masen', '〜ません', 'la négation', /ません/),
  f('N5', 'katta', '〜かったです', 'le passé d\'un adjectif', /(?<![わ分かつ助すな])かった|くなかった/),
  f('N5', 'kunai', '〜くない・じゃない', 'un adjectif ou un nom à la négation', /くな[いか]|くありません|(じゃ|では)(な[いか]|ありません)/),
  f('N5', 'tai', '〜たい', 'j\'ai envie de', /([いきしちにびりぎべえけせてめれ食見]|[飲休読住の]み)たい/),
  f('N5', 'kudasai', '〜ください', 'demander', /ください|下さい/),
  f('N5', 'teiru', '〜ています', 'être en train de', /[てで]い(ます|ました|る|ません)/),
  f('N5', 'te', '〜て、', 'enchaîner deux actions', /([っい]て|んで|(?<!そ)して|[べけせめれえ]て)、|てから/),
  f('N5', 'aru', '〜があります', 'il y a', /[がはも](あり|い)ます/),
  f('N5', 'suki', '〜が好き', 'aimer, vouloir', /が(大|だい)?(好き|すき|嫌い|上手|下手|ほし|欲し)/),
  f('N5', 'yori', '〜のほうが・より', 'comparer', /より|[のるい](方|ほう)が/),
  f('N5', 'ichiban', '一番', 'le plus', /一番|いちばん|1番/),
  f('N5', 'kara', '〜から', 'parce que', /(です|ます|い|だ|た)から/),
  f('N5', 'mashou', '〜ましょう', 'proposer', /ましょう/),
  f('N5', 'to', '〜と', 'avec quelqu\'un', /と(一緒|いっしょ)|(彼女|友達|友だち|母|父|家族|さん)と/),
  f('N5', 'niiku', '〜に行く', 'aller faire', /(散歩|旅行|買い物|[いきしみりび])に行/),
  f('N5', 'ji', '〜時・時間', 'l\'heure et la durée', /[\d０-９一二三四五六七八九十何]時(間|に|から|まで|です|半)/),
  f('N5', 'q', '何・どこ・どんな', 'poser une question', /(何|なに|どこ|いつ|だれ|誰|どんな|どちら|どう|いくら|どの|なぜ).*か$/),
  f('N5', 'naru', '〜になる・くなる', 'devenir', /[にく]な[りっる]/),
  f('N5', 'toki', '〜時・前・後', 'quand, avant, après', /[のるたい](時|とき)|[るの]前に|[たの](後|あと)[で、は]/),

  f('N4', 'omou', '〜と思う', 'je pense que', /と(思|おも)[いうっ]/),
  f('N4', 'tara', '〜たら', 'si, quand', /[^あ]たら(?![しなく])|[んい]だら/),
  f('N4', 'ba', '〜ば・なら', 'si', /(?<!さよう)なら(?![なぶべびんっういり])|ければ|(?<!例|たと)[えけせてねべめれげ]ば(?![かんしらあいこ])/),
  f('N4', 'nagara', '〜ながら', 'en même temps', /ながら/),
  f('N4', 'temiru', '〜てみる', 'essayer', /[てで]み(る|ます|たい|まし|よう)/),
  f('N4', 'shimau', '〜てしまう', 'malheureusement', /[てで]しま[ういっ]|ちゃ(った|いま|う)/),
  f('N4', 'kanou', '〜える・ことができる', 'pouvoir', /(こと|事)が(でき|出来)|(言え|読め|書け|話せ|行け|食べられ|見られ|会え|飲め|買え|使え|泳げ|走れ|作れ|歩け|起きられ|乗れ|持て)(る|ます|ません|ない|なか|まし)/),
  f('N4', 'nakereba', '〜なければならない', 'devoir', /な(ければ|くては|くちゃ)(なり|なら|いけ|だめ)|なきゃ|ないといけ/),
  f('N4', 'temoii', '〜てもいい・てはいけない', 'avoir le droit', /[てで]も(いい|良い|大丈夫|かまい)|[てで]はいけ|ちゃ(だめ|いけ)/),
  f('N4', 'takoto', '〜たことがある', 'avoir déjà fait', /[ただ](こと|事)[がはも]?(あ[るりっ]|な[いか])/),
  f('N4', 'tari', '〜たり〜たり', 'entre autres', /[っいしんべみき][ただ]り(、|し|す|.*[ただ]り)/),
  f('N4', 'tsumori', '〜つもり・予定', 'avoir l\'intention de', /つもり|[るうくすむぶぬつぐ]予定/),
  f('N4', 'ikou', '〜よう・おう', 'faisons', /(行こ|いこ|しよ|食べよ|見よ|飲も|帰ろ|話そ|遊ぼ|会お|買お|作ろ|やろ|始めよ)う/),
  f('N4', 'youni', '〜ようになる', 'se mettre à', /ように(な[りっる]|し(ます|て|た|まし))/),
  f('N4', 'sugiru', '〜すぎる', 'trop', /(?<![時分])(すぎ|過ぎ)(る|ます|まし|て|です|だ)/),
  f('N4', 'yasui', '〜やすい・にくい', 'facile ou difficile à', /[いきしちにみりえけせてべめれび](やす|にく)[いくか]/),
  f('N4', 'node', '〜ので・のに', 'puisque, alors que', /[るいたなん]ので(?![すはし])|[るいたな]のに/),
  f('N4', 'tekureru', '〜てくれる・もらう', 'rendre service', /[てで](くれ|もら|あげ)/),
  f('N4', 'kamo', '〜かもしれない・でしょう', 'peut-être', /かもしれ|でしょう|だろう/),
  f('N4', 'noga', '〜のが好き', 'aimer faire', /[るうくすむぶぬつぐ](の|こと)[がはも]/),

  f('N3', 'mitai', '〜ようだ・みたい', 'on dirait', /ようです|ような|(?<![飲休読住の])みたい(です|な|に)/),
  f('N3', 'rashii', '〜らしい', 'il paraît que', /(?<!すば|素晴)らし[いく]/),
  f('N3', 'hazu', '〜はず', 'normalement', /はず(です|だ|が)/),
  f('N3', 'wake', '〜わけ', 'c\'est que', /わけ(です|で|じゃ|が|に)/),
  f('N3', 'kotonisuru', '〜ことにする', 'décider de', /ことに(し|な|す)/),
  f('N3', 'tsuite', '〜について', 'à propos de', /について/),
  f('N3', 'yotte', '〜によって', 'selon', /によって|によると/),
  f('N3', 'tame', '〜ために', 'pour', /ために/),
  f('N3', 'bakari', '〜たばかり', 'venir de', /[ただ]ばかり/),
  f('N3', 'tokoro', '〜ところだ', 'être sur le point de', /[るた]ところ(です|だ|で)/),
  f('N3', 'toiu', '〜という', 'qui s\'appelle, le fait que', /という|といった/),
  f('N3', 'uchini', '〜うちに', 'pendant que', /うちに(?!行|い|帰)/),
  f('N3', 'zuni', '〜ずに・ないで', 'sans faire', /[かがさたなばまらわべけせめれえ]ずに|ないで[、寝行食出]/),
  f('N3', 'tehoshii', '〜てほしい', 'vouloir que quelqu\'un', /[てで](ほし|欲し)/),
  f('N3', 'temo', '〜ても', 'même si', /((?<!と)って|[いしべけせめれえ]て|んで|くて)も(?!い[いけ]|良|大丈夫|かま|ら)/),
]

const JP = /[\u3040-\u30ff\u4e00-\u9fff]/
const sentences = (t: string) => (t.match(/[^。！？!?\n]+/g) ?? []).map((s) => s.trim()).filter((s) => JP.test(s))
/** Sora vient de lui donner la phrase à redire */
const REDO = /redi[st]|répète|répéter|refai|redire|reprendre bloc|essa(ie|yer)|à toi|tu me la|もう一度言/i

/** La même phrase, aux espaces et à la ponctuation près */
const same = (a: string, b: string) => bare(a) === bare(b)

/** Dans une conversation, d'après son journal (« kaiwa_logs ») : les tournures sorties tout seul, et bien, et les phrases qui viennent de lui. */
export function ownOf(txt: string): { forms: string[]; lines: string[] } {
  const lines = txt.split('\n')
  const ideas = lines.filter((l) => l.startsWith('idées montrées : ')).flatMap((l) => l.slice(17).split(' / ')).flatMap(sentences)
  const fixes = lines.flatMap((l) => {
    const m = /^! .*? : (.*?) → (.*?)(?: \(|$)/.exec(l)
    return m ? [{ said: m[1], correct: m[2] }] : []
  })
  const found = new Set<string>()
  const own: string[] = []
  let sora: string[] = []
  let redo = false
  for (const l of lines) {
    const m = /^(S(?:\(fr\))?|A): (.*)$/.exec(l)
    if (!m) continue
    if (m[1] !== 'A') {
      sora = [...sora, m[2]].slice(-5)
      redo = REDO.test(m[2])
      continue
    }
    const mine = sentences(oral(m[2].replace(/\s+/g, '')))
    if (!mine.length) continue
    if (!redo) {
      const heard = [...ideas, ...sora.flatMap((x) => sentences(x.replace(/[「」『』"“”]/g, '。')))]
      for (const s of mine) {
        const fix = fixes.find((e) => same(e.said, s))
        // redire une correction ne compte pas
        if (!fix && near(s, fixes.map((e) => e.correct))) continue
        if (!near(s, heard)) own.push(s)
        for (const x of FORMS) {
          // la tournure est à lui si aucune phrase proche, entendue ou lue, ne la contenait déjà ;
          // dans une phrase corrigée, elle compte si la correction l'a gardée
          if (found.has(x.id) || !x.re.test(s) || (fix && !x.re.test(fix.correct))) continue
          if (!near(s, heard.filter((h) => x.re.test(h)))) found.add(x.id)
        }
      }
    }
    redo = false
  }
  return { forms: [...found], lines: own }
}

export const formsIn = (txt: string) => ownOf(txt).forms
