# Paridade app do personal → portal web

Referência do app: `app/(tabs)/index.tsx` + `components/trainer-home/*`, `components/trainer-students/*`, `app/(tabs)/profile.tsx`, `components/trainer-lists/*`.
Backend: `web/backend/routes/api.php` (prefixo `/api/v1`, `auth:sanctum`).

Legenda: OK = existe e funciona · PARCIAL = existe com lacunas · FALTA = não existe.

## Fase 1 (fundação) — entregue

| Função no app | Página web | Endpoint backend |
|---|---|---|
| Shell com abas + contadores | `components/shell/AppShell` (sidebar, topo, barra inferior <900px) — OK | `/dashboard`, `/students`, `/feedbacks?status=novo`, `/agenda`, `/messages` — OK |
| Cor da marca no app inteiro | `applyBrandTheme` → `--brand` — OK | `GET /branding/{trainerId}` — OK |
| Busca global | Topo + paleta Cmd/Ctrl+K (páginas, ações, alunos); `/` foca busca — OK | `/students` — OK |
| Hero "Hoje" (feedbacks, reavaliações, treinos vencendo, parados) | `pages/HomePage` — OK | derivado no cliente (`workspace/derive.ts`) de `/students` + `/feedbacks` |
| "Precisa de atenção" com ação de 1 clique | `HomePage` — OK | idem |
| Agenda do dia | `HomePage` — OK | `GET /agenda` — OK (persistida na fase 3) |
| Atalhos rápidos | `HomePage` — OK | — |
| Desempenho (adesão, ativos, treinos, avaliações) | `HomePage` — OK | `/dashboard` (stats) — OK (`averageAdherence` real desde a fase 3) |
| Lista de alunos com filtros/ordem | `pages/StudentsTablePage` (tabela densa, pílulas, ordenação, seleção múltipla) — OK | `GET /students` — OK |
| Novo aluno | `components/students/NewStudentDrawer` — OK | `POST /students` — OK |
| Ficha do aluno | `StudentDetailPage` (2 colunas + abas; `?aba=` abre aba direta) — OK | `GET /students/{id}` — OK |
| Filtros personalizados salvos (app: AsyncStorage) | — FALTA (web) | — |

## Fase 2 (treinos) — entregue

| Função no app | Página web | Endpoint backend |
|---|---|---|
| Montar/editar treino | `WorkoutEditorPage` (biblioteca à esquerda com busca/grupos, clicar ou arrastar; dias A/B/C; séries/reps/carga/descanso/RPE/cadência/observação inline; reordenar arrastando; duplicar exercício/dia; superset; Enter nova série, Cmd+D duplica, Cmd+S salva; autosave) — OK | `/workouts` CRUD — OK (`PUT` agora sincroniza várias sessões) |
| Biblioteca de modelos de treino | `/treinos?aba=modelos` + editor em `/treinos/modelos/novo` e `/treinos/modelos/:id/editar` — OK | `GET/POST/PUT/DELETE /workout-templates`, `POST /workout-templates/{id}/duplicate`, `POST /workout-templates` `{fromWorkoutId}` — OK |
| Aplicar modelo a vários alunos | Drawer "Aplicar a alunos" (lê `?aplicarPara=ids` e `?aplicar=tplId`; rascunho ou liberar agora; validade) — OK | `POST /workout-templates/{id}/apply` e `POST /workouts/{id}/apply` `{ studentIds[], mode, validUntil }` (403 se algum aluno não for vinculado; nada é criado) — OK |
| Liberar/bloquear dia em 1 clique | `/treinos` (chips A/B/C por treino) e editor — OK | `PATCH /workouts/{id}/sessions/{sessionId}` `{ status }` — OK |
| Renovar/estender validade | `/treinos` botão "+30d" — OK | `POST /workouts/{id}/renew` `{ days | validUntil }` — OK |
| Exercícios | `ExercisesPage` — OK (layout antigo) | `/exercises` CRUD — OK |
| Reavaliações pendentes | `AssessmentsPage` lê `?studentId=` (filtro + aluno do assistente) e `?nova=1`; excluir no laudo — OK (layout antigo; sem tela de edição) | `PUT/DELETE /assessments/{id}` — OK |
| Hub de feedbacks | `/feedbacks` (Pendentes/Com dor/Respondidos/Todos, respostas rápidas, Cmd+Enter, "enviar e resolver") — OK | `/feedbacks`, `/feedbacks/{id}/respond` — OK |

## Fase 3 (comunicação e financeiro) — entregue

Política comum dos endpoints novos: `auth:sanctum` + trait `ScopesTrainerStudents` (personal só age sobre alunos com vínculo `ACTIVE`; recurso de outro personal → 404; aluno não vinculado → 403). Testes: `tests/Feature/Phase3PortalApiTest.php` (10 testes).

| Função no app | Página web | Endpoint backend |
|---|---|---|
| Mensagens | `MessagesPage` 3 colunas (conversas · chat · contexto do aluno), lê `?studentId=` e `?para=ids`, respostas prontas, Enter envia, polling 15 s — OK | `/messages`, `/messages/{studentId}`, `/messages/send` (agora exigem vínculo) e **`POST /messages/broadcast` `{ studentIds[], text }`** (tudo ou nada; 403 se algum id não for vinculado) — OK |
| Agenda completa | `AgendaPage` semana/mês, criar/editar/excluir em drawer, arrastar para remarcar (otimista com rollback), `?visao=mes&data=`, `?novo=1&studentId=` — OK | `agenda_events` persistida: `GET /agenda?from&to`, `POST`, **`PUT/DELETE /agenda/{id}`** — OK (removidos os eventos fictícios gerados) |
| Financeiro (mensalidades, vencimentos) | `/financeiro`: recebido/previsto/atrasado/atraso total, recebido 6 meses, tabela de cobranças com filtros, registrar pagamento (forma + data), desfazer, cobrar via `wa.me` com texto (Pix e modelo de mensagem salvos no navegador); aba Financeiro na ficha — OK | `billing_plans` + `billing_charges`: `GET/POST /billing/plans`, `PUT/DELETE /billing/plans/{id}`, `GET /billing/charges?month&filter&studentId`, `POST /billing/charges/generate {month}` (idempotente), `POST /billing/charges/{id}/pay|undo|cancel|restore`, `GET /billing/summary?month` — OK. Lógica = `services/finance-logic.ts` em `app/Services/BillingLogic.php`, **com correção**: plano criado depois do dia de vencimento gera a cobrança do mês corrente vencendo na data de início ("Vence hoje"/atrasada) em vez de pular o mês |
| Check-ins | `/checkins`: taxa de resposta da semana, alertas (dor/sono/estresse/energia, dieta/treino), filtros, histórico por aluno, "lembrar quem não respondeu" → `/mensagens?para=`; aba Check-ins na ficha — OK | `weekly_checkins`: `POST /checkins` (só aluno vinculado; 1 por semana ISO, mesma regra de `checkin-logic.ts`), `GET /checkins?studentId&weeks` (personal: só vinculados; aluno: os próprios) — OK |
| Rankings | `/rankings` frequência/evolução, 30 dias/3 meses/12 meses, pódio + lista com barra — OK | `GET /rankings?metric=frequency|evolution&period=month|quarter|year` (frequência = dias com séries executadas ou feedback; evolução = exercícios com carga em alta e ganho médio) — OK |
| Notificações | `NotificationsPage` — OK | `/notifications` — OK |
| Identidade visual (cor, logo, nome) | `SettingsPage` nova (abas; lê `?aba=identidade|cadastro|contatos|assinatura|sincronizacao|seguranca`): cor (presets + hex), nome, slogan, logo com prévia; ao salvar aplica `--brand` no portal e avisa o shell (`dc:branding`) — OK. Perfil/assinatura/app/segurança reaproveitam o conteúdo antigo (`pages/settings/LegacySettings.tsx`, layout antigo) | `GET /branding/{trainerId}`, `PUT /branding`, `POST /branding/logo` — OK |
| Link de cadastro | Configurações → Link de cadastro (3 fluxos, copiar, WhatsApp, código do personal) — OK | usa `user.trainerCode` (sem endpoint novo; sem códigos temporários 24 h do app) |
| Contatos | Configurações → Contatos (WhatsApp, ligar, chat; filtros) — OK | `/students` |
| Adesão média no Início | `HomePage` usa `stats.averageAdherence` (fallback: média local) — OK | `/dashboard`: `averageAdherence` real (média de `follow_up_summary.adherencePercent`; `null` sem dados) + `adherenceSample` — OK |
| Capa do login | `capa-login.webp` (64 kB, era PNG 631 kB); arte inteira com `contain` + fundo desfocado da própria arte (sem cortar logo/título em 1440) — OK | — |

Pendências conhecidas: chave Pix/modelo de cobrança ficam no `localStorage` (app guarda no AsyncStorage; sem endpoint de preferências financeiras); lembretes automáticos de vencimento (`finance-reminders.ts`) não portados; códigos de convite temporários do app não existem no backend; app Expo ainda usa a lógica local de finanças/check-ins (não consome os endpoints novos).

## Contratos de URL criados na fase 1 (para as próximas fases consumirem)

- `/alunos?filtro=attention|feedback|expiring|absent|reassess|active|inactive` e `?novo=1`, `?search=`
- `/alunos/:id?aba=feedbacks|workouts|assessments|anamnesis|evolution|finance|checkins`
- `/treinos/novo?studentId=` · `/treinos?aplicarPara=ids` · `/treinos?aba=modelos&aplicar=tplId` · `/treinos?filtro=expiring|expired|rascunho|blocked` · `/feedbacks?filtro=pain&studentId=` · `/mensagens?studentId=` · `/mensagens?para=ids` · `/avaliacoes?studentId=&nova=1`
- Fase 3: `/agenda?visao=mes&data=AAAA-MM-DD` · `/agenda?novo=1&studentId=` · `/financeiro?mes=AAAA-MM&filtro=overdue|upcoming|paid` · `/checkins?filtro=alerts|pending&studentId=` · `/rankings?metrica=evolucao&periodo=quarter|year` · `/configuracoes?aba=identidade|cadastro|contatos`
