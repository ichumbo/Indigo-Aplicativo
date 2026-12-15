import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Wallet } from 'lucide-react';
import { apiClient } from '../api/client';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { Button } from '../components/ui/Button';
import { Card, CardHead } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Pill } from '../components/ui/Pill';
import { SkeletonCard } from '../components/ui/Skeleton';
import { ChargeActions, ChargeStatusPill, PayModal, PlanDrawer } from './components';
import { formatBRL, formatDateBR, METHOD_LABEL, PERIODICITY_LABEL, type BillingCharge, type BillingPlan } from './logic';
import '../styles/phase3.css';

/** Aba "Financeiro" da ficha do aluno: plano + histórico de cobranças. */
export function StudentFinanceTab({ studentId }: { studentId: string }) {
  const { students } = useWorkspace();
  const [plan, setPlan] = useState<BillingPlan | null>(null);
  const [charges, setCharges] = useState<BillingCharge[]>([]);
  const [loading, setLoading] = useState(true);
  const [drawer, setDrawer] = useState(false);
  const [paying, setPaying] = useState<BillingCharge | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([
        apiClient.get('/billing/plans', { params: { studentId } }),
        apiClient.get('/billing/charges', { params: { studentId } }),
      ]);
      setPlan(p.data?.plans?.[0] ?? null);
      setCharges(((c.data?.charges ?? []) as BillingCharge[]).toSorted((a, b) => b.dueDate.localeCompare(a.dueDate)));
    } catch {
      setPlan(null);
      setCharges([]);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <SkeletonCard lines={4} />;

  const open = charges.filter((c) => c.status.kind === 'overdue' || c.status.kind === 'due_today' || c.status.kind === 'upcoming');
  const overdue = charges.filter((c) => c.status.kind === 'overdue');
  const paidTotal = charges.filter((c) => c.status.kind === 'paid').reduce((s, c) => s + c.amountCents, 0);

  return (
    <div className="p3-col">
      {plan ? (
        <Card>
          <CardHead title="Mensalidade" icon={<Wallet size={16} />} action={<Button size="sm" variant="ghost" icon={<Pencil size={14} />} onClick={() => setDrawer(true)}>Editar</Button>} />
          <div className="p3-stats p3-stats--3" style={{ marginBottom: 0 }}>
            <div className="dc-inner"><span className="p3-hint">Valor</span><b className="p3-money" style={{ display: 'block', fontSize: 20 }}>{formatBRL(plan.amountCents)}</b><span className="p3-hint">{PERIODICITY_LABEL[plan.periodicity]} · dia {plan.dueDay}{plan.status === 'paused' ? ' · pausado' : ''}</span></div>
            <div className="dc-inner"><span className="p3-hint">Em atraso</span><b className="p3-money" style={{ display: 'block', fontSize: 20, color: overdue.length ? 'var(--dc-danger)' : undefined }}>{formatBRL(overdue.reduce((s, c) => s + c.amountCents, 0))}</b><span className="p3-hint">{overdue.length} cobrança(s)</span></div>
            <div className="dc-inner"><span className="p3-hint">Já recebido</span><b className="p3-money" style={{ display: 'block', fontSize: 20 }}>{formatBRL(paidTotal)}</b><span className="p3-hint">{open.length} em aberto</span></div>
          </div>
        </Card>
      ) : (
        <Card>
          <EmptyState icon={<Wallet size={20} />} title="Sem mensalidade" text="Cadastre o valor e o dia de vencimento; as cobranças são geradas automaticamente." action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setDrawer(true)}>Criar mensalidade</Button>} />
        </Card>
      )}

      {charges.length ? (
        <Card>
          <CardHead title="Cobranças" />
          {charges.map((c) => (
            <div key={c.id} className="p3-list-row" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto' }}>
              <div style={{ minWidth: 0 }}>
                <div className="p3-list-row__title">{formatBRL(c.amountCents)} · vence {formatDateBR(c.dueDate)}</div>
                <div className="p3-row" style={{ marginTop: 4 }}>
                  <ChargeStatusPill charge={c} />
                  {c.method ? <Pill>{METHOD_LABEL[c.method]}</Pill> : null}
                </div>
              </div>
              <ChargeActions charge={c} onPay={setPaying} onChanged={() => void load()} />
            </div>
          ))}
        </Card>
      ) : null}

      <PlanDrawer open={drawer} onClose={() => setDrawer(false)} students={students} plan={plan} fixedStudentId={studentId} onSaved={() => void load()} />
      <PayModal charge={paying} onClose={() => setPaying(null)} onPaid={() => void load()} />
    </div>
  );
}
