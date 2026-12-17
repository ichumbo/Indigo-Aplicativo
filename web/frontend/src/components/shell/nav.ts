import {
  Home,
  Users,
  Dumbbell,
  MessageSquare,
  MessageSquareText,
  CalendarDays,
  Wallet,
  CircleCheckBig,
  Trophy,
  Settings,
  ClipboardList,
  FileStack,
  TrendingUp,
  Library,
  Bell,
  GraduationCap,
  UploadCloud,
  type LucideIcon,
} from 'lucide-react';

export type CounterKey = 'students' | 'attention' | 'expiring' | 'messages' | 'agendaToday' | 'notifications' | 'feedbacks';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Só em itens onde o número pede ação. */
  counter?: CounterKey;
  /** Contador em cor da marca (urgente). */
  alert?: boolean;
  keywords?: string;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
  /** Grupo recolhível (estado salvo em localStorage). */
  collapsible?: boolean;
}

const I = {
  home: { to: '/dashboard', label: 'Início', icon: Home, keywords: 'home hoje painel' },
  students: { to: '/alunos', label: 'Alunos', icon: Users, keywords: 'clientes carteira' },
  agenda: { to: '/agenda', label: 'Agenda', icon: CalendarDays, keywords: 'calendario horarios' },
  messages: { to: '/mensagens', label: 'Mensagens', icon: MessageSquare, counter: 'messages', alert: true, keywords: 'chat conversa' },
  workouts: { to: '/treinos', label: 'Treinos', icon: Dumbbell, counter: 'expiring', keywords: 'fichas planos' },
  feedbacks: { to: '/feedbacks', label: 'Feedbacks', icon: MessageSquareText, counter: 'feedbacks', alert: true, keywords: 'relatos dor retorno pos treino responder' },
  assessments: { to: '/avaliacoes', label: 'Avaliações', icon: ClipboardList, keywords: 'avaliacao fisica' },
  finance: { to: '/financeiro', label: 'Financeiro', icon: Wallet, keywords: 'cobranca pagamentos' },
  checkins: { to: '/checkins', label: 'Check-ins', icon: CircleCheckBig, keywords: 'presenca frequencia' },
  exercises: { to: '/exercicios', label: 'Exercícios', icon: Library, keywords: 'biblioteca' },
  protocols: { to: '/protocolos', label: 'Protocolos', icon: FileStack, keywords: 'dieta suplementacao' },
  evolution: { to: '/evolucao', label: 'Evolução', icon: TrendingUp, keywords: 'progresso cargas' },
  rankings: { to: '/rankings', label: 'Rankings', icon: Trophy, keywords: 'ranking gamificacao' },
  notifications: { to: '/notificacoes', label: 'Notificações', icon: Bell, keywords: 'avisos' },
  migration: { to: '/migracao', label: 'Importar dados', icon: UploadCloud, keywords: 'migracao planilha' },
  tutorials: { to: '/tutoriais', label: 'Tutoriais', icon: GraduationCap, keywords: 'ajuda tutorial guia onboarding novidades' },
  settings: { to: '/configuracoes', label: 'Configurações', icon: Settings, keywords: 'identidade marca cores perfil assinatura' },
} satisfies Record<string, NavItem>;

// Ordem pelo uso diário do personal: o que se abre todo dia primeiro
// (alunos, treinos, respostas), acompanhamento depois, biblioteca por último.
export const NAV_GROUPS: NavGroup[] = [
  { id: 'principal', label: 'Principal', items: [I.home, I.students, I.workouts, I.feedbacks, I.messages, I.agenda] },
  { id: 'gestao', label: 'Acompanhamento', items: [I.assessments, I.evolution, I.checkins, I.finance] },
  { id: 'conteudo', label: 'Biblioteca', items: [I.exercises, I.protocols, I.rankings] },
  { id: 'ferramentas', label: 'Ferramentas', items: [I.notifications, I.migration, I.tutorials, I.settings], collapsible: true },
];

export const ALL_NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** Barra inferior (<900px): 4 atalhos do app + "Mais". */
export const BOTTOM_NAV: NavItem[] = [I.home, I.students, I.workouts, I.messages];

/** Título da página atual para o topo (rota mais específica vence). */
export function pageTitle(pathname: string): { section?: string; title: string } {
  if (pathname.startsWith('/treinos/modelos/')) return { section: 'Treinos', title: 'Modelo de treino' };
  if (pathname.startsWith('/treinos/novo')) return { section: 'Treinos', title: 'Novo treino' };
  if (/^\/treinos\/[^/]+\/editar/.test(pathname)) return { section: 'Treinos', title: 'Editar treino' };
  if (/^\/alunos\/[^/]+/.test(pathname)) return { section: 'Alunos', title: 'Perfil do aluno' };
  if (pathname.startsWith('/avaliacoes/comparativo')) return { section: 'Avaliações', title: 'Comparativo' };
  for (const g of NAV_GROUPS) {
    const hit = g.items.find((i) => pathname === i.to || pathname.startsWith(`${i.to}/`));
    if (hit) return { section: g.id === 'principal' ? undefined : g.label, title: hit.label };
  }
  return { title: 'DragonCorp' };
}
