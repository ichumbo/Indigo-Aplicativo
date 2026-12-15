import { useState } from 'react';
import { BellRing, Check, MessageCircle, RotateCcw } from 'lucide-react';
import { apiClient } from '../api/client';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { Card, CardHead } from '../components/ui/Card';
import { Pill } from '../components/ui/Pill';
import { useToast } from '../components/ui/Toast';
import {
  apiError,
  DEFAULT_MESSAGE_TEMPLATE,
  formatBRL,
  formatDateBR,
  settingsPayload,
  type BillingReminder,
  type BillingSettings,
} from './logic';

const KIND_TONE = { overdue: 'danger', due_today: 'warning', upcoming: 'info' } as const;

/** Painel "Lembretes de hoje": vence em N dias, vence hoje e atrasados (vindos de GET /billing/reminders). */
export function RemindersPanel({ reminders, onChanged }: { reminders: BillingReminder[]; onChanged: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const pending = reminders.filter((r) => !r.remindedToday).length;

  const mark = async (r: BillingReminder, reminded: boolean) => {
    setBusy(r.chargeId);
    try {
      await apiClient.post(`/billing/charges/${encodeURIComponent(r.chargeId)}/reminded`, { reminded });
      toast.show(reminded ? `${r.studentName} marcado como lembrado.` : 'Lembrete reaberto.');
      onChanged();
    } catch (e) {
      toast.show(apiError(e, 'Não foi possível atualizar o lembrete.'), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card style={{ marginBottom: 16 }}>
      <CardHead
        title="Lembretes de hoje"
        action={reminders.length ? <Pill tone={pending ? 'warning' : 'success'}>{pending ? `${pending} para cobrar` : 'Tudo lembrado'}</Pill> : undefined}
      />
      {reminders.length === 0 ? (
        <p className="p3-hint">Nenhum vencimento para lembrar hoje.</p>
      ) : (
        <div aria-live="polite">
          {reminders.map((r) => (
            <div key={r.chargeId} className="p3-list-row" style={{ display: 'flex', flexWrap: 'wrap', ...(r.remindedToday ? { opacity: 0.6 } : {}) }}>
              <Avatar src={r.studentAvatar} name={r.studentName} />
              <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                <div className="p3-list-row__title">{r.studentName}</div>
                <div className="p3-list-row__sub">
                  {formatBRL(r.amountCents)} · {formatDateBR(r.dueDate)}
                </div>
                <div className="p3-row" style={{ marginTop: 6 }}>
                  <Pill tone={KIND_TONE[r.kind]} dot>{r.label}</Pill>
                  {r.remindedToday ? <Pill tone="success">Lembrado hoje</Pill> : null}
                  {!r.phone ? <Pill>Sem WhatsApp</Pill> : null}
                </div>
              </div>
              <div className="fi-actions" style={{ marginLeft: 'auto', flexWrap: 'wrap' }}>
                <a
                  className="dc-btn dc-btn--ghost dc-btn--sm"
                  href={r.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Cobrar ${r.studentName} no WhatsApp`}
                  onClick={() => { if (!r.remindedToday) void mark(r, true); }}
                >
                  <MessageCircle size={14} />Cobrar no WhatsApp
                </a>
                {r.remindedToday ? (
                  <Button size="sm" variant="ghost" iconOnly aria-label={`Desfazer lembrete de ${r.studentName}`} icon={<RotateCcw size={14} />} disabled={busy === r.chargeId} onClick={() => void mark(r, false)} />
                ) : (
                  <Button size="sm" icon={<Check size={14} />} disabled={busy === r.chargeId} onClick={() => void mark(r, true)}>Marcar como lembrado</Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/** Aba de preferências (Pix, mensagem e lembretes), salva em PUT /billing/settings. */
export function BillingPreferences({ settings, onSaved }: { settings: BillingSettings; onSaved: (s: BillingSettings) => void }) {
  const toast = useToast();
  const [form, setForm] = useState(settings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await apiClient.put('/billing/settings', settingsPayload(form));
      onSaved(r.data.settings);
      toast.show('Preferências de cobrança salvas.');
    } catch (e) {
      setError(apiError(e, 'Não foi possível salvar as preferências.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHead title="Preferências de cobrança" />
      <form className="p3-form" style={{ maxWidth: 640 }} onSubmit={(e) => { e.preventDefault(); void save(); }}>
        {error ? <p className="dc-form-error" role="alert">{error}</p> : null}
        <div className="dc-field" style={{ margin: 0 }}>
          <label htmlFor="fi-pix">Chave Pix</label>
          <input id="fi-pix" className="dc-input" maxLength={140} value={form.pixKey} placeholder="CPF, e-mail, telefone ou aleatória" onChange={(e) => setForm({ ...form, pixKey: e.target.value })} />
        </div>
        <div className="dc-field" style={{ margin: 0 }}>
          <label htmlFor="fi-tpl">Mensagem</label>
          <textarea id="fi-tpl" className="dc-input" rows={5} maxLength={1000} value={form.messageTemplate} onChange={(e) => setForm({ ...form, messageTemplate: e.target.value })} />
          <p className="p3-hint" style={{ marginTop: 6 }}>
            Variáveis: {'{nome}'}, {'{valor}'}, {'{vencimento}'}, {'{pix}'}.{' '}
            {form.messageTemplate !== DEFAULT_MESSAGE_TEMPLATE ? (
              <Button size="sm" variant="ghost" onClick={() => setForm({ ...form, messageTemplate: DEFAULT_MESSAGE_TEMPLATE })}>Restaurar padrão</Button>
            ) : null}
          </p>
        </div>
        <div>
          <span className="wk-apply__label"><BellRing size={13} style={{ verticalAlign: '-2px' }} /> Lembretes</span>
          <div className="p3-form" style={{ gap: 10 }}>
            <label className="p3-row" htmlFor="fi-days" style={{ fontSize: 14 }}>
              Lembrar
              <input id="fi-days" type="number" min={0} max={15} className="dc-input" style={{ width: 72 }} value={form.daysBefore} onChange={(e) => setForm({ ...form, daysBefore: Math.min(15, Math.max(0, Number(e.target.value) || 0)) })} />
              dia(s) antes do vencimento <span className="p3-hint">(0 = não lembrar antes)</span>
            </label>
            <label className="p3-row" style={{ fontSize: 14 }}>
              <input type="checkbox" className="dc-check" checked={form.remindDueToday} onChange={(e) => setForm({ ...form, remindDueToday: e.target.checked })} />
              No dia do vencimento
            </label>
            <label className="p3-row" style={{ fontSize: 14 }}>
              <input type="checkbox" className="dc-check" checked={form.remindOverdue} onChange={(e) => setForm({ ...form, remindOverdue: e.target.checked })} />
              Enquanto estiver em atraso
            </label>
          </div>
        </div>
        <p className="p3-hint">Os lembretes aparecem aqui e nas suas notificações. Nada é enviado automaticamente ao aluno: você cobra pelo botão do WhatsApp.</p>
        <div className="p3-row">
          <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar preferências'}</Button>
        </div>
      </form>
    </Card>
  );
}
