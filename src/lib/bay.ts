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
