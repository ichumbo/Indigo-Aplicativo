/**
 * Frase do dia na tela do aluno. O personal pode fixar a dele na Identidade visual;
 * sem frase própria, gira uma lista curta, a mesma o dia inteiro.
 */
export const DAILY_QUOTES = [
  "Constância vence intensidade que não se repete.",
  "Treino feito é treino que conta. Hoje conta.",
  "Seu corpo responde ao que você faz toda semana, não ao que faz uma vez.",
  "Comece pelo aquecimento. O resto vem junto.",
  "Carga sobe devagar. Disciplina sobe junto.",
  "Descanso também é treino: dormir bem é parte do plano.",
  "Cada série registrada mostra quanto você evoluiu.",
  "Melhor um treino curto do que nenhum.",
  "Técnica primeiro, carga depois.",
  "Você não precisa de motivação todo dia. Precisa do hábito.",
  "O resultado aparece para quem continua depois que a novidade passa.",
  "Hidrate, aqueça, execute. Simples assim.",
  "Se ficou fácil, conte ao seu personal: é hora de evoluir.",
  "Dor de esforço é normal; dor estranha, avise seu personal.",
];

export function dayIndex(date: Date): number {
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const now = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor((now - start) / 86_400_000);
}

export function getDailyQuote(trainerQuote?: string | null, date: Date = new Date()): string {
  const own = (trainerQuote || "").trim();
  if (own) return own;
  return DAILY_QUOTES[dayIndex(date) % DAILY_QUOTES.length];
}
