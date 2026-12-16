import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play } from 'lucide-react';
import { summarize, type TourSummaryItem } from '../../../../onboarding-engine';
import { useOnboardingController, useOnboardingSnapshot } from '../onboarding/context';

const STATUS: Record<string, string> = {
  not_started: 'Novo',
  in_progress: 'Em andamento',
  paused: 'Pausado',
  completed: 'Concluído',
  skipped: 'Pulado',
};

/** Central de tutoriais: refazer o inicial, aprender módulo, continuar, concluídos e novidades. */
export function TutorialsPage() {
  const c = useOnboardingController();
  const snap = useOnboardingSnapshot();
  const navigate = useNavigate();
  const summary = useMemo(() => (snap.state ? summarize(snap.tours, snap.state) : null), [snap.state, snap.tours]);

  useEffect(() => () => c.markAppVersionSeen(), [c]);

  const open = (item: TourSummaryItem, restart: boolean) => {
    c.requestStart(item.tour.id, { restart });
    if (item.tour.route) navigate(item.tour.route);
  };

  const modules = summary?.items.filter((i) => !i.tour.isIntro) ?? [];

  return (
    <div className="dc-help">
      <div className="dc-page-head">
        <div>
          <h1 className="dc-page-title">Tutoriais</h1>
          <p className="dc-page-sub">Aprenda cada área do portal no seu ritmo.</p>
        </div>
      </div>

      {summary?.intro ? (
        <button type="button" className="dc-help__hero" onClick={() => open(summary.intro!, true)}>
          <span className="dc-help__hero-icon" aria-hidden="true">
            <Play size={18} />
          </span>
          <span>
            <span className="dc-help__row-title">Refazer tutorial inicial</span>
            <span className="dc-help__row-hint" style={{ display: 'block' }}>Um passeio rápido pelas áreas principais</span>
          </span>
        </button>
      ) : null}

      {summary?.interrupted.length ? (
        <Section title="Continuar de onde parou">
          {summary.interrupted.map((item) => (
            <Row key={item.tour.id} item={item} label={`Passo ${item.progress.stepIndex + 1} de ${item.tour.steps.length}`} onClick={() => open(item, false)} />
          ))}
        </Section>
      ) : null}

      {summary?.whatsNew.length ? (
        <Section title="Novidades">
          {summary.whatsNew.map((item) => (
            <Row key={item.tour.id} item={item} label="Novo" onClick={() => open(item, true)} />
          ))}
        </Section>
      ) : null}

      <Section title="Aprender um módulo">
        {modules.map((item) => (
          <Row
            key={item.tour.id}
            item={item}
            label={STATUS[item.progress.status]}
            onClick={() => open(item, item.progress.status !== 'in_progress' && item.progress.status !== 'paused')}
          />
        ))}
      </Section>

      <div className="dc-help__settings">
        <label className="dc-help__toggle">
          <input type="checkbox" checked={!snap.state?.autoStartDisabled} onChange={(e) => c.setAutoStartDisabled(!e.target.checked)} />
          Abrir tutoriais automaticamente no primeiro acesso a cada tela
        </label>
        <button type="button" className="dc-help__reset" onClick={() => c.reset()}>
          Reiniciar todos os tutoriais
        </button>
        {summary ? (
          <p className="dc-page-sub">
            {summary.completed.length} de {summary.items.length} concluídos
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="dc-help__section">
      <h2 className="dc-help__label">{title}</h2>
      <div className="dc-help__group">{children}</div>
    </section>
  );
}

function Row({ item, label, onClick }: { item: TourSummaryItem; label: string; onClick: () => void }) {
  return (
    <button type="button" className="dc-help__row" onClick={onClick} aria-label={`${item.tour.title}. ${label}. Abre a tela e inicia o tutorial`}>
      <span>
        <span className="dc-help__row-title">{item.tour.title}</span>
        <span className="dc-help__row-hint" style={{ display: 'block' }}>{item.tour.description}</span>
      </span>
      <span className="dc-help__chip" data-done={item.progress.status === 'completed' ? 'true' : undefined}>
        {label}
      </span>
    </button>
  );
}
