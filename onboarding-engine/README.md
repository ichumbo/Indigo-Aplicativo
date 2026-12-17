# Onboarding Engine (Devstep)

Núcleo de tutoriais guiados sem UI, sem estilo e sem dependências. Reutilizável.

- `types.ts`: contrato declarativo (tour, passo, progresso, armazenamento, sync remoto, analytics).
- `rules.ts`: funções puras (filtro por perfil/permissão/plataforma, versão/novidades, merge local x remoto, resumo da central).
- `controller.ts`: máquina de estados (iniciar, retomar, próximo, voltar, ação real, pausar, pular, reiniciar, suspender ao sair da tela) com `subscribe/getSnapshot` para `useSyncExternalStore`.

Adaptadores de plataforma (overlay, medição de alvo, rotas) ficam fora desta pasta.
Novo passo/tela = só adicionar item no registro de tours do app; o motor não muda.
