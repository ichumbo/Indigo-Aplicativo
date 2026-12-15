import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Award,
  Save,
  CheckCircle2,
  User,
  Smartphone,
  Lock,
  Camera,
  Check,
  Palette,
  Sparkles,
  RotateCcw,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  Calendar,
  CreditCard,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { SubscriptionResponse } from '../../types';
import {
  generateBrandTokens,
  applyBrandTheme,
  isValidHex,
  normalizeHex,
} from '../../utils/color-contrast-utils';

const COLOR_PRESETS = [
  { id: 'crimson', name: 'Vermelho Dragon', hex: '#D90000' },
  { id: 'electric-blue', name: 'Azul Elétrico', hex: '#2563EB' },
  { id: 'emerald', name: 'Verde Esmeralda', hex: '#10B981' },
  { id: 'amber', name: 'Ouro / Âmbar', hex: '#F59E0B' },
  { id: 'purple', name: 'Roxo Cyber', hex: '#8B5CF6' },
  { id: 'cyan', name: 'Ciano Neon', hex: '#06B6D4' },
  { id: 'pink', name: 'Rosa Intenso', hex: '#EC4899' },
  { id: 'orange', name: 'Laranja Sunset', hex: '#F97316' },
];

export type LegacyTab = 'profile' | 'subscription' | 'sync' | 'security';

/** Abas antigas de Configurações (perfil, assinatura, sync, segurança) renderizadas dentro da SettingsPage nova. */
export const LegacySettings: React.FC<{ tab: LegacyTab }> = ({ tab }) => {
  const { user, trainerProfile, refreshProfile } = useAuth();

  const activeTab: string = tab;
  const [name, setName] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [crefNumber, setCrefNumber] = useState<string>('');
  const [crefState, setCrefState] = useState<string>('SP');
  const [bio, setBio] = useState<string>('');
  const [instagram, setInstagram] = useState<string>('');
  const [workingHours, setWorkingHours] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  // Branding State
  const [primaryColor, setPrimaryColor] = useState<string>(() => {
    return localStorage.getItem('dragoncorp_brand_primary') || '#D90000';
  });
  const [businessName, setBusinessName] = useState<string>('Consultoria Personalizada');
  const [customLogoUrl, setCustomLogoUrl] = useState<string>('');

  const brandTokens = generateBrandTokens(primaryColor);

  // Subscription State
  const [subscription, setSubscription] = useState<SubscriptionResponse | null>(null);
  const [loadingSubscription, setLoadingSubscription] = useState<boolean>(false);
  const [subscriptionError, setSubscriptionError] = useState<string | null>(null);

  const fetchSubscription = async () => {
    try {
      setLoadingSubscription(true);
      setSubscriptionError(null);
      const res = await apiClient.get<SubscriptionResponse>('/subscription');
      setSubscription(res.data);
    } catch (err: any) {
      setSubscriptionError(err?.response?.data?.message || 'Falha ao sincronizar dados da assinatura.');
    } finally {
      setLoadingSubscription(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'subscription') {
      fetchSubscription();
    }
  }, [activeTab]);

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
    setSavedSuccess(false);

    try {
      await apiClient.put('/profile', {
        name,
        phone,
        crefNumber,
        crefState,
        bio,
        instagram,
        workingHours,
      });
      await refreshProfile();
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err) {
      alert('Falha ao salvar configurações.');
    } finally {
      setSaving(false);
    }
  };

  const handleColorSelect = (hex: string) => {
    const normalized = normalizeHex(hex);
    setPrimaryColor(normalized);
    applyBrandTheme(normalized);
    localStorage.setItem('dragoncorp_brand_primary', normalized);
  };

  const handleResetBranding = () => {
    handleColorSelect('#D90000');
    setCustomLogoUrl('');
    setBusinessName('Consultoria Personalizada');
  };

  const trainerAvatar = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, width: '100%', maxWidth: '100%' }}>
      {/* TAB 1: PERFIL */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Trainer Profile Overview Card */}
          <div
            style={{
              backgroundColor: '#141414',
              border: '1px solid #222222',
              borderRadius: 'var(--radius-lg)',
              padding: '20px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{ position: 'relative', width: 64, height: 64, flexShrink: 0 }}>
                <img
                  src={trainerAvatar}
                  alt="Personal Trainer"
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 'var(--radius-md)',
                    objectFit: 'cover',
                    border: '1px solid #2A2A2A',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    bottom: -4,
                    right: -4,
                    width: 20,
                    height: 20,
                    borderRadius: 'var(--radius-xs)',
                    backgroundColor: '#10B981',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '2px solid #141414',
                  }}
                  title="Treinador Verificado Online"
                >
                  <Check size={11} color="#FFFFFF" strokeWidth={3} />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>
                    {name || 'Personal DragonCorp'}
                  </h2>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      backgroundColor: '#D90000',
                      color: '#FFFFFF',
                      padding: '2px 6px',
                      borderRadius: 'var(--radius-xs)',
                    }}
                  >
                    PRO
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4 }}>
                  <span style={{ fontSize: 12, color: '#34D399', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <ShieldCheck size={14} />
                    CREF {crefNumber ? `${crefNumber}/${crefState}` : '123456-G/SP'} (Verificado)
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    • Treinador Oficial DragonCorp
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: '#1E1E1E',
                border: '1px solid #2C2C2C',
                color: 'var(--text-secondary)',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Camera size={13} />
              <span>Alterar Foto</span>
            </button>
          </div>

          {/* Form Fields Card */}
          <div
            style={{
              backgroundColor: '#141414',
              border: '1px solid #222222',
              borderRadius: 'var(--radius-lg)',
              padding: '20px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            <h3 style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', borderBottom: '1px solid #222222', paddingBottom: 10 }}>
              Dados Cadastrais & Especialidades
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
                  Nome Completo
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    backgroundColor: '#181818',
                    border: '1px solid #282828',
                    borderRadius: 'var(--radius-sm)',
                    padding: '9px 12px',
                    fontSize: 13,
                    color: 'var(--text-primary)',
                    outline: 'none',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
                  Telefone / WhatsApp
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(11) 90000-0000"
                  style={{
                    width: '100%',
                    backgroundColor: '#181818',
                    border: '1px solid #282828',
                    borderRadius: 'var(--radius-sm)',
                    padding: '9px 12px',
                    fontSize: 13,
                    color: 'var(--text-primary)',
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 16 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
                  Número do CREF
                </label>
                <input
                  type="text"
                  value={crefNumber}
                  onChange={(e) => setCrefNumber(e.target.value)}
                  placeholder="Ex: 123456-G"
                  style={{
                    width: '100%',
                    backgroundColor: '#181818',
                    border: '1px solid #282828',
                    borderRadius: 'var(--radius-sm)',
                    padding: '9px 12px',
                    fontSize: 13,
                    color: 'var(--text-primary)',
                    outline: 'none',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
                  UF do CREF
                </label>
                <input
                  type="text"
                  maxLength={2}
                  value={crefState}
                  onChange={(e) => setCrefState(e.target.value.toUpperCase())}
                  style={{
                    width: '100%',
                    backgroundColor: '#181818',
                    border: '1px solid #282828',
                    borderRadius: 'var(--radius-sm)',
                    padding: '9px 12px',
                    fontSize: 13,
                    color: 'var(--text-primary)',
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
                Biografia Profissional & Especialidades
              </label>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Ex: Especialista em Fisiologia do Exercício, Hipertrofia e Reabilitação de Lesões..."
                rows={3}
                style={{
                  width: '100%',
                  backgroundColor: '#181818',
                  border: '1px solid #282828',
                  borderRadius: 'var(--radius-sm)',
                  padding: '10px 12px',
                  fontSize: 13,
                  color: 'var(--text-primary)',
                  outline: 'none',
                  resize: 'vertical',
                }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
                  Instagram Profissional
                </label>
                <input
                  type="text"
                  value={instagram}
                  onChange={(e) => setInstagram(e.target.value)}
                  placeholder="@personaldragoncorp"
                  style={{
                    width: '100%',
                    backgroundColor: '#181818',
                    border: '1px solid #282828',
                    borderRadius: 'var(--radius-sm)',
                    padding: '9px 12px',
                    fontSize: 13,
                    color: 'var(--text-primary)',
                    outline: 'none',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
                  Horários de Atendimento
                </label>
                <input
                  type="text"
                  value={workingHours}
                  onChange={(e) => setWorkingHours(e.target.value)}
                  placeholder="Ex: Segunda a Sexta das 06:00 às 21:00"
                  style={{
                    width: '100%',
                    backgroundColor: '#181818',
                    border: '1px solid #282828',
                    borderRadius: 'var(--radius-sm)',
                    padding: '9px 12px',
                    fontSize: 13,
                    color: 'var(--text-primary)',
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            {/* Bottom Form Actions */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: 14,
                borderTop: '1px solid #222222',
                marginTop: 6,
              }}
            >
              {savedSuccess ? (
                <span style={{ color: '#34D399', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle2 size={16} /> Configurações salvas com sucesso!
                </span>
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={saving}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 20px',
                  fontSize: 13,
                  fontWeight: 800,
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: '#D90000',
                  color: '#FFFFFF',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  cursor: saving ? 'not-allowed' : 'pointer',
                  opacity: saving ? 0.7 : 1,
                  transition: 'background-color 0.15s ease',
                }}
                onMouseEnter={(e) => !saving && (e.currentTarget.style.backgroundColor = '#B30000')}
                onMouseLeave={(e) => !saving && (e.currentTarget.style.backgroundColor = '#D90000')}
              >
                <Save size={15} />
                <span>{saving ? 'Salvando...' : 'Salvar Alterações'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB: BRANDING & IDENTIDADE VISUAL */}
      {activeTab === 'subscription' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {subscriptionError && (
            <div
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                color: '#EF4444',
                fontSize: 13,
              }}
            >
              <AlertCircle size={16} />
              <span>{subscriptionError}</span>
            </div>
          )}

          <div
            style={{
              backgroundColor: '#141414',
              border: subscription?.isPro ? '1px solid rgba(217, 0, 0, 0.4)' : '1px solid #222222',
              borderRadius: 'var(--radius-lg)',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: subscription?.isPro ? '#D90000' : '#2A2A2A',
                    color: 'white',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Award size={26} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <h3 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>
                      {subscription?.isPro
                        ? subscription?.productId?.includes('annual')
                          ? 'Plano DragonCorp PRO (Anual)'
                          : 'Plano DragonCorp PRO (Mensal)'
                        : 'Plano DragonCorp Free (Gratuito)'}
                    </h3>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '3px 8px',
                        borderRadius: 'var(--radius-xs)',
                        backgroundColor:
                          subscription?.status === 'active'
                            ? 'rgba(16, 185, 129, 0.15)'
                            : subscription?.status === 'grace_period'
                            ? 'rgba(245, 158, 11, 0.15)'
                            : subscription?.status === 'cancelled'
                            ? 'rgba(251, 146, 60, 0.15)'
                            : 'rgba(156, 163, 175, 0.15)',
                        color:
                          subscription?.status === 'active'
                            ? '#34D399'
                            : subscription?.status === 'grace_period'
                            ? '#F59E0B'
                            : subscription?.status === 'cancelled'
                            ? '#FB923C'
                            : '#9CA3AF',
                        border: '1px solid currentColor',
                        textTransform: 'uppercase',
                      }}
                    >
                      {loadingSubscription
                        ? 'Sincronizando...'
                        : subscription?.status === 'active'
                        ? 'Ativo'
                        : subscription?.status === 'grace_period'
                        ? 'Tolerância'
                        : subscription?.status === 'cancelled'
                        ? 'Cancelado'
                        : subscription?.status === 'expired'
                        ? 'Expirado'
                        : 'Gratuito'}
                    </span>
                    {subscription?.provider && subscription.provider !== 'free' && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: 'var(--radius-xs)',
                          backgroundColor: '#1E1E1E',
                          color: 'var(--text-secondary)',
                          border: '1px solid #333333',
                        }}
                      >
                        {subscription.provider === 'apple'
                          ? 'Apple StoreKit'
                          : subscription.provider === 'google'
                          ? 'Google Play'
                          : 'Admin'}
                      </span>
                    )}
                  </div>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                    {subscription?.isPro
                      ? 'Acesso irrestrito a todas as ferramentas profissionais do ecossistema DragonCorp.'
                      : 'Modo básico para 1 aluno ativo. Faça upgrade pelo aplicativo mobile iOS/Android para ter acesso PRO ilimitado.'}
                  </p>
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                  Limite de Alunos
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: subscription?.isPro ? '#34D399' : '#F59E0B', marginTop: 2 }}>
                  {subscription?.studentLimit && subscription.studentLimit >= 9999
                    ? 'Ilimitados'
                    : `${subscription?.activeStudentsCount ?? 0} de ${subscription?.studentLimit ?? 1}`}
                </div>
              </div>
            </div>

            {/* Ciclo & Metadados */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
                padding: '12px 16px',
                backgroundColor: '#181818',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid #222222',
                fontSize: 12,
                color: 'var(--text-secondary)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Calendar size={14} color="#9CA3AF" />
                  <span>
                    {subscription?.currentPeriodEnd
                      ? `Ciclo até: ${new Date(subscription.currentPeriodEnd).toLocaleDateString('pt-BR')}`
                      : 'Sem expiração definida'}
                  </span>
                </div>
                {subscription?.autoRenew !== undefined && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CreditCard size={14} color="#9CA3AF" />
                    <span>
                      {subscription.autoRenew
                        ? 'Renovação automática ativa'
                        : 'Renovação desativada (acesso garantido até o fim do ciclo)'}
                    </span>
                  </div>
                )}
                {subscription?.environment === 'sandbox' && (
                  <span style={{ color: '#F59E0B', fontWeight: 700 }}>[Ambiente Sandbox Apple]</span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  onClick={fetchSubscription}
                  disabled={loadingSubscription}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: '#242424',
                    border: '1px solid #333333',
                    color: '#E5E5E5',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                  title="Sincronizar dados da assinatura com o servidor"
                >
                  <RefreshCw size={13} className={loadingSubscription ? 'animate-spin' : ''} />
                  <span>Sincronizar</span>
                </button>

                {subscription?.provider === 'apple' && (
                  <a
                    href="https://apps.apple.com/account/subscriptions"
                    target="_blank"
                    rel="noreferrer noopener"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 12px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'rgba(217, 0, 0, 0.15)',
                      border: '1px solid rgba(217, 0, 0, 0.3)',
                      color: '#FF6B6B',
                      fontSize: 12,
                      fontWeight: 600,
                      textDecoration: 'none',
                    }}
                  >
                    <span>Gerenciar na Apple</span>
                    <ExternalLink size={13} />
                  </a>
                )}

                {subscription?.provider === 'google' && (
                  <a
                    href="https://play.google.com/store/account/subscriptions"
                    target="_blank"
                    rel="noreferrer noopener"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 12px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'rgba(59, 130, 246, 0.15)',
                      border: '1px solid rgba(59, 130, 246, 0.3)',
                      color: '#60A5FA',
                      fontSize: 12,
                      fontWeight: 600,
                      textDecoration: 'none',
                    }}
                  >
                    <span>Gerenciar no Google Play</span>
                    <ExternalLink size={13} />
                  </a>
                )}
              </div>
            </div>

            {/* Aviso para Plano Gratuito */}
            {!subscription?.isPro && (
              <div
                style={{
                  backgroundColor: 'rgba(217, 0, 0, 0.08)',
                  border: '1px solid rgba(217, 0, 0, 0.25)',
                  borderRadius: 'var(--radius-md)',
                  padding: '14px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div>
                  <h4 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                    Eleve seu negócio ao nível PRO
                  </h4>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    Para assinar e desbloquear alunos ilimitados, abra o aplicativo DragonCorp no seu iPhone ou Android e contrate com cobrança nativa e segura.
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#FF6B6B', fontWeight: 700 }}>
                  <Smartphone size={16} />
                  <span>Disponível no App Mobile</span>
                </div>
              </div>
            )}

            {/* Grid de Recursos */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: 12,
                backgroundColor: '#181818',
                border: '1px solid #222222',
                borderRadius: 'var(--radius-md)',
                padding: '16px',
              }}
            >
              {[
                { title: 'Alunos & Prescrições Ilimitadas', available: !!subscription?.isPro },
                { title: 'DragonSync™ Live com App dos Alunos', available: true },
                { title: 'Montador Biomecânico de Treinos & Bi-sets', available: !!subscription?.isPro },
                { title: 'Protocolos Aeróbios & Teste de Conconi', available: !!subscription?.isPro },
                { title: 'Avaliações Físicas & Dobras Cutâneas', available: !!subscription?.isPro },
                { title: 'Gráficos de Sobrecarga & 1RM Estimado', available: !!subscription?.isPro },
                { title: 'Identidade Visual & Cores Personalizadas', available: !!subscription?.isPro },
                { title: 'Assistente com Inteligência Artificial DragonCorp', available: !!subscription?.isPro },
              ].map((feat, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13,
                    color: feat.available ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  {feat.available ? (
                    <Check size={15} color="#34D399" />
                  ) : (
                    <Lock size={15} color="#666666" />
                  )}
                  <span>{feat.title}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DRAGONSYNC */}
      {activeTab === 'sync' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            style={{
              backgroundColor: '#141414',
              border: '1px solid #222222',
              borderRadius: 'var(--radius-lg)',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#34D399',
                }}
              >
                <Smartphone size={22} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>
                    Motor DragonSync™ de Sincronização Mobile
                  </h3>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#10B981', fontWeight: 700 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: '#10B981' }} />
                    Conectado
                  </span>
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Garante envio imediato de fichas, execuções de séries em tempo real e notificações push para os alunos.
                </p>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 12,
              }}
            >
              <div style={{ backgroundColor: '#181818', border: '1px solid #222222', padding: '14px 16px', borderRadius: 'var(--radius-md)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Latência Média</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#34D399', marginTop: 2 }}>&lt; 85 ms</div>
              </div>
              <div style={{ backgroundColor: '#181818', border: '1px solid #222222', padding: '14px 16px', borderRadius: 'var(--radius-md)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>App Mobile Compatível</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', marginTop: 2 }}>DragonCorp iOS / Android v2.4</div>
              </div>
              <div style={{ backgroundColor: '#181818', border: '1px solid #222222', padding: '14px 16px', borderRadius: 'var(--radius-md)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Protocolo de Rede</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#38BDF8', marginTop: 2 }}>WebSocket / REST TLS 1.3</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SEGURANÇA */}
      {activeTab === 'security' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            style={{
              backgroundColor: '#141414',
              border: '1px solid #222222',
              borderRadius: 'var(--radius-lg)',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>
              Segurança & Credenciais de Acesso
            </h3>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Altere sua senha de acesso ou encerre sessões ativas no ecossistema DragonCorp.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 16, maxWidth: 640 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
                  Nova Senha
                </label>
                <input
                  type="password"
                  placeholder="••••••••"
                  style={{
                    width: '100%',
                    backgroundColor: '#181818',
                    border: '1px solid #282828',
                    borderRadius: 'var(--radius-sm)',
                    padding: '9px 12px',
                    fontSize: 13,
                    color: 'var(--text-primary)',
                    outline: 'none',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
                  Confirmar Nova Senha
                </label>
                <input
                  type="password"
                  placeholder="••••••••"
                  style={{
                    width: '100%',
                    backgroundColor: '#181818',
                    border: '1px solid #282828',
                    borderRadius: 'var(--radius-sm)',
                    padding: '9px 12px',
                    fontSize: 13,
                    color: 'var(--text-primary)',
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            <div style={{ paddingTop: 12 }}>
              <button
                type="button"
                style={{
                  padding: '8px 16px',
                  fontSize: 12,
                  fontWeight: 700,
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: '#1E1E1E',
                  border: '1px solid #2C2C2C',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                }}
              >
                Atualizar Senha de Acesso
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
