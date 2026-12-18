import { downloadVoices, onVoiceProgress, voiceProgress, type VoiceProgress } from '../lib/voicecache'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useStore, getBackup } from '../lib/store'
import { Segmented, Stepper, Toggle } from './ui'
import { fetchRemoteSnapshot, getStoredConfig, hasEnvConfig, listRemoteSnapshots, reconnect, saveConfig, signIn, signOut, signUp, syncNow, type RemoteSnap } from '../lib/sync'
import { getLocal, listLocal, saveLocal, type SnapMeta } from '../lib/snapshots'
import { canSpeak, japaneseVoices, speak } from '../lib/tts'
import type { Settings as SettingsT } from '../lib/state'
import { JT_BASE_DAYS, JT_STEPS, appMinutes, fmtHours, japaneseTime } from '../lib/jtime'

/** v1.27 : où en est le téléchargement des voix (écoute sans réseau). */
function OfflineVoices() {
  const [p, setP] = useState<VoiceProgress>(voiceProgress)
  useEffect(() => onVoiceProgress(setP), [])
  const pct = p.total ? Math.floor((p.done / p.total) * 100) : 0
  const ready = p.total > 0 && p.done >= p.total
  return (
    <Row
      title="Voix sans réseau"
      sub={ready ? `Toutes les voix sont sur le téléphone (${p.total.toLocaleString('fr-FR')} sons) : l'écoute marche sans Internet.`
        : p.total ? `${p.done.toLocaleString('fr-FR')} / ${p.total.toLocaleString('fr-FR')} sons (${pct} %)${p.running ? ' · téléchargement…' : ' · reprend dès qu\'il y a du réseau'}`
          : 'La voix japonaise et la voix française (~50 Mo) se téléchargent une fois, en arrière-plan.'}
    >
      {ready ? <span className="chip">✓</span> : <button className="btn" disabled={p.running} onClick={() => void downloadVoices()}>{p.running ? '…' : 'Télécharger'}</button>}
    </Row>
  )
}

/**
 * v1.30 — Temps total estimé à apprendre le japonais (pour se repérer).
 * Départ estimé depuis le 1er septembre + séances ajoutées à la main. Le temps dans Kioku est montré à part, sans s'additionner.
 */
function JapaneseTime() {
  const state = useStore((s) => s.state)
  const add = useStore((s) => s.addJpTime)
  const undo = useStore((s) => s.undoJpTime)
  const [open, setOpen] = useState(false)
  const jt = japaneseTime(state.ach)
  const last = jt.entries[0]
  const when = (t: number) => new Date(t).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
  return (
    <div className="list">
      <button className="list-row tap" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="grow">
          <div style={{ fontWeight: 600 }}>Temps total de japonais</div>
          <div className="muted small">Estimation, pour te repérer</div>
        </span>
        <span className="jt-total tnum">{fmtHours(jt.total)}</span>
        <span className="muted" aria-hidden="true" style={{ transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }}>›</span>
      </button>
      {open && (
        <div className="jt-body">
          <div className="jt-lines small">
            <div><span className="grow">Depuis le 1er septembre</span><b className="tnum">{fmtHours(jt.base)}</b></div>
            <p className="muted">{JT_BASE_DAYS} jours × 45 min : du lundi au vendredi jusqu'au 9 décembre, moins ~10 % de jours sautés.</p>
            <div><span className="grow">Séances ajoutées</span><b className="tnum">{fmtHours(jt.added)}</b></div>
          </div>
          <div className="jt-add">
            {JT_STEPS.map((m) => <button key={m} className="chip btn-chip" onClick={() => add(m)}>+{m === 60 ? '1 h' : `${m} min`}</button>)}
          </div>
          {last && (
            <button className="jt-undo" onClick={undo}>Annuler le dernier ajout (+{fmtHours(last.min)}, {when(last.t)})</button>
          )}
          <p className="muted small jt-app">Pour info, temps passé dans Kioku : <b className="tnum">{fmtHours(appMinutes(state))}</b> (déjà compris dans tes séances, il ne s'ajoute pas).</p>
        </div>
      )}
    </div>
  )
}

/** Voix japonaise (v1.10) : lecture au verso, voix et vitesse. */
function VoiceSettings({ s, update }: { s: SettingsT; update: (p: Partial<SettingsT>) => void }) {
  const [voices, setVoices] = useState<string[]>(() => japaneseVoices().map((v) => v.name))
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return
    const h = () => setVoices(japaneseVoices().map((v) => v.name))
    h()
    speechSynthesis.addEventListener?.('voiceschanged', h)
    return () => speechSynthesis.removeEventListener?.('voiceschanged', h)
  }, [])
  if (!canSpeak()) {
    return <div className="list"><Row title="Voix japonaise" sub="La synthèse vocale n'est pas disponible sur cet appareil." ><span /></Row></div>
  }
  return (
    <div className="list">
      <OfflineVoices />
      <Row title="Lire le verso automatiquement" sub="Quand tu retournes la carte, tu entends le mot ; 🔊 pour réécouter"><Toggle on={s.speakBack ?? true} onChange={(v) => update({ speakBack: v })} /></Row>
      <Row title="Lire aussi le recto" sub="Sur les cartes japonais → français, la voix lit le mot avant que tu répondes"><Toggle on={s.autoPlay} onChange={(v) => update({ autoPlay: v })} /></Row>
      <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
        <div style={{ fontWeight: 600 }}>Vitesse</div>
        <Segmented value={String(s.voiceRate ?? 0.85)} onChange={(v) => update({ voiceRate: Number(v) })} options={[['0.7', 'Lente'], ['0.85', 'Normale'], ['1', 'Naturelle']]} />
      </div>
      <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
        <div>
          <div style={{ fontWeight: 600 }}>Voix</div>
          <div className="muted small">Sur iPhone, les voix « améliorées » se téléchargent gratuitement : Réglages → Accessibilité → Contenu énoncé → Voix → Japonais</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <select className="select grow" value={s.voiceName ?? ''} onChange={(e) => update({ voiceName: e.target.value })} aria-label="Voix japonaise">
            <option value="">Automatique</option>
            {voices.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <button className="btn plain" style={{ padding: '8px 14px', fontSize: 14 }} onClick={() => void speak('こんにちは。きょうも がんばりましょう。')}>🔊 Tester</button>
        </div>
      </div>
    </div>
  )
}

function Row({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="list-row">
      <div className="grow">
        <div style={{ fontWeight: 600 }}>{title}</div>
        {sub && <div className="muted small">{sub}</div>}
      </div>
      {children}
    </div>
  )
}

function SyncCard() {
  const sync = useStore((s) => s.sync)
  const cfg = getStoredConfig()
  const envCfg = hasEnvConfig()
  const [url, setUrl] = useState(cfg?.url ?? '')
  const [key, setKey] = useState(cfg?.key ?? '')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState<{ t: 'err' | 'ok'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [editCfg, setEditCfg] = useState(!cfg)
  const signedIn = sync.status !== 'off' && !!sync.email

  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true)
    setMsg(null)
    const err = await fn()
    setBusy(false)
    if (err) setMsg({ t: 'err', text: err })
    else setMsg({ t: 'ok', text: 'Connecté et synchronisé ✓' })
  }

  if (signedIn) {
    const label = { idle: 'En attente', syncing: 'Synchronisation…', ok: 'Synchronisé', error: 'Erreur', off: '' }[sync.status]
    return (
      <div className="list">
        <Row title={sync.email ?? ''} sub={sync.status === 'error' ? sync.message : sync.last ? `${label} · ${new Date(sync.last).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : label}>
          <span style={{ fontSize: 22 }}>{sync.status === 'ok' ? '✅' : sync.status === 'error' ? '⚠️' : '🔄'}</span>
        </Row>
        <div className="list-row" style={{ gap: 10 }}>
          <button className="btn plain grow" onClick={() => void syncNow()}>Synchroniser</button>
          <button className="btn danger grow" onClick={() => void signOut()}>Se déconnecter</button>
        </div>
      </div>
    )
  }

  return (
    <div className="card stack" style={{ gap: 12 }}>
      <p className="muted small" style={{ margin: 0 }}>
        Crée un compte gratuit pour retrouver ta progression sur ton téléphone et ton PC. L'app fonctionne aussi sans compte (données locales).
      </p>
      {!envCfg && editCfg && (
        <>
          <div className="field"><label>URL du projet Supabase</label><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" autoCapitalize="off" /></div>
          <div className="field"><label>Clé « anon public »</label><input value={key} onChange={(e) => setKey(e.target.value)} placeholder="eyJhbGciOi…" autoCapitalize="off" /></div>
          <button className="btn ghost" disabled={!url.trim() || !key.trim()} onClick={() => { saveConfig({ url: url.trim(), key: key.trim() }); setEditCfg(false); void reconnect() }}>Enregistrer la configuration</button>
        </>
      )}
      {(envCfg || !editCfg) && (
        <>
          <div className="field"><label>E-mail</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoCapitalize="off" autoComplete="email" /></div>
          <div className="field"><label>Mot de passe</label><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></div>
          <div className="row">
            <button className="btn grow" disabled={busy || !email || pw.length < 6} onClick={() => run(() => signIn(email.trim(), pw))}>Connexion</button>
            <button className="btn plain grow" disabled={busy || !email || pw.length < 6} onClick={() => run(() => signUp(email.trim(), pw))}>Créer un compte</button>
          </div>
          {!envCfg && <button className="known-btn" onClick={() => setEditCfg(true)}>Modifier la configuration Supabase</button>}
        </>
      )}
      {msg && <div className={msg.t === 'err' ? 'err' : 'ok'}>{msg.text}</div>}
    </div>
  )
}

const KIND_LABEL: Record<SnapMeta['kind'], string> = { auto: 'Automatique', manuel: 'Manuelle', 'avant-restauration': 'Avant une restauration' }
const fmtDate = (t: number) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

/** Historique : points de restauration locaux (toujours) + copies hebdomadaires du cloud (si la table existe). */
function Snapshots() {
  const { state, restoreSnapshot } = useStore()
  const [local, setLocal] = useState<SnapMeta[]>([])
  const [remote, setRemote] = useState<RemoteSnap[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const sync = useStore((st) => st.sync)

  const refresh = useCallback(async () => {
    setLocal(await listLocal())
    setRemote(await listRemoteSnapshots())
  }, [])
  useEffect(() => {
    void refresh()
  }, [refresh, sync.status])

  const create = async () => {
    setBusy(true)
    const ok = await saveLocal(state, 'manuel')
    setNote(ok ? 'Point de restauration créé ✓' : 'Impossible de créer le point (stockage indisponible).')
    await refresh()
    setBusy(false)
  }
  const doRestore = async (json: string | null, label: string) => {
    if (!json) return setNote('Copie introuvable.')
    if (!confirm(`Revenir à la copie du ${label} ? Tes cartes reprendront l'état de cette copie. Un point « avant restauration » est créé juste avant, pour pouvoir annuler.`)) return
    setBusy(true)
    await saveLocal(state, 'avant-restauration')
    const ok = restoreSnapshot(json)
    setNote(ok ? `Restauré : ${label} ✓` : 'Copie illisible, rien n\'a été modifié.')
    await refresh()
    setBusy(false)
  }

  return (
    <div className="list">
      <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
        <div style={{ fontWeight: 600 }}>Points de restauration</div>
        <div className="muted small">Une copie automatique par semaine, gardée sur cet appareil. Tu peux en créer une avant un gros changement.</div>
      </div>
      {local.map((sn) => (
        <div key={sn.id} className="list-row" style={{ gap: 10 }}>
          <div className="grow">
            <div style={{ fontWeight: 600 }}>{fmtDate(sn.t)}</div>
            <div className="muted small tnum">{KIND_LABEL[sn.kind]} · {sn.cards} cartes vues · {sn.reviews} révisions</div>
          </div>
          <button className="btn plain" disabled={busy} style={{ padding: '8px 14px', fontSize: 14 }} onClick={async () => doRestore((await getLocal(sn.id))?.data ?? null, fmtDate(sn.t))}>Restaurer</button>
        </div>
      ))}
      {remote && remote.length > 0 && (
        <>
          <div className="list-row"><div className="muted small caps">Dans ton compte cloud</div></div>
          {remote.map((r) => (
            <div key={r.taken_on} className="list-row" style={{ gap: 10 }}>
              <div className="grow">
                <div style={{ fontWeight: 600 }}>Semaine du {new Date(r.taken_on).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                <div className="muted small tnum">{r.cards} cartes vues</div>
              </div>
              <button className="btn plain" disabled={busy} style={{ padding: '8px 14px', fontSize: 14 }} onClick={async () => doRestore(await fetchRemoteSnapshot(r.taken_on), r.taken_on)}>Restaurer</button>
            </div>
          ))}
        </>
      )}
      <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
        <button className="btn ghost" disabled={busy} onClick={() => void create()}>＋ Créer un point de restauration</button>
        {sync.email && remote === null && (
          <div className="muted small">Pour garder aussi l'historique dans ton compte cloud, exécute une fois le fichier <b>supabase/snapshots.sql</b> dans Supabase (facultatif).</div>
        )}
        {note && <div className="ok small">{note}</div>}
      </div>
    </div>
  )
}

export function Settings() {
  const { state, updateSettings, exportJson, importJson, resetAll } = useStore()
  const s = state.settings
  const fileRef = useRef<HTMLInputElement>(null)
  const [note, setNote] = useState('')

  const doExport = () => {
    const blob = new Blob([exportJson()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `kioku-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  const doBackup = () => {
    const raw = getBackup()
    if (!raw) return
    const blob = new Blob([raw], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'kioku-copie-avant-mise-a-jour.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  const hasBackup = !!getBackup()
  const doImport = async (f: File | undefined) => {
    if (!f) return
    const ok = importJson(await f.text())
    setNote(ok ? 'Sauvegarde importée et fusionnée ✓' : 'Fichier invalide.')
  }

  return (
    <div className="stack">
      <div>
        <h1 className="large-title">Réglages</h1>
        <p className="subtitle">Ajuste Kioku à ton rythme.</p>
      </div>

      <div>
        <div className="section-title" style={{ marginTop: 0 }}>Objectifs</div>
        <div className="list">
          <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600 }}>Nouveaux mots / jour</div>
              <div className="muted small">{s.newAuto === false ? 'Toujours le même nombre chaque jour' : 'Auto : entre 3 et 20 selon tes révisions en attente et ta réussite des 7 derniers jours'}</div>
            </div>
            <Segmented value={s.newAuto === false ? 'fixe' : 'auto'} onChange={(v) => updateSettings({ newAuto: v === 'auto' })} options={[['auto', 'Auto (recommandé)'], ['fixe', 'Fixe']]} />
          </div>
          {s.newAuto === false && <Row title="Nombre fixe" sub="Mots et phrases découverts chaque jour"><Stepper value={s.newPerDay} min={0} max={100} step={5} onChange={(v) => updateSettings({ newPerDay: v })} /></Row>}
          <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600 }}>Nouvelles phrases par manche</div>
              <div className="muted small">Le reste des nouvelles cartes, ce sont des mots</div>
            </div>
            <Segmented value={String(s.newSentPerRound ?? 2)} onChange={(v) => updateSettings({ newSentPerRound: Number(v) })} options={[['1', '1'], ['2', '2']]} />
          </div>
          <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600 }}>Révisions max / jour</div>
              <div className="muted small">Les cartes en trop sont reportées au lendemain : les plus difficiles passent en premier</div>
            </div>
            <Segmented value={String(s.reviewsPerDay)} onChange={(v) => updateSettings({ reviewsPerDay: Number(v) })} options={[['10', '10'], ['20', '20'], ['30', '30'], ['50', '50'], ['100', '100'], ['0', 'Illimité']]} />
          </div>
          <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600 }}>Mémoire visée</div>
              <div className="muted small">Tes chances de te souvenir d'une carte le jour où elle revient. Plus bas = moins de révisions, mais un peu plus d'oublis</div>
            </div>
            <Segmented value={String(s.retention ?? 0.9)} onChange={(v) => updateSettings({ retention: Number(v) })} options={[['0.85', '85 %'], ['0.9', '90 %'], ['0.95', '95 %']]} />
          </div>
          <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600 }}>Cartes par manche</div>
              <div className="muted small">La séance est coupée en petites manches : les ratés reviennent dans la manche, puis une pause pour continuer ou arrêter</div>
            </div>
            <Segmented value={String(s.chunk ?? 10)} onChange={(v) => updateSettings({ chunk: Number(v) })} options={[['5', '5'], ['10', '10'], ['15', '15'], ['20', '20'], ['0', 'Tout']]} />
          </div>
          <Row title="Phrases à trous" sub="Une phrase avec 1 ou 2 blocs manquants : tu choisis les bons blocs. Désactivé : la phrase en japonais, tu retournes la carte"><Toggle on={s.sentenceBlocks ?? true} onChange={(v) => updateSettings({ sentenceBlocks: v })} /></Row>
          <Row title="Objectif quotidien" sub="Cartes à réviser pour garder ta série"><Stepper value={s.goal} min={5} max={200} step={5} onChange={(v) => updateSettings({ goal: v })} /></Row>
          <Row title="Cartes dans l'autre sens" sub="Le sens en français → le mot en japonais (carte à retourner), débloqué quand tu reconnais le mot"><Toggle on={s.production} onChange={(v) => updateSettings({ production: v })} /></Row>
          {s.production && <Row title="Production / jour"><Stepper value={s.prodPerDay} min={0} max={40} step={2} onChange={(v) => updateSettings({ prodPerDay: v })} /></Row>}
        </div>
      </div>

      <div>
        <div className="section-title">Affichage</div>
        <div className="list">
          <Row title="Retirer l'aide peu à peu" sub="Sur les cartes solides, le rōmaji (≥ 21 j) puis le kana (≥ 60 j) disparaissent ; un tap les affiche"><Toggle on={s.fade} onChange={(v) => updateSettings({ fade: v })} /></Row>
          <Row title="Gestes sur la carte" sub="Glisse la carte retournée : à droite « Bien », à gauche « Oublié »"><Toggle on={s.swipe} onChange={(v) => updateSettings({ swipe: v })} /></Row>
          <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600 }}>Lecture sur le recto</div>
              <div className="muted small">Kana + rōmaji sous le kanji</div>
            </div>
            <Segmented value={s.reading} onChange={(v) => updateSettings({ reading: v })} options={[['always', 'Toujours'], ['tap', 'Au toucher'], ['never', 'Jamais']]} />
          </div>
          <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
            <div style={{ fontWeight: 600 }}>Thème</div>
            <Segmented value={s.theme} onChange={(v) => updateSettings({ theme: v })} options={[['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']]} />
          </div>
          <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600 }}>Accueil</div>
              <div className="muted small">Ta chambre d'étude avec Yuki, ou le village</div>
            </div>
            <Segmented value={s.home ?? 'chambre'} onChange={(v) => updateSettings({ home: v })} options={[['chambre', 'Chambre'], ['village', 'Village']]} />
          </div>
          <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600 }}>Ciel</div>
              <div className="muted small">Auto : suit le soleil à Valence pour la chambre (jour, crépuscule, nuit), l'heure pour le village</div>
            </div>
            <Segmented value={s.sky ?? 'auto'} onChange={(v) => updateSettings({ sky: v })} options={[['auto', 'Auto'], ['aube', 'Aube'], ['jour', 'Jour'], ['nuit', 'Nuit']]} />
          </div>
          <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600 }}>Météo de la chambre</div>
              <div className="muted small">Auto : la vraie météo à Valence (pluie sur la vitre seulement quand il pleut)</div>
            </div>
            <Segmented value={s.weather ?? 'auto'} onChange={(v) => updateSettings({ weather: v })} options={[['auto', 'Auto'], ['pluie', 'Pluie'], ['nuages', 'Nuages'], ['clair', 'Clair']]} />
          </div>
        </div>
      </div>

      <div>
        <div className="section-title">Voix japonaise</div>
        <VoiceSettings s={s} update={updateSettings} />
      </div>

      <div>
        <div className="section-title">Mon japonais</div>
        <JapaneseTime />
      </div>

      <div>
        <div className="section-title">Synchronisation</div>
        <SyncCard />
      </div>

      <div>
        <div className="section-title">Historique des sauvegardes</div>
        <Snapshots />
      </div>

      <div>
        <div className="section-title">Données</div>
        <div className="list">
          <button className="list-row tap" onClick={doExport}><span className="grow" style={{ fontWeight: 600 }}>Exporter une sauvegarde (.json)</span></button>
          {hasBackup && <button className="list-row tap" onClick={doBackup}><span className="grow"><div style={{ fontWeight: 600 }}>Télécharger la copie de sécurité</div><div className="muted small">Faite automatiquement avant la dernière mise à jour</div></span></button>}
          <button className="list-row tap" onClick={() => fileRef.current?.click()}><span className="grow" style={{ fontWeight: 600 }}>Importer une sauvegarde</span></button>
          <button className="list-row tap" onClick={() => { if (confirm('Tout effacer sur cet appareil ? (Ta sauvegarde cloud reste, elle se resynchronisera.)')) resetAll() }}><span className="grow" style={{ fontWeight: 600, color: 'var(--red)' }}>Réinitialiser cet appareil</span></button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void doImport(e.target.files?.[0])} />
        {note && <p className="ok" style={{ margin: '8px 6px' }}>{note}</p>}
      </div>

      <p className="muted small" style={{ textAlign: 'center', margin: '14px 20px 0', lineHeight: 1.5 }}>
        Kioku 記憶 · Vocabulaire : listes JLPT ouvertes (jamsinclair/open-anki-jlpt-decks) et fréquences JMdict (© EDRDG, CC BY-SA 4.0). Tracés des kanji : KanjiVG (© Ulrich Apel, CC BY-SA 3.0). Traductions françaises rédigées pour cette app.
      </p>
    </div>
  )
}
