import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Copy, ImageUp, Link2, MessageCircle, MessageSquare, Phone, RotateCcw, Share2, Users } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { Button } from '../components/ui/Button';
import { Card, CardHead } from '../components/ui/Card';
import { Tabs } from '../components/ui/Tabs';
import { Avatar } from '../components/ui/Avatar';
import { FilterPill, Pill } from '../components/ui/Pill';
import { SearchInput } from '../components/ui/SearchInput';
import { SkeletonCard } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/Toast';
import { apiError, normalizeWhatsappPhone, whatsappLink } from '../finance/logic';
import { applyBrandTheme, getBestTextColor, isValidHex, normalizeHex } from '../utils/color-contrast-utils';
import type { LegacyTab } from './settings/LegacySettings';
import '../styles/workouts.css';
import '../styles/phase3.css';

const LegacySettings = lazy(() => import('./settings/LegacySettings').then((m) => ({ default: m.LegacySettings })));

type TabId = 'perfil' | 'identidade' | 'cadastro' | 'contatos' | 'assinatura' | 'sincronizacao' | 'seguranca';
const TABS: { id: TabId; label: string }[] = [
  { id: 'perfil', label: 'Perfil' },
  { id: 'identidade', label: 'Identidade' },
  { id: 'cadastro', label: 'Link de cadastro' },
  { id: 'contatos', label: 'Contatos' },
  { id: 'assinatura', label: 'Assinatura' },
  { id: 'sincronizacao', label: 'App' },
  { id: 'seguranca', label: 'Segurança' },
];
const LEGACY: Partial<Record<TabId, LegacyTab>> = { perfil: 'profile', assinatura: 'subscription', sincronizacao: 'sync', seguranca: 'security' };

/** Evento para o shell atualizar nome/logo sem recarregar. */
export const BRANDING_EVENT = 'dc:branding';

export function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('aba');
  const tab: TabId = TABS.some((t) => t.id === raw) ? (raw as TabId) : raw === 'branding' ? 'identidade' : 'perfil';
  const legacy = LEGACY[tab];

  return (
    <>
      <div className="dc-page-head" data-tour="settings.head">
        <div>
          <h1 className="dc-page-title">Configurações</h1>
          <p className="dc-page-sub">Perfil, identidade visual, convite de alunos e conta.</p>
        </div>
      </div>
      <div style={{ marginBottom: 16 }}>
        <Tabs<TabId> label="Seções de configurações" items={TABS} value={tab} onChange={(id) => setParams(id === 'perfil' ? {} : { aba: id }, { replace: true })} />
      </div>
      {legacy ? (
        <Suspense fallback={<SkeletonCard lines={5} />}>
          <LegacySettings tab={legacy} />
        </Suspense>
      ) : tab === 'identidade' ? (
        <IdentityTab />
      ) : tab === 'cadastro' ? (
        <RegistrationTab />
      ) : (
        <ContactsTab />
      )}
    </>
  );
}

/* ------------------------------ Identidade ------------------------------ */

const PRESETS = ['#D90000', '#2563EB', '#10B981', '#F59E0B', '#8B5CF6', '#06B6D4', '#EC4899', '#F97316'];
const DEFAULT_COLOR = '#D90000';

interface Branding {
  primaryColor: string | null;
  logoUrl: string | null;
  brandName: string | null;
  slogan: string | null;
}

function IdentityTab() {
  const { user } = useAuth();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [name, setName] = useState('');
  const [slogan, setSlogan] = useState('');
  const [logo, setLogo] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user?.id) return;
    apiClient
      .get(`/branding/${user.id}`)
      .then((r) => {
        const b: Branding = r.data?.branding ?? {};
        setColor(b.primaryColor && isValidHex(b.primaryColor) ? b.primaryColor.toUpperCase() : DEFAULT_COLOR);
        setName(b.brandName ?? '');
        setSlogan(b.slogan ?? '');
        setLogo(b.logoUrl ?? null);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [user?.id]);

  const valid = isValidHex(color);
  const on = valid ? getBestTextColor(color) : '#FFFFFF';

  const publish = (b: Branding) => {
    if (b.primaryColor && isValidHex(b.primaryColor)) {
      applyBrandTheme(b.primaryColor);
      localStorage.setItem('dragoncorp_brand_primary', b.primaryColor);
    }
    window.dispatchEvent(new CustomEvent(BRANDING_EVENT, { detail: b }));
  };

  const save = async (override?: Partial<{ color: string; name: string; slogan: string }>) => {
    const c = normalizeHex(override?.color ?? color).toUpperCase();
    setSaving(true);
    try {
      const r = await apiClient.put('/branding', {
        primaryColor: c,
        brandName: (override?.name ?? name).trim() || null,
        slogan: (override?.slogan ?? slogan).trim() || null,
      });
      publish(r.data.branding);
      toast.show('Identidade salva. Seus alunos veem a nova cor no app.');
    } catch (e) {
      toast.show(apiError(e, 'Não foi possível salvar a identidade.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const upload = async (file: File) => {
    const fd = new FormData();
    fd.append('logo', file);
    setSaving(true);
    try {
      const r = await apiClient.post('/branding/logo', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setLogo(r.data.branding?.logoUrl ?? null);
      publish(r.data.branding);
      toast.show('Logo atualizada.');
    } catch (e) {
      toast.show(apiError(e, 'Logo inválida (PNG, JPG ou WebP até 2 MB).'), 'error');
    } finally {
      setSaving(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  if (loading) return <SkeletonCard lines={6} />;

  return (
    <div className="st-grid">
      <Card>
        <CardHead title="Identidade visual" />
        <form className="p3-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <div className="dc-field" style={{ margin: 0 }}>
            <label htmlFor="st-name">Nome da marca</label>
            <input id="st-name" className="dc-input" maxLength={80} value={name} placeholder="Ex.: Studio Ana Lima" onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="dc-field" style={{ margin: 0 }}>
            <label htmlFor="st-slogan">Slogan (opcional)</label>
            <input id="st-slogan" className="dc-input" maxLength={120} value={slogan} onChange={(e) => setSlogan(e.target.value)} />
          </div>
          <div>
            <span className="wk-apply__label">Cor principal</span>
            <div className="st-swatches" role="group" aria-label="Cores sugeridas">
              {PRESETS.map((p) => (
                <button key={p} type="button" className="st-swatch" style={{ background: p }} aria-label={`Cor ${p}`} aria-pressed={color.toUpperCase() === p} onClick={() => setColor(p)} />
              ))}
            </div>
            <div className="st-color" style={{ marginTop: 10 }}>
              <input type="color" aria-label="Escolher cor" value={valid ? color : DEFAULT_COLOR} onChange={(e) => setColor(e.target.value.toUpperCase())} />
              <label htmlFor="st-hex" className="dc-sr-only">Código hexadecimal</label>
              <input id="st-hex" className="dc-input" style={{ width: 130, fontVariantNumeric: 'tabular-nums' }} value={color} maxLength={7} spellCheck={false} onChange={(e) => setColor(e.target.value.toUpperCase())} />
              {!valid ? <span className="dc-form-error" style={{ margin: 0 }}>Use o formato #RRGGBB</span> : null}
            </div>
          </div>
          <div>
            <span className="wk-apply__label">Logo</span>
            <div className="p3-row">
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="dc-sr-only" id="st-logo" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
              <Button icon={<ImageUp size={15} />} disabled={saving} onClick={() => fileRef.current?.click()}>{logo ? 'Trocar logo' : 'Enviar logo'}</Button>
              <span className="p3-hint">PNG, JPG ou WebP até 2 MB.</span>
            </div>
          </div>
          <div className="p3-row" style={{ marginTop: 4 }}>
            <Button type="submit" variant="primary" disabled={saving || !valid}>{saving ? 'Salvando…' : 'Salvar identidade'}</Button>
            <Button variant="ghost" icon={<RotateCcw size={14} />} disabled={saving} onClick={() => { setColor(DEFAULT_COLOR); void save({ color: DEFAULT_COLOR }); }}>Voltar ao padrão</Button>
          </div>
        </form>
      </Card>

      <div className="p3-col">
        <span className="wk-apply__label" style={{ margin: 0 }}>Prévia no app do aluno</span>
        <div className="st-preview" aria-label="Prévia da identidade">
          <div className="st-preview__bar">
            <span className="st-preview__logo" style={{ background: logo ? '#000' : valid ? color : DEFAULT_COLOR, color: on }}>
              {logo ? <img src={logo} alt="" /> : (name.trim()[0] ?? 'D').toUpperCase()}
            </span>
            <span style={{ minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 14 }}>{name.trim() || 'DragonCorp'}</b>
              {slogan.trim() ? <span className="p3-hint">{slogan.trim()}</span> : null}
            </span>
          </div>
          <div className="st-preview__body">
            <div className="st-preview__hero" style={{ background: valid ? color : DEFAULT_COLOR, color: on }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', opacity: 0.85 }}>HOJE</span>
              <b style={{ display: 'block', fontSize: 22 }}>Treino A · Peito e tríceps</b>
              <span style={{ fontSize: 13, opacity: 0.9 }}>6 exercícios · 55 min</span>
            </div>
            <div className="st-preview__btn" style={{ background: valid ? color : DEFAULT_COLOR, color: on }}>Começar treino</div>
            <div className="p3-row"><Pill tone="brand">Check-in da semana</Pill><Pill>Mensagens</Pill></div>
          </div>
        </div>
        <p className="p3-hint">O portal muda para a nova cor ao salvar. O contraste do texto é ajustado automaticamente.</p>
      </div>
    </div>
  );
}

/* ---------------------------- Link de cadastro --------------------------- */

type Flow = 'complete' | 'quick' | 'anamnesis';
const FLOWS: { id: Flow; label: string; hint: string }[] = [
  { id: 'complete', label: 'Cadastro completo', hint: 'Dados, objetivo e anamnese.' },
  { id: 'quick', label: 'Cadastro rápido', hint: 'Só nome e contato; o resto depois.' },
  { id: 'anamnesis', label: 'Anamnese primeiro', hint: 'Começa pelo questionário de saúde.' },
];

function RegistrationTab() {
  const { user } = useAuth();
  const toast = useToast();
  const [flow, setFlow] = useState<Flow>('complete');
  const trainerId = user?.id ?? 'trainer';
  const link = `https://dragoncorp.com.br/cadastro/${encodeURIComponent(trainerId)}?fluxo=${flow}`;
  const code = user?.trainerCode ?? '—';
  const message = `Olá! ${user?.name ?? 'Seu personal'} convidou você para o DragonCorp.\n\nFaça seu cadastro: ${link}\nCódigo do personal: *${code}*`;

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.show(`${what} copiado.`);
    } catch {
      toast.show('Não foi possível copiar. Selecione e copie manualmente.', 'error');
    }
  };

  return (
    <div className="st-grid">
      <Card>
        <CardHead title="Link de cadastro" icon={<Link2 size={16} />} />
        <div className="p3-form">
          <div className="dc-filters" role="group" aria-label="Tipo de cadastro">
            {FLOWS.map((f) => <FilterPill key={f.id} active={flow === f.id} onClick={() => setFlow(f.id)}>{f.label}</FilterPill>)}
          </div>
          <p className="p3-hint">{FLOWS.find((f) => f.id === flow)?.hint}</p>
          <div className="st-link"><Link2 size={15} color="var(--brand)" /><span style={{ flex: 1 }}>{link}</span></div>
          <div className="p3-row">
            <Button variant="primary" icon={<Copy size={14} />} onClick={() => void copy(link, 'Link')}>Copiar link</Button>
            <a className="dc-btn dc-btn--secondary" href={whatsappLink(null, message)} target="_blank" rel="noopener noreferrer"><Share2 size={14} />Enviar pelo WhatsApp</a>
            <Button variant="ghost" onClick={() => void copy(message, 'Convite')}>Copiar convite</Button>
          </div>
        </div>
      </Card>
      <Card>
        <CardHead title="Código do personal" />
        <p className="st-code">{code}</p>
        <p className="p3-hint" style={{ margin: '6px 0 12px' }}>O aluno também pode digitar este código no app para se vincular a você.</p>
        <Button icon={<Copy size={14} />} disabled={code === '—'} onClick={() => void copy(code, 'Código')}>Copiar código</Button>
      </Card>
    </div>
  );
}

/* -------------------------------- Contatos -------------------------------- */

type ContactFilter = 'all' | 'active' | 'no-phone';

function ContactsTab() {
  const { students } = useWorkspace();
  const [filter, setFilter] = useState<ContactFilter>('all');
  const [query, setQuery] = useState('');
  const counts = useMemo(
    () => ({ total: students.length, active: students.filter((s) => s.active).length, whatsapp: students.filter((s) => normalizeWhatsappPhone(s.phone)).length }),
    [students],
  );
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students
      .filter((s) => (filter === 'active' ? s.active : filter === 'no-phone' ? !normalizeWhatsappPhone(s.phone) : true))
      .filter((s) => !q || s.searchText.includes(q) || s.name.toLowerCase().includes(q))
      .toSorted((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [students, filter, query]);

  return (
    <>
      <div className="p3-stats p3-stats--3">
        <div className="dc-stat"><span className="dc-stat__label">Alunos</span><span className="dc-stat__value">{counts.total}</span></div>
        <div className="dc-stat"><span className="dc-stat__label">Ativos</span><span className="dc-stat__value">{counts.active}</span></div>
        <div className="dc-stat"><span className="dc-stat__label">Com WhatsApp</span><span className="dc-stat__value">{counts.whatsapp}</span></div>
      </div>
      <div className="dc-toolbar">
        <div className="dc-filters" role="group" aria-label="Filtrar contatos">
          <FilterPill active={filter === 'all'} onClick={() => setFilter('all')}>Todos</FilterPill>
          <FilterPill active={filter === 'active'} onClick={() => setFilter('active')}>Ativos</FilterPill>
          <FilterPill active={filter === 'no-phone'} onClick={() => setFilter('no-phone')}>Sem telefone</FilterPill>
        </div>
        <div className="dc-toolbar__search"><SearchInput label="Buscar contato" placeholder="Buscar aluno…" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
      </div>
      <Card>
        {list.length === 0 ? <p className="p3-hint">Nenhum contato neste filtro.</p> : null}
        {list.map((s) => {
          const wa = normalizeWhatsappPhone(s.phone);
          return (
            <div key={s.id} className="p3-list-row">
              <Avatar src={s.avatar} name={s.name} />
              <div style={{ minWidth: 0 }}>
                <Link to={`/alunos/${s.id}`} className="p3-list-row__title" style={{ color: 'inherit', display: 'block' }}>{s.name}</Link>
                <span className="p3-list-row__sub">{s.phone || 'Sem telefone'} · {s.active ? 'Ativo' : 'Inativo'}</span>
              </div>
              <div className="fi-actions">
                {wa ? (
                  <>
                    <a className="dc-btn dc-btn--ghost dc-btn--sm dc-btn--icon" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp de ${s.name}`}><MessageCircle size={15} /></a>
                    <a className="dc-btn dc-btn--ghost dc-btn--sm dc-btn--icon" href={`tel:+${wa}`} aria-label={`Ligar para ${s.name}`}><Phone size={15} /></a>
                  </>
                ) : (
                  <Link className="dc-btn dc-btn--ghost dc-btn--sm" to={`/alunos/${s.id}`}><Users size={14} />Completar</Link>
                )}
                <Link className="dc-btn dc-btn--ghost dc-btn--sm dc-btn--icon" to={`/mensagens?studentId=${s.id}`} aria-label={`Chat com ${s.name}`}><MessageSquare size={15} /></Link>
              </div>
            </div>
          );
        })}
      </Card>
    </>
  );
}

export default SettingsPage;
