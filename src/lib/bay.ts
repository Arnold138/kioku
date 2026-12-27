// v1.48 — L'accueil « la baie » : la lumière et le bonjour suivent l'heure. Logique pure (testée).

export type BayLight = 'aube' | 'jour' | 'soir' | 'nuit'

/** Lumière de la baie : le réglage « Ciel » s'il est fixé, sinon l'heure du téléphone. */
export function bayLight(setting: string | undefined, hour: number): BayLight {
  if (setting === 'aube' || setting === 'jour' || setting === 'nuit') return setting
  if (hour < 5 || hour >= 20) return 'nuit'
  return hour < 9 ? 'aube' : hour < 17 ? 'jour' : 'soir'
}

/** Le bonjour japonais du moment. */
export const bayHello = (hour: number): string => (hour >= 5 && hour < 10 ? 'おはよう' : hour >= 10 && hour < 18 ? 'こんにちは' : 'こんばんは')

export type Season = 'hiver' | 'printemps' | 'ete' | 'automne'

/** v1.57 — La saison du décor des révisions, au Japon comme en France : hiver de décembre à février, et ainsi de suite. */
export const seasonOf = (month: number): Season => (['hiver', 'printemps', 'ete', 'automne'] as const)[Math.floor(((month + 1) % 12) / 3)]
