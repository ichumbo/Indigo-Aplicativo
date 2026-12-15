import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CalendarClock, ChevronLeft, ChevronRight, Pencil, Plus, Receipt, Settings2, Wallet } from 'lucide-react';
import { apiClient } from '../api/client';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { Button } from '../components/ui/Button';
import { Card, CardHead } from '../components/ui/Card';
import { DataTable, type Column } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';
import { FilterPill, Pill } from '../components/ui/Pill';
import { Avatar } from '../components/ui/Avatar';
import { StatTile } from '../components/ui/StatTile';
import { SkeletonCard } from '../components/ui/Skeleton';
import { Tabs } from '../components/ui/Tabs';
import { useToast } from '../components/ui/Toast';
import { ChargeActions, ChargeStatusPill, PayModal, PlanDrawer } from '../finance/components';
import { BillingPreferences, RemindersPanel } from '../finance/reminders';
import {
  apiError,
  DEFAULT_BILLING_SETTINGS,
  formatBRL,
  formatDateBR,
  hasLocalFinanceSettings,
  loadFinanceSettings,
  monthLabel,
  PERIODICITY_LABEL,
  saveFinanceSettings,
  settingsPayload,
  shiftMonth,
  shouldMigrateLocalSettings,
  todayKey,
  type BillingCharge,
  type BillingPlan,
  type BillingReminder,
  type BillingSettings,
} from '../finance/logic';
import '../styles/workouts.css';
import '../styles/phase3.css';

type Filter = 'all' | 'overdue' | 'upcoming' | 'paid';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'overdue', label: 'Atrasadas' },
  { id: 'upcoming', label: 'A vencer' },
  { id: 'paid', label: 'Pagas' },
];

interface Summary {
  receivedCents: number;
  expectedCents: number;
  overdueCents: number;
  overdueCount: number;
  upcomingCount: number;
  paidCount: number;
  overdueTotalCents: number;
  overdueTotalCount: number;
}

const matches = (c: BillingCharge, f: Filter) =>
  f === 'all' ||
  (f === 'overdue' && c.status.kind === 'overdue') ||
  (f === 'upcoming' && (c.status.kind === 'upcoming' || c.status.kind === 'due_today')) ||
  (f === 'paid' && c.status.kind === 'paid');

export function FinancePage() {
  const toast = useToast();
  const { students } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const month = params.get('mes') ?? todayKey().slice(0, 7);
  const tab = params.get('aba') === 'preferencias' ? 'preferencias' : 'cobrancas';
  const filter = (FILTERS.some((f) => f.id === params.get('filtro')) ? params.get('filtro') : 'all') as Filter;

  const [charges, setCharges] = useState<BillingCharge[]>([]);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [history, setHistory] = useState<{ month: string; receivedCents: number; ratio: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [planDrawer, setPlanDrawer] = useState<{ open: boolean; plan: BillingPlan | null }>({ open: false, plan: null });
  const [paying, setPaying] = useState<BillingCharge | null>(null);
  const [reminders, setReminders] = useState<BillingReminder[]>([]);
  const [billingSettings, setBillingSettings] = useState<BillingSettings>(DEFAULT_BILLING_SETTINGS);

  /** Mantém o cache local usado pelo botão "Cobrar" das cobranças em sincronia com o servidor. */
  const applySettings = useCallback((s: BillingSettings) => {
    setBillingSettings(s);
    saveFinanceSettings({ pixKey: s.pixKey, template: s.messageTemplate });
  }, []);

  const loadReminders = useCallback(async () => {
    try {
      const r = await apiClient.get('/billing/reminders');
      setReminders(r.data?.reminders ?? []);
    } catch (e) {
      toast.show(apiError(e, 'Não foi possível carregar os lembretes.'), 'error');
    }
  }, [toast]);

  // Preferências no servidor; na primeira vez migra Pix/mensagem que estavam só neste navegador.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await apiClient.get('/billing/settings');
        let s: BillingSettings = r.data?.settings ?? DEFAULT_BILLING_SETTINGS;
        const local = loadFinanceSettings();
        if (shouldMigrateLocalSettings(s, hasLocalFinanceSettings(), local)) {
          const migrated = await apiClient.put('/billing/settings', settingsPayload({ ...s, pixKey: local.pixKey, messageTemplate: local.template }));
          s = migrated.data.settings;
          toast.show('Chave Pix e mensagem deste navegador agora estão salvas na sua conta.');
          void loadReminders();
        }
        if (alive) applySettings(s);
      } catch (e) {
        toast.show(apiError(e, 'Não foi possível carregar as preferências de cobrança.'), 'error');
      }
    })();
    return () => { alive = false; };
  }, [applySettings, loadReminders, toast]);

  const load = useCallback(async () => {
    try {
      const [c, s, p] = await Promise.all([
        apiClient.get('/billing/charges', { params: { month } }),
        apiClient.get('/billing/summary', { params: { month } }),
        apiClient.get('/billing/plans'),
      ]);
      setCharges(c.data?.charges ?? []);
      setSummary(s.data?.summary ?? null);
      setHistory(s.data?.history ?? []);
      setPlans(p.data?.plans ?? []);
      void loadReminders();
    } catch (e) {
      toast.show(apiError(e, 'Não foi possível carregar o financeiro.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [month, toast, loadReminders]);

  useEffect(() => {
    void load();
  }, [load]);

  const setParam = (k: string, v: string | null) =>
    setParams((cur) => { const n = new URLSearchParams(cur); if (v === null) n.delete(k); else n.set(k, v); return n; }, { replace: true });

  const visible = useMemo(() => charges.filter((c) => matches(c, filter)), [charges, filter]);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.id, charges.filter((c) => matches(c, f.id)).length])) as Record<Filter, number>, [charges]);
  const withoutPlan = useMemo(() => {
    const has = new Set(plans.map((p) => p.studentId));
    return students.filter((s) => s.active && !has.has(s.id));
  }, [plans, students]);

  const onChanged = () => void load();

  const columns: Column<BillingCharge>[] = [
    {
      key: 'student',
      header: 'Aluno',
      sortValue: (c) => c.studentName,
      render: (c) => (
        <div className="dc-student-cell">
          <Avatar src={c.studentAvatar} name={c.studentName} />
          <Link to={`/alunos/${c.studentId}?aba=finance`}>{c.studentName}</Link>
        </div>
      ),
    },
    { key: 'due', header: 'Vencimento', sortValue: (c) => c.dueDate, render: (c) => formatDateBR(c.dueDate) },
    { key: 'amount', header: 'Valor', align: 'right', sortValue: (c) => c.amountCents, render: (c) => <span className="p3-money">{formatBRL(c.amountCents)}</span> },
    { key: 'status', header: 'Situação', render: (c) => <ChargeStatusPill charge={c} /> },
    { key: 'actions', header: '', align: 'right', render: (c) => <ChargeActions charge={c} onPay={setPaying} onChanged={onChanged} /> },
  ];

  const currentMonth = todayKey().slice(0, 7);

  return (
    <>
      <div className="dc-page-head">
        <div>
          <h1 className="dc-page-title">Financeiro</h1>
          <p className="dc-page-sub">Mensalidades por aluno, vencimentos e cobrança pelo WhatsApp. Sem taxa de gateway.</p>
        </div>
        <div className="p3-row">
          <Button size="sm" variant="ghost" icon={<Settings2 size={14} />} onClick={() => setParam('aba', 'preferencias')}>Pix e lembretes</Button>
          <Button variant="primary" icon={<Plus size={15} />} onClick={() => setPlanDrawer({ open: true, plan: null })}>Nova mensalidade</Button>
        </div>
      </div>

      <Tabs
        label="Seções do financeiro"
        value={tab}
        onChange={(id) => setParam('aba', id === 'cobrancas' ? null : id)}
        items={[
          { id: 'cobrancas', label: 'Cobranças', count: reminders.filter((r) => !r.remindedToday).length || undefined },
          { id: 'preferencias', label: 'Preferências' },
        ]}
      />

      {tab === 'preferencias' ? (
        <BillingPreferences key={billingSettings.updatedAt ?? 'default'} settings={billingSettings} onSaved={(s) => { applySettings(s); void loadReminders(); }} />
      ) : (
      <>
      <div className="dc-toolbar">
        <div className="fi-month">
          <Button size="sm" variant="ghost" iconOnly aria-label="Mês anterior" icon={<ChevronLeft size={16} />} onClick={() => setParam('mes', shiftMonth(month, -1))} />
          <b aria-live="polite">{monthLabel(month)}</b>
          <Button size="sm" variant="ghost" iconOnly aria-label="Próximo mês" icon={<ChevronRight size={16} />} onClick={() => setParam('mes', shiftMonth(month, 1))} />
          {month !== currentMonth ? <Button size="sm" onClick={() => setParam('mes', null)}>Mês atual</Button> : null}
        </div>
      </div>

      {loading ? (
        <SkeletonCard lines={6} />
      ) : (
        <>
          <div className="p3-stats">
            <StatTile label="Recebido no mês" value={<span className="p3-money">{formatBRL(summary?.receivedCents ?? 0)}</span>} hint={`${summary?.paidCount ?? 0} pagamento(s)`} icon={<Wallet size={16} />} tone="success" />
            <StatTile label="Previsto no mês" value={<span className="p3-money">{formatBRL(summary?.expectedCents ?? 0)}</span>} hint={`${summary?.upcomingCount ?? 0} a vencer`} icon={<CalendarClock size={16} />} tone="neutral" />
            <StatTile label="Atrasado no mês" value={<span className="p3-money">{formatBRL(summary?.overdueCents ?? 0)}</span>} hint={`${summary?.overdueCount ?? 0} cobrança(s)`} icon={<AlertTriangle size={16} />} tone="danger" onClick={() => setParam('filtro', 'overdue')} />
            <StatTile label="Em atraso (total)" value={<span className="p3-money">{formatBRL(summary?.overdueTotalCents ?? 0)}</span>} hint={`${summary?.overdueTotalCount ?? 0} em aberto`} icon={<Receipt size={16} />} tone="warning" />
          </div>

          {reminders.length ? <RemindersPanel reminders={reminders} onChanged={() => void loadReminders()} /> : null}

          <div className="p3-two">
            <div className="p3-col">
              <div className="dc-filters" role="group" aria-label="Filtrar cobranças">
                {FILTERS.map((f) => (
                  <FilterPill key={f.id} active={filter === f.id} count={counts[f.id]} onClick={() => setParam('filtro', f.id === 'all' ? null : f.id)}>{f.label}</FilterPill>
                ))}
              </div>
              {visible.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={<Receipt size={20} />}
                    title={charges.length ? 'Nada neste filtro' : 'Nenhuma cobrança neste mês'}
                    text={plans.length ? 'Troque o filtro ou o mês.' : 'Crie a mensalidade de um aluno e as cobranças são geradas automaticamente.'}
                    action={plans.length ? undefined : <Button onClick={() => setPlanDrawer({ open: true, plan: null })}>Nova mensalidade</Button>}
                  />
                </Card>
              ) : (
                <Card flush>
                  <div className="dc-table-desktop">
                    <DataTable rows={visible} columns={columns} rowId={(c) => c.id} label="Cobranças do mês" />
                  </div>
                  <div className="dc-cards-mobile">
                    {visible.map((c) => (
                      <div key={c.id} className="p3-list-row" style={{ padding: '12px 14px' }}>
                        <Avatar src={c.studentAvatar} name={c.studentName} />
                        <div style={{ minWidth: 0 }}>
                          <Link to={`/alunos/${c.studentId}?aba=finance`} className="p3-list-row__title" style={{ color: 'inherit', display: 'block' }}>{c.studentName}</Link>
                          <span className="p3-list-row__sub">{formatBRL(c.amountCents)} · {formatDateBR(c.dueDate)}</span>
                          <div style={{ marginTop: 6 }}><ChargeStatusPill charge={c} /></div>
                        </div>
                        <ChargeActions charge={c} onPay={setPaying} onChanged={onChanged} />
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </div>

            <div className="p3-col">
              <Card>
                <CardHead title="Recebido nos últimos 6 meses" />
                <div className="fi-bars" role="img" aria-label={history.map((h) => `${monthLabel(h.month, false)}: ${formatBRL(h.receivedCents)}`).join(', ')}>
                  {history.map((h) => (
                    <div key={h.month} className="fi-bar" data-current={h.month === month} title={`${monthLabel(h.month)}: ${formatBRL(h.receivedCents)}`}>
                      <div className="fi-bar__col" style={{ height: `${Math.max(3, h.ratio * 100)}%` }} />
                      <span>{monthLabel(h.month, false)}</span>
                    </div>
                  ))}
                </div>
              </Card>

              <Card>
                <CardHead title={`Mensalidades (${plans.length})`} />
                {plans.length === 0 ? (
                  <p className="p3-hint">Nenhum plano ainda.</p>
                ) : (
                  plans.map((p) => (
                    <div key={p.id} className="p3-list-row">
                      <Avatar name={p.studentName} />
                      <div style={{ minWidth: 0 }}>
                        <div className="p3-list-row__title">{p.studentName}</div>
                        <div className="p3-list-row__sub">
                          {formatBRL(p.amountCents)} · {PERIODICITY_LABEL[p.periodicity]} · dia {p.dueDay}
                          {p.status === 'paused' ? ' · ' : ''}
                          {p.status === 'paused' ? <Pill>Pausado</Pill> : null}
                        </div>
                      </div>
                      <Button size="sm" variant="ghost" iconOnly aria-label={`Editar plano de ${p.studentName}`} icon={<Pencil size={14} />} onClick={() => setPlanDrawer({ open: true, plan: p })} />
                    </div>
                  ))
                )}
                {withoutPlan.length ? <p className="p3-hint" style={{ marginTop: 10 }}>{withoutPlan.length} aluno(s) ativo(s) sem mensalidade.</p> : null}
              </Card>
            </div>
          </div>
        </>
      )}
      </>
      )}

      <PlanDrawer open={planDrawer.open} plan={planDrawer.plan} students={students} onClose={() => setPlanDrawer({ open: false, plan: null })} onSaved={onChanged} />
      <PayModal charge={paying} onClose={() => setPaying(null)} onPaid={onChanged} />
    </>
  );
}

export default FinancePage;
