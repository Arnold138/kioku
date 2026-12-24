// Kioku 会話 (v1.45.3) — fonction Supabase « kaiwa ».
// Elle garde la clé Gemini côté serveur, compte les minutes du mois (plafond) et parle à Gemini à la place de l'app.
// Secrets à créer dans Supabase (Edge Functions → Secrets) : GEMINI_API_KEY (obligatoire).
// Optionnels : KAIWA_CAP_MIN (plafond mensuel ; v1.45.2 : aucun par défaut, seule la limite gratuite de Google compte), GEMINI_LIVE_MODEL, GEMINI_TEXT_MODEL, GEMINI_TTS_MODEL.
import { createClient } from 'npm:@supabase/supabase-js@2'

const API = 'https://generativelanguage.googleapis.com/v1beta'
const WS_CONSTRAINED = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const KEY = () => Deno.env.get('GEMINI_API_KEY') ?? ''
const CAP_SEC = () => Math.max(1, Number(Deno.env.get('KAIWA_CAP_MIN') ?? '100000')) * 60
const month = () => new Date().toISOString().slice(0, 7)

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

// ───────── Modèles : trouvés automatiquement dans la liste de Google (les noms changent souvent) ─────────
interface GModel { name: string; supportedGenerationMethods?: string[] }
let modelCache: { at: number; list: GModel[] } | null = null

async function listModels(): Promise<GModel[]> {
  if (modelCache && Date.now() - modelCache.at < 6 * 3600_000) return modelCache.list
  const out: GModel[] = []
  let page = ''
  for (let i = 0; i < 5; i++) {
    const r = await fetch(`${API}/models?pageSize=1000${page ? `&pageToken=${page}` : ''}`, { headers: { 'x-goog-api-key': KEY() } })
    if (!r.ok) throw new Error(`Liste des modèles Gemini : ${r.status} ${await r.text()}`)
    const j = await r.json()
    out.push(...(j.models ?? []))
    if (!j.nextPageToken) break
    page = j.nextPageToken
  }
  modelCache = { at: Date.now(), list: out }
  return out
}

const short = (n: string) => n.replace(/^models\//, '')
// v1.36.2 : Google retire des modèles (ex. gemini-2.5-flash-lite → 404 « no longer available to new users »)
// tout en les laissant dans la liste. On classe donc du plus récent au plus ancien, et un modèle qui répond 404
// est écarté pour la suite : on passe tout seul au suivant.
const dead = new Set<string>()
const versionOf = (n: string) => Number(/gemini-(\d+(?:\.\d+)?)/.exec(n)?.[1] ?? 0)
const isPreview = (n: string) => /preview|exp|\d{2}-\d{2}$/.test(n)
function rank(list: GModel[], method: string, want: RegExp, avoid: RegExp[] = []): string[] {
  return list
    .filter((m) => (m.supportedGenerationMethods ?? []).includes(method))
    .map((m) => short(m.name))
    .filter((n) => want.test(n) && !avoid.some((a) => a.test(n)) && !dead.has(n))
    .sort((x, y) => versionOf(y) - versionOf(x) || Number(isPreview(x)) - Number(isPreview(y)) || Number(/lite-tts/.test(x)) - Number(/lite-tts/.test(y)) || x.length - y.length || x.localeCompare(y))
}

type Kind = 'live' | 'text' | 'tts'
async function candidates(kind: Kind): Promise<string[]> {
  const forced = Deno.env.get(kind === 'live' ? 'GEMINI_LIVE_MODEL' : kind === 'text' ? 'GEMINI_TEXT_MODEL' : 'GEMINI_TTS_MODEL')
  const list = await listModels()
  let out: string[]
  if (kind === 'live') {
    // ex. gemini-3.8-live (déc. 2026) avant les anciens gemini-3.1-flash-live-preview / 2.5 native-audio
    const avoid = [/thinking/, /duplex/, /image/, /translate/, /transcribe/]
    out = rank(list, 'bidiGenerateContent', /live|native-audio/, avoid)
  } else if (kind === 'text') {
    const avoid = [/tts/, /audio/, /image/, /live/, /embedding/]
    out = [...rank(list, 'generateContent', /^gemini-[\d.]+-flash-lite/, avoid), ...rank(list, 'generateContent', /^gemini-[\d.]+-flash(?!-lite)/, avoid)]
  } else {
    out = rank(list, 'generateContent', /flash.*tts|tts/, [/pro/])
  }
  out = [...new Set(out)]
  return forced && !dead.has(forced) ? [forced, ...out.filter((n) => n !== forced)] : out
}

async function models() {
  const [live, text, tts] = await Promise.all([candidates('live'), candidates('text'), candidates('tts')])
  return { live: live[0] ?? null, text: text[0] ?? null, tts: tts[0] ?? null }
}

class GeminiError extends Error {
  status: number
  constructor(msg: string, status: number) { super(msg); this.status = status }
}

async function gemini(model: string, body: unknown) {
  const r = await fetch(`${API}/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': KEY(), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const txt = await r.text()
  if (!r.ok) throw new GeminiError(`Gemini ${model} : ${r.status} ${txt.slice(0, 400)}`, r.status)
  return JSON.parse(txt)
}

// v1.45.2 : la limite gratuite de Google est atteinte (429) → message clair, elle se recharge toute seule
const QUOTA_MSG = "Tu as atteint la limite gratuite de Google pour l'instant. Elle se recharge toute seule : réessaie un peu plus tard."
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Modèle retiré ou inconnu : on l'écarte pour de bon. */
const gone = (e: GeminiError) => e.status === 404 || (e.status === 400 && /not (found|supported)|no longer/i.test(e.message))
/** Modèle saturé ou limite atteinte (503 « high demand », 429, 500) : passager, on réessaie puis on change de modèle. */
const busy = (e: GeminiError) => e.status === 503 || e.status === 429 || e.status === 500 || e.status === 504

// v1.40.1 : réponses courtes (traduction, kana, idées) sans « réflexion » du modèle → 1 à 2 s au lieu de 4 à 5 s.
// Gemini 3 : thinkingLevel « minimal » ; Gemini 2.x : thinkingBudget 0. Si un modèle refuse le réglage, on l'enlève.
const noThinking = new Set<string>()
function withFast(model: string, body: Record<string, unknown>) {
  if (noThinking.has(model)) return body
  const gc = (body.generationConfig ?? {}) as Record<string, unknown>
  const thinkingConfig = versionOf(model) >= 3 ? { thinkingLevel: 'minimal' } : { thinkingBudget: 0 }
  return { ...body, generationConfig: { ...gc, thinkingConfig } }
}

/**
 * v1.37 : essaie les modèles du plus récent au plus ancien. Un modèle retiré (404) est écarté ;
 * un modèle saturé (503/429) est réessayé 2 fois (0,4 s puis 1,2 s) avant de passer au suivant.
 * La conversation ne s'arrête que si aucun modèle ne répond.
 */
async function generate(kind: 'text' | 'tts', body: unknown, fast = false) {
  const list = await candidates(kind)
  if (!list.length) throw new Error(kind === 'text' ? 'Aucun modèle texte Gemini disponible.' : 'Aucun modèle de voix Gemini disponible.')
  let last: unknown = null
  for (const model of list.slice(0, 5)) {
    for (const wait of [0, 400, 1200]) {
      if (wait) await sleep(wait)
      try {
        return await gemini(model, fast ? withFast(model, body as Record<string, unknown>) : body)
      } catch (e) {
        last = e
        if (!(e instanceof GeminiError)) throw e
        if (fast && e.status === 400 && /think/i.test(e.message) && !noThinking.has(model)) {
          noThinking.add(model)
          try { return await gemini(model, body) } catch (e2) { last = e2; if (!(e2 instanceof GeminiError)) throw e2; if (gone(e2)) { dead.add(model); break } if (busy(e2)) continue; throw e2 }
        }
        if (gone(e)) { dead.add(model); break }
        if (busy(e)) continue
        throw e
      }
    }
  }
  if (last instanceof GeminiError && last.status === 429) throw new Error(QUOTA_MSG)
  if (last instanceof GeminiError && busy(last)) throw new Error('Gemini est très demandé en ce moment. Réessaie dans une minute.')
  throw last
}

// ───────── Minutes du mois ─────────
async function usedSec(uid: string): Promise<number> {
  const { data } = await admin.from('kaiwa_usage').select('seconds').eq('user_id', uid).eq('month', month()).maybeSingle()
  return data?.seconds ?? 0
}
async function addSec(uid: string, sec: number): Promise<number> {
  const s = Math.max(0, Math.min(1800, Math.round(sec || 0)))
  const { data, error } = await admin.rpc('kaiwa_add_seconds', { p_user: uid, p_month: month(), p_sec: s })
  if (error) throw error
  return (data as number) ?? 0
}

// ───────── Outils que Sora appelle pendant la séance (mode Fluide) ─────────
const TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'set_level',
        description: 'Change de palier (1 = secours … 5 = défi). Appelle-le à chaque changement, sans le dire.',
        parameters: { type: 'OBJECT', properties: { level: { type: 'INTEGER' }, reason: { type: 'STRING' } }, required: ['level'] },
      },
      {
        name: 'log_error',
        description: "Note une erreur d'Arnold, ou une phrase juste mais raide (type 'naturel').",
        parameters: {
          type: 'OBJECT',
          properties: {
            type: { type: 'STRING', description: 'particule | comparatif | citation | vocabulaire | conjugaison | naturel' },
            point: { type: 'STRING', description: 'le mot ou la particule japonais précis, ex. « に/で », « より », « 借りる » ; jamais une catégorie comme « vocabulaire »' },
            said: { type: 'STRING', description: "ce qu'il a dit" },
            correct: { type: 'STRING', description: 'la phrase correcte, en japonais' },
            correct_kana: { type: 'STRING', description: 'la phrase correcte en hiragana' },
            natural: { type: 'STRING', description: 'comment un natif le dirait' },
            fr: { type: 'STRING', description: 'traduction française de la phrase correcte' },
            explain: { type: 'STRING', description: 'explication en une phrase, en français' },
          },
          required: ['type', 'point', 'said', 'correct', 'fr', 'explain'],
        },
      },
      {
        name: 'success',
        description: "Arnold vient d'employer correctement un de ses points faibles.",
        parameters: { type: 'OBJECT', properties: { point: { type: 'STRING' } }, required: ['point'] },
      },
      {
        name: 'objective_done',
        description: "Un objectif de la scène vient d'être atteint.",
        parameters: { type: 'OBJECT', properties: { n: { type: 'INTEGER', description: '1, 2 ou 3' } }, required: ['n'] },
      },
      {
        name: 'new_word',
        description: 'Tu viens de lui apprendre un mot nouveau (un seul par séance).',
        parameters: { type: 'OBJECT', properties: { word: { type: 'STRING' }, reading: { type: 'STRING' }, meaning: { type: 'STRING', description: 'sens en français' } }, required: ['word', 'reading', 'meaning'] },
      },
      {
        name: 'remember',
        description: "Un fait durable qu'Arnold t'a raconté sur lui (en français, une phrase courte), à réutiliser plus tard.",
        parameters: { type: 'OBJECT', properties: { fact: { type: 'STRING' } }, required: ['fact'] },
      },
      {
        name: 'end_scene',
        description: 'La scène est terminée.',
        parameters: { type: 'OBJECT', properties: { summary: { type: 'STRING', description: 'résumé en une phrase, en français' } }, required: ['summary'] },
      },
    ],
  },
]

function liveConfig(o: { system: string; voice: string; ptt: boolean }) {
  return {
    responseModalities: ['AUDIO'],
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: o.voice } } },
    systemInstruction: { parts: [{ text: o.system }] },
    tools: TOOLS,
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    contextWindowCompression: { slidingWindow: {} },
    realtimeInputConfig: o.ptt
      ? { automaticActivityDetection: { disabled: true } }
      : { automaticActivityDetection: { silenceDurationMs: 1400, prefixPaddingMs: 300, endOfSpeechSensitivity: 'END_SENSITIVITY_LOW' } },
  }
}

// ───────── Réponse du mode Strict : un JSON vérifiable ─────────
const STRICT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    heard: { type: 'STRING', description: "ce qu'Arnold vient de dire, transcrit fidèlement (fautes comprises)" },
    reply: { type: 'STRING', description: 'ta réplique, en japonais (ou en français pendant une explication)' },
    lang: { type: 'STRING', enum: ['ja', 'fr'] },
    kana: { type: 'STRING', description: 'ta réplique entièrement en hiragana/katakana (vide si lang = fr)' },
    fr: { type: 'STRING', description: 'traduction française naturelle et simple de ta réplique (vide si lang = fr)' },
    level: { type: 'INTEGER' },
    errors: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          type: { type: 'STRING' }, point: { type: 'STRING' }, said: { type: 'STRING' }, correct: { type: 'STRING' },
          correct_kana: { type: 'STRING' }, natural: { type: 'STRING' }, fr: { type: 'STRING' }, explain: { type: 'STRING' },
        },
        required: ['type', 'point', 'said', 'correct', 'fr', 'explain'],
      },
    },
    successes: { type: 'ARRAY', items: { type: 'STRING' } },
    objectives_done: { type: 'ARRAY', items: { type: 'INTEGER' } },
    new_word: { type: 'OBJECT', nullable: true, properties: { word: { type: 'STRING' }, reading: { type: 'STRING' }, meaning: { type: 'STRING' } } },
    remember: { type: 'ARRAY', items: { type: 'STRING' } },
    scene_end: { type: 'BOOLEAN' },
    summary: { type: 'STRING' },
  },
  required: ['heard', 'reply', 'lang', 'kana', 'level', 'errors', 'objectives_done', 'scene_end'],
}

interface Turn { role: 'user' | 'model'; text: string }

async function strictTurn(b: { system: string; history?: Turn[]; audio?: string; mime?: string; text?: string; fix?: string }) {
  const contents: Array<{ role: string; parts: unknown[] }> = (b.history ?? []).slice(-40).map((t) => ({ role: t.role, parts: [{ text: t.text }] }))
  const parts: unknown[] = []
  if (b.audio) parts.push({ inlineData: { mimeType: b.mime || 'audio/wav', data: b.audio } })
  if (b.text) parts.push({ text: b.text })
  if (b.fix) parts.push({ text: b.fix })
  if (!parts.length) parts.push({ text: '(début de la séance : ouvre la scène)' })
  contents.push({ role: 'user', parts })
  const res = await generate('text', {
    systemInstruction: { parts: [{ text: b.system }] },
    contents,
    generationConfig: { responseMimeType: 'application/json', responseSchema: STRICT_SCHEMA, temperature: 0.7, maxOutputTokens: 4096 },
  })
  const raw = res?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? ''
  return JSON.parse(raw)
}

// v1.37 : on n'envoie que la phrase. Avant, une consigne (« Lis en japonais, lentement… ») précédait le texte
// et les nouveaux modèles de voix la lisaient à voix haute. La lenteur (ゆっくり) est faite dans l'app.
async function tts(b: { text: string; voice?: string }) {
  const res = await generate('tts', {
    contents: [{ parts: [{ text: b.text }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: b.voice || 'Puck' } } },
    },
  })
  const part = res?.candidates?.[0]?.content?.parts?.find((p: { inlineData?: unknown }) => p.inlineData)
  return { audio: part?.inlineData?.data ?? '', mime: part?.inlineData?.mimeType ?? 'audio/L16;rate=24000' }
}

// v1.37 : idées de début de phrase quand Arnold bloque
const HINTS_SCHEMA = {
  type: 'OBJECT',
  properties: {
    hints: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          start: { type: 'STRING', description: 'le début de phrase à dire, en japonais (2 à 6 mots), qui finit par « … »' },
          full: { type: 'STRING', description: 'une phrase complète possible qui commence ainsi, en japonais' },
          kana: { type: 'STRING', description: 'la phrase complète en kana' },
          fr: { type: 'STRING', description: 'traduction française de la phrase complète' },
          point: { type: 'STRING', description: 'le point de grammaire utile, très court (ex. « より », « 〜たい », « に/で »)' },
        },
        required: ['start', 'full', 'kana', 'fr'],
      },
    },
  },
  required: ['hints'],
}

async function hints(b: { lines?: Turn[]; level?: number; known?: string }) {
  const convo = (b.lines ?? []).slice(-8).map((t) => `${t.role === 'model' ? 'Sora' : 'Arnold'} : ${t.text}`).join('\n')
  const res = await generate('text', {
    systemInstruction: { parts: [{ text: `Tu aides Arnold, un Français de niveau JLPT N4-N3, qui bloque pendant une conversation en japonais avec Sora. Propose exactement 3 débuts de phrase différents qu'il pourrait dire maintenant pour répondre à la dernière réplique de Sora : un très simple, un à son niveau, un un peu plus riche (comparatif, raison avec から, avis avec と思う…). Japonais naturel, parlé, です/ます, seulement des mots courants${b.known ? ` (ses mots : ${String(b.known).slice(0, 1500)})` : ''}. Jamais de rōmaji.` }] },
    contents: [{ role: 'user', parts: [{ text: `Conversation :\n${convo || '(début)'}\n\nPalier actuel : ${b.level ?? 3} sur 5.` }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: HINTS_SCHEMA, temperature: 0.8, maxOutputTokens: 2048 },
  }, true)
  const raw = res?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '{}'
  return JSON.parse(raw)
}

// v1.38 : traduction française d'une réplique de Sora (mode Fluide, à la demande)
async function translate(b: { text: string }) {
  const res = await generate('text', {
    systemInstruction: { parts: [{ text: "Traduis la réplique japonaise donnée en français naturel et simple, pour un apprenant. Réponds avec la traduction seule, sans guillemets." }] },
    contents: [{ role: 'user', parts: [{ text: String(b.text ?? '').slice(0, 600) }] }],
    generationConfig: { temperature: 0, maxOutputTokens: 400 },
  }, true)
  return { fr: (res?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '').trim() }
}

// v1.44.1 : correcteur à part. Le modèle Live a tendance à « comprendre » et laisser passer ; ici un juge
// écoute la phrase d'Arnold (l'audio, donc la prononciation aussi) et dit franchement si elle est correcte.
const CHECK_SCHEMA = {
  type: 'OBJECT',
  properties: {
    heard: { type: 'STRING', description: "ce qu'Arnold a vraiment dit, transcrit fidèlement avec ses fautes et sa prononciation réelle (kana/kanji), sans corriger" },
    lang: { type: 'STRING', enum: ['ja', 'fr', 'none'], description: 'langue principale de sa phrase ; none s’il ne dit rien de clair' },
    verdict: { type: 'STRING', enum: ['ok', 'small', 'big'], description: 'ok : correcte et naturelle ; small : correcte mais raide ; big : incorrecte (même compréhensible)' },
    type: { type: 'STRING', enum: ['particule', 'vocabulaire', 'conjugaison', 'prononciation', 'ordre', 'naturel', 'autre'] },
    point: { type: 'STRING', description: 'obligatoire si verdict = big : le mot ou la particule japonais précis (ex. « に/で », « 借りる », « っ ») ; jamais une catégorie comme « vocabulaire » ou « conjugaison »' },
    said: { type: 'STRING', description: 'le morceau fautif tel qu’il l’a dit' },
    correct: { type: 'STRING', description: 'toute sa phrase corrigée, japonais naturel à son niveau' },
    correct_kana: { type: 'STRING' },
    fr: { type: 'STRING', description: 'le sens de la phrase corrigée, en français' },
    explain: { type: 'STRING', description: "en français, 1 ou 2 phrases simples : ce qui n'allait pas et pourquoi (ex. « Tu as dit かします, ça veut dire prêter ; pour emprunter c'est かります. »)" },
    used: { type: 'ARRAY', items: { type: 'STRING' }, description: 'parmi ses points à surveiller, ceux qu’il vient d’employer correctement dans cette phrase, recopiés tels quels ; sinon vide' },
  },
  required: ['heard', 'lang', 'verdict'],
}

async function check(b: { audio?: string; mime?: string; heard?: string; sora?: string; level?: number; weak?: string[] }) {
  // v1.45.6 : ses points faibles (3 au plus), pour savoir ceux qu'il réussit, sans appel de plus
  const weak = (Array.isArray(b.weak) ? b.weak : []).slice(0, 3).map((w) => String(w).slice(0, 30)).join('、')
  const parts: unknown[] = []
  if (b.audio) parts.push({ inlineData: { mimeType: b.mime || 'audio/wav', data: b.audio } })
  parts.push({ text: `Sora (son partenaire) venait de dire : 「${String(b.sora ?? '').slice(0, 300)}」\nTranscription automatique de sa réponse (peut être déjà « corrigée » par erreur, fie-toi d'abord à l'audio) : 「${String(b.heard ?? '').slice(0, 300)}」\nPalier : ${b.level ?? 3} sur 5.${weak ? `\nSes points à surveiller : ${weak}` : ''}` })
  const res = await generate('text', {
    systemInstruction: { parts: [{ text: "Tu es un correcteur de japonais exigeant mais juste pour Arnold, un Français de niveau JLPT N4-N3, qui parle avec un partenaire japonais. Écoute sa réponse et juge-la. Sois franc : une phrase qu'un Japonais comprendrait mais qui n'est pas correcte est « big » (mauvais mot, mauvaise particule, mauvaise conjugaison, ordre faux, mot qui manque, ou prononciation qui change le mot : voyelle longue oubliée おばさん/おばあさん, っ oublié きて/きって, ん, つ/す, ら行…). Une formule juste en soi mais qui ne va pas avec la situation est aussi « big » (はじめまして à un serveur, こんにちは en partant, ください tout seul…) : dans explain, dis ce qu'on dit à ce moment-là. Une phrase correcte mais raide ou peu naturelle est « small ». Une phrase correcte et naturelle, ou une simple réponse courte correcte (はい, そうです…), est « ok ». S'il parle français ou ne dit rien de clair, verdict ok et lang fr ou none. Ne corrige que la faute la plus importante. Jamais de rōmaji." }] },
    contents: [{ role: 'user', parts }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: CHECK_SCHEMA, temperature: 0.1, maxOutputTokens: 1024 },
  }, true)
  const raw = res?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '{}'
  return JSON.parse(raw)
}

// v1.44.1 : toucher un mot d'une réplique de Sora → son sens. La phrase est découpée en mots une seule fois.
const GLOSS_SCHEMA = {
  type: 'OBJECT',
  properties: {
    words: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          s: { type: 'STRING', description: 'le morceau tel qu’écrit dans la phrase (mot avec sa terminaison, ou ponctuation)' },
          r: { type: 'STRING', description: 'sa lecture en kana' },
          base: { type: 'STRING', description: 'forme du dictionnaire si elle diffère (verbes, adjectifs), sinon vide' },
          baseR: { type: 'STRING', description: 'lecture en kana de la forme du dictionnaire' },
          fr: { type: 'STRING', description: 'sens en français, très court ; vide pour la ponctuation' },
          g: { type: 'STRING', description: 'forme grammaticale ou rôle, très court (« particule : lieu », « passé poli », « 〜たい : vouloir ») ; sinon vide' },
        },
        required: ['s', 'r'],
      },
    },
  },
  required: ['words'],
}

async function gloss(b: { text: string }) {
  const res = await generate('text', {
    systemInstruction: { parts: [{ text: "Découpe la phrase japonaise donnée en mots, dans l'ordre, pour un apprenant francophone : chaque morceau garde exactement l'écriture de la phrase, et mis bout à bout ils redonnent toute la phrase (ponctuation comprise, en morceaux à part). Garde un verbe ou un adjectif avec sa terminaison (食べたい = un seul morceau), et chaque particule à part. Jamais de rōmaji." }] },
    contents: [{ role: 'user', parts: [{ text: String(b.text ?? '').slice(0, 300) }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: GLOSS_SCHEMA, temperature: 0, maxOutputTokens: 2048 },
  }, true)
  const raw = res?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '{}'
  return JSON.parse(raw)
}

async function reading(b: { text: string }) {
  const res = await generate('text', {
    systemInstruction: { parts: [{ text: "Réécris le texte japonais donné entièrement en kana (hiragana, katakana pour les mots étrangers), sans rien ajouter ni enlever, ponctuation gardée. Réponds avec le texte seul." }] },
    contents: [{ role: 'user', parts: [{ text: b.text.slice(0, 600) }] }],
    generationConfig: { temperature: 0, maxOutputTokens: 2048 },
  }, true)
  return { kana: (res?.candidates?.[0]?.content?.parts?.[0]?.text ?? '').trim() }
}

async function liveToken(uid: string, b: { system: string; voice?: string; ptt?: boolean; resume?: boolean; handle?: string }) {
  const m = await models()
  if (!m.live) throw new Error('Aucun modèle Gemini Live disponible pour ta clé.')
  const left = CAP_SEC() - (await usedSec(uid))
  if (left < 60) return { capped: true }
  const minutes = Math.min(14, Math.floor(left / 60))
  const now = Date.now()
  const config = liveConfig({ system: b.system, voice: b.voice || 'Puck', ptt: !!b.ptt })
  const base = { uses: 1, expireTime: new Date(now + (minutes + 2) * 60_000).toISOString(), newSessionExpireTime: new Date(now + 2 * 60_000).toISOString() }
  // Réglages de la séance : envoyés par l'app au début de la connexion, et verrouillés dans le jeton quand Google l'accepte.
  const setup = {
    setup: {
      model: `models/${m.live}`,
      generationConfig: { responseModalities: config.responseModalities, speechConfig: config.speechConfig },
      systemInstruction: config.systemInstruction,
      tools: config.tools,
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      contextWindowCompression: config.contextWindowCompression,
      realtimeInputConfig: config.realtimeInputConfig,
      // Voiture : Google garde le fil 2 h, pour reprendre la même conversation après une coupure
      ...(b.resume ? { sessionResumption: b.handle ? { handle: String(b.handle) } : {} } : {}),
    },
  }
  // En REST, le champ de verrouillage s'appelle « bidiGenerateContentSetup » (doc Google, v1beta).
  // Si Google le refuse, on retombe sur un jeton simple (une seule utilisation, quelques minutes).
  const tries = [{ ...base, bidiGenerateContentSetup: setup.setup }, base]
  let lastErr = ''
  for (const body of tries) {
    const r = await fetch(`${API}/auth_tokens`, { method: 'POST', headers: { 'x-goog-api-key': KEY(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const txt = await r.text()
    if (r.ok) {
      const j = JSON.parse(txt)
      const token = j.name ?? j.token?.name
      if (token) return { wsUrl: `${WS_CONSTRAINED}?access_token=${encodeURIComponent(token)}`, setup, model: m.live, maxSec: minutes * 60 }
    }
    if (r.status === 429) throw new Error(QUOTA_MSG)
    lastErr = `${r.status} ${txt.slice(0, 300)}`
  }
  throw new Error(`Jeton Gemini Live refusé : ${lastErr}`)
}

const LIGHT = new Set(['translate', 'reading', 'gloss', 'hints', 'check'])
function jwtUser(jwt: string): string | null {
  try {
    const p = JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (p.role !== 'authenticated' || !p.sub || (p.exp && p.exp * 1000 < Date.now())) return null
    return String(p.sub)
  } catch { return null }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const b = await req.json().catch(() => ({}))
    const action = String(b.action ?? '')
    // v1.45.3 : pour les petites actions (traduction, kana, mots, idées, correcteur), la signature du jeton
    // est déjà vérifiée par Supabase (verify_jwt) : on lit l'utilisateur dans le jeton, sans aller-retour de plus
    const uid = LIGHT.has(action) ? jwtUser(jwt) : (await admin.auth.getUser(jwt)).data?.user?.id
    if (!uid) return json({ error: 'Connecte-toi à ton compte Kioku (Réglages → Synchronisation).' }, 401)

    if (action === 'status') {
      const used = await usedSec(uid)
      let ok = !!KEY()
      let m: { live: string | null; text: string | null; tts: string | null } = { live: null, text: null, tts: null }
      let err = ''
      if (ok) {
        try { m = await models() } catch (e) { ok = false; err = String(e instanceof Error ? e.message : e) }
      }
      return json({ ready: ok && !!(m.live || m.text), hasKey: !!KEY(), models: m, usedSec: used, capSec: CAP_SEC(), error: err || undefined })
    }
    if (!KEY()) return json({ error: 'Clé Gemini manquante : ajoute le secret GEMINI_API_KEY dans Supabase.' }, 400)

    if (action === 'token') return json(await liveToken(uid, b))
    if (action === 'usage') return json({ usedSec: await addSec(uid, Number(b.sec)), capSec: CAP_SEC() })

    if (action === 'strict') {
      if (CAP_SEC() - (await usedSec(uid)) < 30) return json({ capped: true })
      const out = await strictTurn(b)
      const used = await addSec(uid, Number(b.sec) || 8)
      return json({ ...out, usedSec: used, capSec: CAP_SEC() })
    }
    if (action === 'tts') return json(await tts(b))
    if (action === 'reading') return json(await reading(b))
    if (action === 'hints') return json(await hints(b))
    if (action === 'translate') return json(await translate(b))
    if (action === 'check') return json(await check(b))
    if (action === 'gloss') return json(await gloss(b))
    return json({ error: 'Action inconnue.' }, 400)
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
