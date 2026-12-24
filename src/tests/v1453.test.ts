import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import { asksExplain, isFrench, saysDone, wantsHelp } from '../lib/kaiwa/struggle'
import { explainNote, helpNote } from '../lib/kaiwa/prompt'
import { DROPPED_MSG } from '../lib/kaiwa/session'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import kaiwaSrc from '../components/Kaiwa.tsx?raw'
import sessionSrc from '../lib/kaiwa/session.ts?raw'
import audioSrc from '../lib/kaiwa/audio.ts?raw'
import storeSrc from '../lib/store.ts?raw'

describe('v1.45.3 — version et sauvegarde', () => {
  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.(4[5-9]|[5-9]\d)\./)
    expect(APP_VERSION).toBe(pkg.version)
  })
  it('copie de sécurité avant la 1.45.3, format inchangé', () => {
    expect(storeSrc).toContain("'kioku:backup:avant-v1.45.3'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP453) ?? safeGet(LS_BACKUP452)')
    expect(storeSrc).toContain("'kioku:v1'")
  })
})

describe('v1.45.3 — le son revient au retour dans l\'app', () => {
  it('le son et le micro sont relancés (iPhone « interrupted »)', () => {
    expect(audioSrc).toContain("(this.ctx.state as string) !== 'running'")
    expect(sessionSrc).toContain('async wake()')
    expect(kaiwaSrc).toContain("addEventListener('visibilitychange', back)")
    expect(kaiwaSrc).toContain('setMicAudioSession(true)')
  })
  it('connexion coupée pendant l\'absence → « Reprendre »', () => {
    expect(DROPPED_MSG).toContain('Reprendre')
    expect(sessionSrc).toContain('this.stop(DROPPED_MSG)')
    expect(kaiwaSrc).toContain("snap.dropped ? 'Reprendre' : 'Réessayer'")
  })
})

describe('v1.45.3 — ses questions en français', () => {
  it('reconnaît ses demandes d\'aide', () => {
    for (const t of ["j'ai pas compris", 'est-ce que je le prononce bien ?', 'ça veut dire quoi ?', 'comment on dit merci ?', "c'est correct ce que j'ai dit ?", 'tu peux répéter', 'je comprends pas']) expect(wantsHelp(t)).toBe(true)
  })
  it('toute phrase en français compte, pas le japonais', () => {
    expect(isFrench("attends je sais pas ce que tu dis")).toBe(true)
    expect(isFrench('ピザをください')).toBe(false)
    expect(isFrench('pizza o kudasai')).toBe(false)
    expect(isFrench('OK')).toBe(false)
    expect(wantsHelp('すみません、水をください')).toBe(false)
  })
  it('« c\'est bon » reste le code pour reprendre', () => {
    expect(saysDone("c'est bon")).toBe(true)
    expect(asksExplain("c'est bon")).toBe(false)
  })
  it('Sora répond à sa question, en français, et reprend la fin des verbes', () => {
    const n = explainNote(undefined, true, { question: 'est-ce que je le prononce bien ?', sora: '何を食べましたか？', mine: 'ラーメンを食べま' })
    expect(n).toBe(helpNote(undefined, { question: 'est-ce que je le prononce bien ?', sora: '何を食べましたか？', mine: 'ラーメンを食べま' }))
    expect(n).toContain('est-ce que je le prononce bien ?')
    expect(n).toContain('UNIQUEMENT EN FRANÇAIS')
    expect(n).toContain('FIN des verbes')
    expect(n).toContain('sans note')
    expect(n).toContain('c\'est bon')
    expect(n).toContain('Ne continue PAS la scène')
  })
  it('Sora attend la fin de sa question avant de répondre', () => {
    expect(sessionSrc).toContain('this.helpPending = true')
    expect(sessionSrc).toContain('if (this.helpPending && !this.s.explaining && !this.turnActed)')
  })
})

describe('v1.45.3 — idées et traduction', () => {
  it('les idées se rabattent', () => {
    expect(kaiwaSrc).toContain('kw-hints-grip')
    expect(kaiwaSrc).toContain('kw-hints-pill')
    expect(kaiwaSrc).toContain('e.clientY - y0.current > 40')
  })
  it('FR coché : idées, Sora au fil de l\'eau, et sa propre phrase', () => {
    expect(kaiwaSrc).toContain("fr={prefs.fr !== 'off'}")
    expect(kaiwaSrc).toContain('function useLiveFr(')
    expect(kaiwaSrc).toContain('<MeFr line={meLine} />')
  })
  it('serveur : pas d\'aller-retour de plus pour les petites actions', () => {
    expect(server).toContain("const LIGHT = new Set(['translate', 'reading', 'gloss', 'hints', 'check', 'evaluate'])")
    expect(server).toContain('(await admin.auth.getUser(jwt))')
  })
})
