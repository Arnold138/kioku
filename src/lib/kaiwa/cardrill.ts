// v1.46 — Voiture : les phrases à réviser quand le réseau manque, en rapport avec la scène jouée.
import sentencesJson from '../../data/sentences.json'
import type { DrillCard } from './car'

const THEMES: Record<string, string[]> = {
  'resto-kyoto': ['Commander'],
  'ryokan-hakone': ['Hôtel', 'Onsen'],
  'gare-shinkansen': ['Gare', 'Transports'],
  konbini: ['Courses', 'Achats'],
  'chemin-kyoto': ['Demander', 'Visites'],
  pharmacie: ['Santé', 'Problèmes'],
  'objet-perdu': ['Problèmes', 'Gare'],
  'osaka-takoyaki': ['Commander', 'Visites'],
  aeroport: ['Aéroport', 'Transports'],
  taxi: ['Transports', 'Demander'],
  valise: ['Hôtel', 'Voyage'],
  ramen: ['Commander', 'Nourriture'],
  izakaya: ['Commander', 'Nourriture'],
  sushi: ['Commander', 'Nourriture'],
  cafe: ['Commander', 'Comparer'],
  hotel: ['Hôtel', 'Problèmes'],
  sento: ['Onsen', 'Demander'],
  temple: ['Visites', 'Demander'],
  kimono: ['Achats', 'Visites'],
  the: ['Visites', 'Salutations'],
  vetements: ['Achats', 'Comparer'],
  akihabara: ['Achats', 'Courses'],
  bar: ['Rencontre', 'Présentation'],
  sport: ['Rencontre', 'Demander'],
  train: ['Rencontre', 'Transports'],
  auberge: ['Rencontre', 'Voyage'],
  famille: ['Rencontre', 'Maison', 'Salutations'],
  ecoliers: ['Rencontre', 'Présentation'],
  langue: ['Rencontre', 'Présentation', 'Étude'],
  parc: ['Rencontre', 'Quotidien'],
  karaoke: ['Rencontre', 'Rendez-vous'],
  'cours-cuisine': ['Nourriture', 'Demander'],
  voisin: ['Rencontre', 'Maison', 'Salutations'],
  appartement: ['Maison', 'Comparer', 'Demander'],
  coiffeur: ['Rencontre', 'Rendez-vous'],
  bureau: ['Travail', 'Présentation', 'Rencontre'],
  nara: ['Visites', 'Demander'],
  velo: ['Visites', 'Transports'],
  pruniers: ['Visites', 'Rencontre'],
}
const EVERYDAY = ['Quotidien', 'Rencontre', 'Voyage']

/** Phrases faciles (N5 et N4) de la scène, mélangées : à chaque tunnel, d'autres phrases. */
export function drillCards(sceneId: string, random: () => number = Math.random): DrillCard[] {
  const themes = THEMES[sceneId] ?? EVERYDAY
  const list = (sentencesJson as Array<DrillCard & { lvl: string; theme: string }>).filter((s) => themes.includes(s.theme) && s.lvl !== 'N3')
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  // v1.63 : au volant, les phrases courtes d'abord (elles se retiennent en une écoute)
  const short = (s: DrillCard) => s.kana.replace(/\s/g, '').length <= 14
  return [...list.filter(short), ...list.filter((s) => !short(s))].map(({ jp, kana, fr }) => ({ jp, kana, fr }))
}
