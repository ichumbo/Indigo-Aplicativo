import { useState, type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { apiClient } from '../../api/client';
import { Drawer } from '../ui/Overlay';
import { Button } from '../ui/Button';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string, name: string) => void;
}

const EMPTY = { fullName: '', mainGoal: '', email: '', phone: '', birthDate: '', gender: '' };

export function NewStudentDrawer({ open, onClose, onCreated }: Props) {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = Object.fromEntries(Object.entries(form).filter(([, v]) => v.trim() !== ''));
      const res = await apiClient.post('/students', payload);
      const student = res.data?.student ?? res.data;
      setForm(EMPTY);
      onCreated(student?.id, student?.full_name ?? form.fullName);
    } catch (err) {
      const msg = isAxiosError(err) ? (err.response?.data?.message as string | undefined) : undefined;
      setError(msg ?? 'Não foi possível cadastrar. Confira os campos e tente de novo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Novo aluno"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="dc-new-student" disabled={saving}>
            {saving ? 'Salvando…' : 'Cadastrar aluno'}
          </Button>
        </>
      }
    >
      <form id="dc-new-student" onSubmit={submit} noValidate={false}>
        {error ? <p className="dc-form-error" role="alert">{error}</p> : null}
        <div className="dc-field">
          <label htmlFor="ns-name">Nome completo *</label>
          <input id="ns-name" name="fullName" className="dc-input" required minLength={3} maxLength={120} autoComplete="off" value={form.fullName} onChange={set('fullName')} />
        </div>
        <div className="dc-field">
          <label htmlFor="ns-goal">Objetivo principal *</label>
          <input id="ns-goal" name="mainGoal" className="dc-input" required placeholder="Ex.: Hipertrofia, emagrecimento…" value={form.mainGoal} onChange={set('mainGoal')} />
        </div>
        <div className="dc-field">
          <label htmlFor="ns-email">E-mail</label>
          <input id="ns-email" name="email" type="email" className="dc-input" autoComplete="off" spellCheck={false} value={form.email} onChange={set('email')} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div className="dc-field">
            <label htmlFor="ns-phone">WhatsApp</label>
            <input id="ns-phone" name="phone" type="tel" inputMode="tel" className="dc-input" value={form.phone} onChange={set('phone')} />
          </div>
          <div className="dc-field">
            <label htmlFor="ns-birth">Nascimento</label>
            <input id="ns-birth" name="birthDate" type="date" className="dc-input" value={form.birthDate} onChange={set('birthDate')} />
          </div>
        </div>
        <div className="dc-field">
          <label htmlFor="ns-gender">Sexo</label>
          <select id="ns-gender" name="gender" className="dc-input" value={form.gender} onChange={set('gender')}>
            <option value="">Não informar</option>
            <option value="female">Feminino</option>
            <option value="male">Masculino</option>
            <option value="other">Outro</option>
          </select>
        </div>
        <p className="dc-faint" style={{ fontSize: 12 }}>Anamnese, avaliação e treino podem ser feitos depois, na ficha do aluno.</p>
      </form>
    </Drawer>
  );
}
