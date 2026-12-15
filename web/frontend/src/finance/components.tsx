import { useEffect, useState } from 'react';
import { CheckCircle2, MessageCircle, Undo2 } from 'lucide-react';
import { apiClient } from '../api/client';
import { Button } from '../components/ui/Button';
import { Drawer, Modal } from '../components/ui/Overlay';
import { FilterPill, Pill } from '../components/ui/Pill';
import { useToast } from '../components/ui/Toast';
import type { StudentRow } from '../workspace/derive';
import {
  apiError,
  chargeMessage,
  formatBRL,
  METHOD_LABEL,
  parseBRL,
  PERIODICITY_LABEL,
  STATUS_TONE,
  todayKey,
  whatsappLink,
  type BillingCharge,
  type BillingPlan,
  type PaymentMethod,
  type Periodicity,
} from './logic';

export function ChargeStatusPill({ charge }: { charge: BillingCharge }) {
  return <Pill tone={STATUS_TONE[charge.status.kind]} dot>{charge.status.label}</Pill>;
}

/** Ações de uma cobrança: registrar pagamento, desfazer, cobrar no WhatsApp. */
export function ChargeActions({ charge, onPay, onChanged }: { charge: BillingCharge; onPay: (c: BillingCharge) => void; onChanged: (c: BillingCharge) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const undo = async () => {
    setBusy(true);
    try {
      const r = await apiClient.post(`/billing/charges/${encodeURIComponent(charge.id)}/undo`);
      onChanged(r.data.charge);
      toast.show('Pagamento desfeito.');
    } catch (e) {
      toast.show(apiError(e, 'Não foi possível desfazer.'), 'error');
    } finally {
      setBusy(false);
    }
  };
  if (charge.status.kind === 'cancelled') return null;
  if (charge.status.kind === 'paid') {
    return (
      <div className="fi-actions">
        <Button size="sm" variant="ghost" icon={<Undo2 size={14} />} disabled={busy} onClick={() => void undo()}>Desfazer</Button>
      </div>
    );
  }
  return (
    <div className="fi-actions">
      <a className="dc-btn dc-btn--ghost dc-btn--sm" href={whatsappLink(charge.phone, chargeMessage(charge))} target="_blank" rel="noopener noreferrer" aria-label={`Cobrar ${charge.studentName} no WhatsApp`}>
        <MessageCircle size={14} />Cobrar
      </a>
      <Button size="sm" variant="primary" icon={<CheckCircle2 size={14} />} onClick={() => onPay(charge)}>Recebido</Button>
    </div>
  );
}

const METHODS = Object.keys(METHOD_LABEL) as PaymentMethod[];

export function PayModal({ charge, onClose, onPaid }: { charge: BillingCharge | null; onClose: () => void; onPaid: (c: BillingCharge) => void }) {
  const toast = useToast();
  const [method, setMethod] = useState<PaymentMethod>('pix');
  const [paidAt, setPaidAt] = useState(todayKey());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (charge) setPaidAt(todayKey());
  }, [charge]);
  const confirm = async () => {
    if (!charge) return;
    setBusy(true);
    try {
      const r = await apiClient.post(`/billing/charges/${encodeURIComponent(charge.id)}/pay`, { method, paidAt });
      onPaid(r.data.charge);
      toast.show(`Pagamento de ${charge.studentName} registrado.`);
      onClose();
    } catch (e) {
      toast.show(apiError(e, 'Não foi possível registrar.'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={Boolean(charge)}
      onClose={onClose}
      title="Registrar pagamento"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" disabled={busy} onClick={() => void confirm()}>{busy ? 'Salvando…' : `Confirmar ${charge ? formatBRL(charge.amountCents) : ''}`}</Button>
        </>
      }
    >
      {charge ? (
        <div className="p3-form">
          <p style={{ fontSize: 14 }}>
            <b>{charge.studentName}</b> · {formatBRL(charge.amountCents)} · vencimento {charge.dueDate.split('-').reverse().join('/')}
          </p>
          <div>
            <span className="wk-apply__label">Forma de pagamento</span>
            <div className="p3-row" role="group" aria-label="Forma de pagamento">
              {METHODS.map((m) => <FilterPill key={m} active={method === m} onClick={() => setMethod(m)}>{METHOD_LABEL[m]}</FilterPill>)}
            </div>
          </div>
          <div className="dc-field" style={{ margin: 0, maxWidth: 220 }}>
            <label htmlFor="pay-date">Data do pagamento</label>
            <input id="pay-date" type="date" className="dc-input" value={paidAt} max={todayKey()} onChange={(e) => setPaidAt(e.target.value)} />
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

const PERIODS = Object.keys(PERIODICITY_LABEL) as Periodicity[];

/** Criar/editar plano (mensalidade) de um aluno. */
export function PlanDrawer({
  open,
  onClose,
  students,
  plan,
  fixedStudentId,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  students: StudentRow[];
  plan?: BillingPlan | null;
  fixedStudentId?: string;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [studentId, setStudentId] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDay, setDueDay] = useState(10);
  const [periodicity, setPeriodicity] = useState<Periodicity>('monthly');
  const [startDate, setStartDate] = useState(todayKey());
  const [status, setStatus] = useState<'active' | 'paused'>('active');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setStudentId(plan?.studentId ?? fixedStudentId ?? '');
    setAmount(plan ? (plan.amountCents / 100).toFixed(2).replace('.', ',') : '');
    setDueDay(plan?.dueDay ?? 10);
    setPeriodicity(plan?.periodicity ?? 'monthly');
    setStartDate(plan?.startDate ?? todayKey());
    setStatus(plan?.status ?? 'active');
  }, [open, plan, fixedStudentId]);

  const save = async () => {
    const cents = parseBRL(amount);
    if (!studentId) return setError('Escolha o aluno.');
    if (!cents || cents < 100) return setError('Informe um valor válido (mínimo R$ 1,00).');
    setBusy(true);
    setError(null);
    try {
      const body = { amountCents: cents, dueDay, periodicity, startDate, status };
      if (plan) await apiClient.put(`/billing/plans/${encodeURIComponent(plan.id)}`, body);
      else await apiClient.post('/billing/plans', { ...body, studentId });
      toast.show(plan ? 'Plano atualizado.' : 'Plano criado e cobranças geradas.');
      onSaved();
      onClose();
    } catch (e) {
      setError(apiError(e, 'Não foi possível salvar o plano.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={plan ? 'Editar mensalidade' : 'Nova mensalidade'}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>{busy ? 'Salvando…' : 'Salvar plano'}</Button>
        </>
      }
    >
      <form className="p3-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        {error ? <p className="dc-form-error" role="alert">{error}</p> : null}
        <div className="dc-field" style={{ margin: 0 }}>
          <label htmlFor="pl-student">Aluno</label>
          <select id="pl-student" className="dc-input p3-select" value={studentId} disabled={Boolean(plan || fixedStudentId)} onChange={(e) => setStudentId(e.target.value)}>
            <option value="">Selecione…</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="p3-form__grid">
          <div className="dc-field" style={{ margin: 0 }}>
            <label htmlFor="pl-amount">Valor (R$)</label>
            <input id="pl-amount" className="dc-input" inputMode="decimal" placeholder="250,00" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="dc-field" style={{ margin: 0 }}>
            <label htmlFor="pl-day">Dia do vencimento</label>
            <input id="pl-day" type="number" min={1} max={31} className="dc-input" value={dueDay} onChange={(e) => setDueDay(Math.min(31, Math.max(1, Number(e.target.value) || 1)))} />
          </div>
          <div className="dc-field" style={{ margin: 0 }}>
            <label htmlFor="pl-period">Periodicidade</label>
            <select id="pl-period" className="dc-input p3-select" value={periodicity} onChange={(e) => setPeriodicity(e.target.value as Periodicity)}>
              {PERIODS.map((p) => <option key={p} value={p}>{PERIODICITY_LABEL[p]}</option>)}
            </select>
          </div>
          <div className="dc-field" style={{ margin: 0 }}>
            <label htmlFor="pl-start">Início</label>
            <input id="pl-start" type="date" className="dc-input" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
        </div>
        <div>
          <span className="wk-apply__label">Situação</span>
          <div className="p3-row">
            <FilterPill active={status === 'active'} onClick={() => setStatus('active')}>Ativo</FilterPill>
            <FilterPill active={status === 'paused'} onClick={() => setStatus('paused')}>Pausado</FilterPill>
          </div>
        </div>
        <p className="p3-hint">
          Se o início for depois do dia do vencimento, a primeira cobrança vence na própria data de início; as próximas seguem o dia {dueDay}. Meses curtos usam o último dia.
        </p>
      </form>
    </Drawer>
  );
}
