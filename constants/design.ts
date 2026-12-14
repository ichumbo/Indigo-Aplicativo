/**
 * Medidas únicas do app: telas novas e revisadas usam só estes valores.
 * Antes havia 8 opacidades de toque e 10 raios de canto diferentes.
 */
export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const type = {
  caption: { fontSize: 12, lineHeight: 16 },
  body: { fontSize: 15, lineHeight: 22 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: "800" as const },
  heading: { fontSize: 24, lineHeight: 30, fontWeight: "800" as const },
} as const;
export const motion = {
  /** escala ao pressionar cards e botões */
  pressScale: 0.97,
  /** opacidade de toque padrão (TouchableOpacity) */
  pressOpacity: 0.8,
  enterMs: 260,
  staggerMs: 40,
} as const;
