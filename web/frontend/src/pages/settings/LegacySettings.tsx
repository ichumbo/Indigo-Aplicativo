import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ExternalLink, Lock, LogOut, RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { SubscriptionResponse } from '../../types';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Pill, type PillTone } from '../../components/ui/Pill';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';

export type LegacyTab = 'profile' | 'subscription' | 'sync' | 'security';

const STATUS: Record<string, { label: string; tone: PillTone }> = {
  active: { label: 'Ativa', tone: 'success' },
  grace_period: { label: 'Em tolerância', tone: 'warning' },
  cancelled: { label: 'Cancelada', tone: 'warning' },
  expired: { label: 'Expirada', tone: 'danger' },
};

const PROVIDER: Record<string, string> = { apple: 'App Store', google: 'Google Play', admin: 'Liberada pelo suporte' };

const FEATURES: { title: string; pro: boolean }[] = [
  { title: 'Alunos e prescrições ilimitados', pro: true },
  { title: 'Sincronização com o app dos alunos', pro: false },
  { title: 'Montador de treinos com bi-sets', pro: true },
  { title: 'Protocolos aeróbios e teste de Conconi', pro: true },
  { title: 'Avaliações físicas e dobras cutâneas', pro: true },
  { title: 'Gráficos de carga e 1RM estimado', pro: true },
  { title: 'Identidade visual própria', pro: true },
  { title: 'Assistente com IA', pro: true },
];

const SYNCED: { title: string; text: string }[] = [
  { title: 'Treinos', text: 'Cada treino publicado aparece no app do aluno na hora, com fotos e séries.' },
  { title: 'Execuções', text: 'Séries, cargas e repetições feitas no app voltam para a Evolução.' },
  { title: 'Avaliações e protocolos', text: 'Laudos e prescrições de cardio ficam disponíveis para o aluno consultar.' },
  { title: 'Feedbacks', text: 'O relato pós-treino chega aqui e sua resposta vai como notificação.' },
];

function SettingsSection({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) {
  return (
    <section className="st-sec">
      <div className="st-sec__intro">
        <h2 className="st-sec__title">{title}</h2>
        {text ? <p className="st-sec__text">{text}</p> : null}
      </div>
      <div className="st-sec__body">{children}</div>
    </section>
  );
}

/** Abas Perfil, Assinatura, App e Segurança da página de Configurações. */
export const LegacySettings: React.FC<{ tab: LegacyTab }> = ({ tab }) => {
  if (tab === 'profile') return <ProfileTab />;
  if (tab === 'subscription') return <SubscriptionTab />;
  if (tab === 'sync') return <SyncTab />;
  return <SecurityTab />;
};

function ProfileTab() {
  const { user, trainerProfile, refreshProfile } = useAuth();
  const toast = useToast();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [crefNumber, setCrefNumber] = useState('');
  const [crefState, setCrefState] = useState('SP');
  const [bio, setBio] = useState('');
  const [instagram, setInstagram] = useState('');
  const [workingHours, setWorkingHours] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setPhone(user.phone || '');
    }
    if (trainerProfile) {
      setCrefNumber(trainerProfile.cref_number || '');
      setCrefState(trainerProfile.cref_state || 'SP');
      setBio(trainerProfile.bio || '');
      setInstagram(trainerProfile.instagram || '');
      setWorkingHours(trainerProfile.working_hours || '');
    }
  }, [user, trainerProfile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiClient.put('/profile', { name, phone, crefNumber, crefState, bio, instagram, workingHours });
      await refreshProfile();
      toast.show('Perfil salvo.');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível salvar o perfil. Tente de novo.');
    } finally {
      setSaving(false);
    }
  };

  const cref = crefNumber ? `CREF ${crefNumber}/${crefState}` : 'CREF não informado';

  return (
    <form className="st" onSubmit={handleSave}>
      <div className="st-who">
        <Avatar name={name || user?.name || 'Personal'} src={user?.avatar} large />
        <div className="st-who__text">
          <p className="st-who__name">{name || 'Seu nome'}</p>
          <p className="st-who__meta">
            {cref}
            {user?.email ? ` · ${user.email}` : ''}
          </p>
        </div>
      </div>

      <SettingsSection title="Dados pessoais" text="Aparecem para os alunos no app e nos laudos impressos.">
        <div className="sc-form-grid">
          <div className="dc-field">
            <label htmlFor="st-name">Nome completo</label>
            <input id="st-name" className="dc-input" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="dc-field">
            <label htmlFor="st-phone">Telefone / WhatsApp</label>
            <input id="st-phone" className="dc-input dc-num" type="tel" autoComplete="tel" inputMode="tel" placeholder="(11) 90000-0000" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>
      </SettingsSection>

      <SettingsSection title="Registro profissional" text="Usado no cabeçalho dos laudos de avaliação.">
        <div className="sc-form-grid st-cref">
          <div className="dc-field">
            <label htmlFor="st-cref">Número do CREF</label>
            <input id="st-cref" className="dc-input dc-num" placeholder="123456-G" value={crefNumber} onChange={(e) => setCrefNumber(e.target.value)} />
          </div>
          <div className="dc-field">
            <label htmlFor="st-uf">UF</label>
            <input id="st-uf" className="dc-input" maxLength={2} value={crefState} onChange={(e) => setCrefState(e.target.value.toUpperCase())} />
          </div>
        </div>
      </SettingsSection>

      <SettingsSection title="Apresentação" text="Bio, Instagram e horários mostrados no seu perfil público.">
        <div className="dc-field">
          <label htmlFor="st-bio">Bio e especialidades</label>
          <textarea id="st-bio" className="dc-input" rows={4} placeholder="Ex.: hipertrofia, emagrecimento e reabilitação de lesões" value={bio} onChange={(e) => setBio(e.target.value)} />
        </div>
        <div className="sc-form-grid">
          <div className="dc-field">
            <label htmlFor="st-ig">Instagram</label>
            <input id="st-ig" className="dc-input" placeholder="@seuperfil" value={instagram} onChange={(e) => setInstagram(e.target.value)} />
          </div>
          <div className="dc-field">
            <label htmlFor="st-hours">Horários de atendimento</label>
            <input id="st-hours" className="dc-input" placeholder="Seg a sex, 6h às 21h" value={workingHours} onChange={(e) => setWorkingHours(e.target.value)} />
          </div>
        </div>
      </SettingsSection>

      <div className="st-foot">
        {error ? <p className="dc-form-error" role="alert">{error}</p> : <span />}
        <Button variant="primary" type="submit" disabled={saving}>
          {saving ? 'Salvando…' : 'Salvar perfil'}
        </Button>
      </div>
    </form>
  );
}

function SubscriptionTab() {
  const [sub, setSub] = useState<SubscriptionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<SubscriptionResponse>('/subscription');
      setSub(res.data);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Não foi possível carregar a assinatura.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !sub) return <SkeletonCard lines={5} />;

  const isPro = !!sub?.isPro;
  const status = sub?.status ? STATUS[sub.status] : undefined;
  const planName = isPro ? (sub?.productId?.includes('annual') ? 'PRO anual' : 'PRO mensal') : 'Gratuito';
  const unlimited = (sub?.studentLimit ?? 0) >= 9999;
  const end = sub?.currentPeriodEnd ? new Date(sub.currentPeriodEnd).toLocaleDateString('pt-BR') : null;

  return (
    <div className="st">
      {error ? (
        <div className="sc-error" role="alert">
          <p>{error}</p>
          <Button size="sm" onClick={() => void load()}>Tentar de novo</Button>
        </div>
      ) : null}

      <div className="st-plan">
        <div>
          <p className="st-plan__name">Plano {planName}</p>
          <p className="st-who__meta">
            {status ? <Pill tone={status.tone} dot>{status.label}</Pill> : <Pill dot>Gratuito</Pill>}
            {sub?.provider && PROVIDER[sub.provider] ? <span> · {PROVIDER[sub.provider]}</span> : null}
            {sub?.environment === 'sandbox' ? <span> · ambiente de testes</span> : null}
          </p>
        </div>
        <div className="sc-actions">
          <Button size="sm" variant="ghost" icon={<RefreshCw size={14} />} onClick={() => void load()} disabled={loading}>
            {loading ? 'Atualizando…' : 'Atualizar'}
          </Button>
          {sub?.provider === 'apple' ? (
            <a className="dc-btn dc-btn--secondary dc-btn--sm" href="https://apps.apple.com/account/subscriptions" target="_blank" rel="noreferrer noopener">
              Gerenciar na App Store <ExternalLink size={13} />
            </a>
          ) : null}
          {sub?.provider === 'google' ? (
            <a className="dc-btn dc-btn--secondary dc-btn--sm" href="https://play.google.com/store/account/subscriptions" target="_blank" rel="noreferrer noopener">
              Gerenciar no Google Play <ExternalLink size={13} />
            </a>
          ) : null}
        </div>
      </div>

      <dl className="sc-metrics sc-metrics--3 st-metrics">
        <div>
          <dt>Alunos ativos</dt>
          <dd className="dc-num">
            {sub?.activeStudentsCount ?? 0}
            <small>{unlimited ? ' · sem limite' : ` de ${sub?.studentLimit ?? 1}`}</small>
          </dd>
        </div>
        <div>
          <dt>Ciclo atual até</dt>
          <dd className="dc-num st-metrics__sm">{end ?? '—'}</dd>
        </div>
        <div>
          <dt>Renovação</dt>
          <dd className="st-metrics__sm">{sub?.autoRenew === undefined ? '—' : sub.autoRenew ? 'Automática' : 'Desligada'}</dd>
        </div>
      </dl>

      {!isPro ? (
        <p className="st-note">
          O plano gratuito permite 1 aluno ativo. Para assinar o PRO, abra o app DragonCorp no iPhone ou Android; a cobrança é feita pela loja.
        </p>
      ) : null}

      <SettingsSection title="O que está incluso" text={isPro ? 'Tudo liberado no seu plano.' : 'Itens com cadeado exigem o PRO.'}>
        <ul className="st-feats">
          {FEATURES.map((f) => {
            const ok = isPro || !f.pro;
            return (
              <li key={f.title} data-ok={ok}>
                {ok ? <Check size={15} aria-hidden="true" /> : <Lock size={14} aria-hidden="true" />}
                <span>{f.title}</span>
                {!ok ? <span className="dc-sr-only">(exige PRO)</span> : null}
              </li>
            );
          })}
        </ul>
      </SettingsSection>
    </div>
  );
}

function SyncTab() {
  return (
    <div className="st">
      <SettingsSection title="App do aluno" text="O portal e o app DragonCorp usam a mesma conta. Não há nada para configurar.">
        <ul className="st-list">
          {SYNCED.map((s) => (
            <li key={s.title}>
              <p className="st-list__title">{s.title}</p>
              <p className="st-list__text">{s.text}</p>
            </li>
          ))}
        </ul>
      </SettingsSection>
    </div>
  );
}

function SecurityTab() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);

  const signOut = async () => {
    setLeaving(true);
    try {
      await logout();
    } finally {
      navigate('/login', { replace: true });
    }
  };

  return (
    <div className="st">
      <SettingsSection title="Acesso" text="E-mail usado para entrar no portal e no app.">
        <dl className="st-dl">
          <div>
            <dt>E-mail</dt>
            <dd>{user?.email ?? '—'}</dd>
          </div>
          <div>
            <dt>Senha</dt>
            <dd>
              Para trocar a senha, fale com o suporte DragonCorp. A troca direto pelo portal ainda não está disponível.
            </dd>
          </div>
        </dl>
      </SettingsSection>
      <SettingsSection title="Sessão" text="Encerra o acesso neste navegador.">
        <div>
          <Button icon={<LogOut size={15} />} onClick={() => void signOut()} disabled={leaving}>
            {leaving ? 'Saindo…' : 'Sair da conta'}
          </Button>
        </div>
      </SettingsSection>
    </div>
  );
}
