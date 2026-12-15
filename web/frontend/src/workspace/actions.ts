import type { AttentionKey, StudentRow } from './derive';

export interface QuickAction {
  label: string;
  to: string;
}

/** Ação de 1 clique para o motivo mais grave (mesma lógica do app). */
export function primaryAction(student: StudentRow): QuickAction {
  const key: AttentionKey | undefined = student.reasons[0]?.key;
  switch (key) {
    case 'pain':
    case 'feedback':
      return { label: 'Ver feedback', to: `/alunos/${student.id}?aba=feedbacks` };
    case 'no-workout':
      return { label: 'Montar treino', to: `/treinos/novo?studentId=${student.id}` };
    case 'expiring':
    case 'expired':
      // Renovar = abrir a ficha atual no editor (ajustar validade/exercícios); sem ficha, cria nova já vinculada ao aluno.
      return student.planId
        ? { label: 'Renovar treino', to: `/treinos/${student.planId}/editar?studentId=${student.id}` }
        : { label: 'Renovar treino', to: `/treinos/novo?studentId=${student.id}` };
    case 'reassess':
      return { label: 'Reavaliar', to: `/avaliacoes?studentId=${student.id}` };
    case 'absent':
    default:
      return { label: 'Mensagem', to: `/mensagens?studentId=${student.id}` };
  }
}

export const SEVERITY_TONE = { danger: 'danger', warning: 'warning', info: 'info', neutral: 'neutral' } as const;
