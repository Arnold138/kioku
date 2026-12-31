// Le carnet du correcteur : quels mots, phrases et explications ont été relus.
//   node scripts/correcteur/verifier.mjs        → liste ce qui est nouveau ou modifié, donc à relire
//   node scripts/correcteur/verifier.mjs --ok   → note tout comme relu (seulement APRÈS la relecture par l'agent « correcteur »)
// Une entrée est reconnue à l'empreinte de son texte : la modifier la remet dans la liste. Le test v172 échoue s'il en reste.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const LEDGER = `${ROOT}scripts/correcteur/relu.txt`
/** Pas du texte à relire : le tracé des kanji, et les listes de numéros par thème. */
const SKIP = new Set(['kanjivg.json', 'themes.json'])
/** Pour les cartes, seul le texte compte (pas l'ordre ni le niveau). */
const TEXT = ['id', 'jp', 'kana', 'fr', 'alt', 'gram', 'note']

const pick = (e) => e && typeof e === 'object' && !Array.isArray(e) && 'jp' in e ? Object.fromEntries(TEXT.filter((k) => k in e).map((k) => [k, e[k]])) : e

/** Toutes les entrées de src/data : { file, text, hash }. */
export function entries() {
  const out = []
  for (const file of readdirSync(`${ROOT}src/data`).filter((f) => f.endsWith('.json') && !SKIP.has(f)).sort()) {
    const data = JSON.parse(readFileSync(`${ROOT}src/data/${file}`, 'utf8'))
    const list = Array.isArray(data)
      ? data.map(pick)
      // les gros dictionnaires de listes (questions d'examen, fêtes) se relisent ligne par ligne
      : Object.entries(data).flatMap(([k, v]) => (file === 'exam-bank.json' || file === 'festivals.json') && Array.isArray(v) ? v.map((e) => [k, pick(e)]) : [[k, pick(v)]])
    for (const e of list) {
      const text = JSON.stringify(e)
      out.push({ file, text, hash: createHash('sha256').update(`${file}\n${text}`).digest('hex').slice(0, 12) })
    }
  }
  return out
}

export function toReview() {
  let done = new Set()
  try { done = new Set(readFileSync(LEDGER, 'utf8').split('\n').filter((l) => l && !l.startsWith('#'))) } catch { /* premier passage */ }
  return entries().filter((e) => !done.has(e.hash))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const todo = toReview()
  if (process.argv.includes('--ok')) {
    const all = [...new Set(entries().map((e) => e.hash))].sort()
    writeFileSync(LEDGER, `# Empreintes des entrées relues. Fait par verifier.mjs --ok, ne pas modifier à la main.\n${all.join('\n')}\n`)
    console.log(`${todo.length} entrée(s) notée(s) comme relue(s), ${all.length} au total.`)
  } else {
    for (const e of todo) console.log(`${e.file}\t${e.text}`)
    console.error(todo.length ? `${todo.length} entrée(s) à faire relire par l'agent « correcteur ».` : 'Tout est relu.')
  }
}
