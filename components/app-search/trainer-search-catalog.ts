import type { Ionicons } from "@expo/vector-icons";

type IconName = keyof typeof Ionicons.glyphMap;

export type AppSearchItem = {
  id: string;
  title: string;
  detail: string;
  icon: IconName;
  route: string;
  params?: Record<string, string>;
  keywords: string[];
};

/** Funções do personal. Só rotas presentes em TRAINER_ROUTES (services/auth-store.ts). */
export const TRAINER_SEARCH_CATALOG: AppSearchItem[] = [
  { id: "new-student", title: "Novo aluno", detail: "Cadastrar e gerenciar alunos", icon: "person-add-outline", route: "/students", keywords: ["cadastrar", "adicionar", "alunos", "clientes", "lista"] },
  { id: "new-workout", title: "Novo treino", detail: "Montar e prescrever treino", icon: "barbell-outline", route: "/training", keywords: ["montar", "prescrever", "ficha", "renovar", "treinos"] },
  { id: "templates", title: "Treinos padrões", detail: "Modelos prontos", icon: "library-outline", route: "/trainer-workout-templates", keywords: ["modelos", "template", "padrao"] },
  { id: "my-exercises", title: "Meus exercícios", detail: "Biblioteca própria", icon: "fitness-outline", route: "/trainer-my-exercises", keywords: ["exercicio", "biblioteca", "video", "movimento"] },
  { id: "exercises", title: "Exercícios", detail: "Catálogo geral", icon: "list-outline", route: "/exercises", keywords: ["catalogo", "movimentos"] },
  { id: "agenda", title: "Agenda", detail: "Hoje e próximos horários", icon: "calendar-outline", route: "/trainer-agenda", keywords: ["horario", "sessao", "calendario", "aula"] },
  { id: "reassessments", title: "Reavaliações", detail: "Vencidas e próximas", icon: "repeat-outline", route: "/trainer-reassessments", keywords: ["reavaliar", "avaliacao"] },
  { id: "assessments", title: "Avaliações", detail: "Avaliações físicas", icon: "clipboard-outline", route: "/assessments", keywords: ["avaliacao", "bioimpedancia", "medidas", "dobras"] },
  { id: "expirations", title: "Vencimentos", detail: "Treinos, avaliações e documentos", icon: "time-outline", route: "/trainer-expirations", keywords: ["vencido", "vencendo", "prazo", "expirar"] },
  { id: "frequency", title: "Ranking de frequência", detail: "Aderência e ausências", icon: "pulse-outline", route: "/trainer-ranking-frequency", keywords: ["rankings", "frequencia", "aderencia", "faltas"] },
  { id: "evolution", title: "Ranking de evolução", detail: "Quem mais evoluiu", icon: "trending-up-outline", route: "/trainer-ranking-evolution", keywords: ["rankings", "evolucao", "progresso"] },
  { id: "messages", title: "Mensagens", detail: "Conversas e avisos", icon: "chatbubbles-outline", route: "/messages", keywords: ["chat", "conversa", "aviso", "whatsapp"] },
  { id: "feedbacks", title: "Feedbacks", detail: "Central de feedbacks e dores", icon: "chatbox-ellipses-outline", route: "/trainer-feedback-hub", keywords: ["dor", "retorno", "comentario", "avaliacao do treino"] },
  { id: "registration-link", title: "Link de cadastro", detail: "Convite para novos alunos", icon: "link-outline", route: "/trainer-registration-link", keywords: ["convite", "compartilhar", "cadastro"] },
  { id: "generate-code", title: "Código de convite", detail: "Gerar código para aluno", icon: "qr-code-outline", route: "/generate-code", keywords: ["codigo", "qr", "convite"] },
  { id: "contacts", title: "Contatos", detail: "Telefones e WhatsApp", icon: "call-outline", route: "/trainer-contacts", keywords: ["telefone", "whatsapp", "agenda de contatos"] },
  { id: "branding", title: "Identidade da consultoria", detail: "Cor, logo e marca", icon: "color-palette-outline", route: "/trainer-branding", keywords: ["cor", "cores", "logo", "marca", "tema", "personalizar", "branding"] },
  { id: "subscription", title: "Assinatura", detail: "Plano e pagamento", icon: "card-outline", route: "/subscription", keywords: ["plano", "pro", "pagamento", "cobranca"] },
  { id: "account-profile", title: "Meu perfil", detail: "Dados da conta", icon: "person-circle-outline", route: "/account-profile", keywords: ["conta", "dados", "senha", "foto", "nome"] },
  { id: "notifications", title: "Notificações", detail: "Alertas recentes", icon: "notifications-outline", route: "/notifications", keywords: ["alertas", "avisos"] },
  { id: "timer", title: "Cronômetro", detail: "Timer de descanso", icon: "stopwatch-outline", route: "/timer", keywords: ["timer", "descanso", "tempo"] },
  { id: "privacy", title: "Privacidade", detail: "Política de privacidade", icon: "shield-checkmark-outline", route: "/privacy-policy", keywords: ["lgpd", "dados", "politica"] },
];

export function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}
