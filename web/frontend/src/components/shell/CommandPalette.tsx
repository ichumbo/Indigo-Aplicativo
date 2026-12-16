import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Search, UserPlus, Dumbbell, ClipboardList, MessageSquare, CornerDownLeft, LayoutTemplate, Send, MessageSquareText, CalendarClock } from 'lucide-react';
import { ALL_NAV } from './nav';
import { useWorkspace } from '../../workspace/WorkspaceContext';
import { Avatar } from '../ui/Avatar';

interface Entry {
  id: string;
  group: 'Ações' | 'Páginas' | 'Alunos';
  label: string;
  hint?: string;
  icon: React.ReactNode;
  haystack: string;
  run: () => void;
}

const GROUP_ORDER: Record<Entry['group'], number> = { Ações: 0, Páginas: 1, Alunos: 2 };

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Montado só quando aberto (estado inicial vem das props). */
export function CommandPalette({ initialQuery, onClose }: { initialQuery: string; onClose: () => void }) {
  const navigate = useNavigate();
  const { students } = useWorkspace();
  const [query, setQuery] = useState(initialQuery);
  const [index, setIndex] = useState(0);
  const deferred = useDeferredValue(query);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);


  const entries = useMemo<Entry[]>(() => {
    const go = (to: string) => () => {
      navigate(to);
      onClose();
    };
    const actions: Entry[] = [
      { id: 'a-aluno', group: 'Ações', label: 'Novo aluno', icon: <UserPlus size={16} />, haystack: 'novo aluno cadastrar', run: go('/alunos?novo=1') },
      { id: 'a-treino', group: 'Ações', label: 'Montar treino', icon: <Dumbbell size={16} />, haystack: 'novo treino montar ficha', run: go('/treinos/novo') },
      { id: 'a-aval', group: 'Ações', label: 'Nova avaliação', icon: <ClipboardList size={16} />, haystack: 'nova avaliacao fisica', run: go('/avaliacoes?nova=1') },
      { id: 'a-modelo', group: 'Ações', label: 'Novo modelo de treino', icon: <LayoutTemplate size={16} />, haystack: 'novo modelo template biblioteca treino', run: go('/treinos/modelos/novo') },
      { id: 'a-aplicar', group: 'Ações', label: 'Aplicar modelo a alunos', icon: <Send size={16} />, haystack: 'aplicar modelo treino varios alunos em massa', run: go('/treinos?aba=modelos&aplicarPara=') },
      { id: 'a-modelos', group: 'Ações', label: 'Biblioteca de modelos', icon: <LayoutTemplate size={16} />, haystack: 'modelos templates biblioteca', run: go('/treinos?aba=modelos') },
      { id: 'a-vencendo', group: 'Ações', label: 'Treinos vencendo', icon: <CalendarClock size={16} />, haystack: 'renovar validade vencendo vencidos treino', run: go('/treinos?filtro=expiring') },
      { id: 'a-feedback', group: 'Ações', label: 'Responder feedbacks', icon: <MessageSquareText size={16} />, haystack: 'feedback responder relato dor', run: go('/feedbacks') },
      { id: 'a-msg', group: 'Ações', label: 'Enviar mensagem', icon: <MessageSquare size={16} />, haystack: 'mensagem chat enviar', run: go('/mensagens') },
    ];
    const pages: Entry[] = ALL_NAV.map((n) => {
      const Icon = n.icon;
      return { id: `p-${n.to}`, group: 'Páginas', label: n.label, icon: <Icon size={16} />, haystack: norm(`${n.label} ${n.keywords ?? ''}`), run: go(n.to) };
    });
    const people: Entry[] = students.map((s) => ({
      id: `s-${s.id}`,
      group: 'Alunos',
      label: s.name,
      hint: s.planName ?? s.goal,
      icon: <Avatar src={s.avatar} name={s.name} />,
      haystack: norm(s.searchText),
      run: go(`/alunos/${s.id}`),
    }));
    return [...actions, ...pages, ...people];
  }, [students, navigate, onClose]);

  const results = useMemo(() => {
    const q = norm(deferred.trim());
    if (!q) return entries.filter((e) => e.group !== 'Alunos').concat(entries.filter((e) => e.group === 'Alunos').slice(0, 5));
    const scored: { e: Entry; score: number }[] = [];
    for (const e of entries) {
      const label = norm(e.label);
      const score = label.startsWith(q) || label.includes(` ${q}`) ? 3 : label.includes(q) ? 2 : e.haystack.includes(q) ? 1 : 0;
      if (score) scored.push({ e, score });
    }
    // Ordena por grupo e depois por relevância: cada título de grupo aparece uma única vez.
    return scored
      .toSorted((x, y) => GROUP_ORDER[x.e.group] - GROUP_ORDER[y.e.group] || y.score - x.score)
      .slice(0, 30)
      .map((x) => x.e);
  }, [entries, deferred]);

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIndex((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      results[index]?.run();
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return createPortal(
    <>
      <div className="dc-overlay" onClick={onClose} aria-hidden="true" />
      <div className="dc-modal dc-cmd" role="dialog" aria-modal="true" aria-label="Paleta de comandos" onKeyDown={onKeyDown}>
        <div className="dc-cmd__input">
          <Search size={18} color="var(--dc-text-3)" aria-hidden="true" />
          <input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            placeholder="Buscar alunos, páginas, ações…"
            aria-label="Buscar comando"
            aria-controls="dc-cmd-list"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd className="dc-kbd">Esc</kbd>
        </div>
        <div className="dc-cmd__list" id="dc-cmd-list" role="listbox" ref={listRef}>
          {results.length === 0 ? <p className="dc-empty__text" style={{ padding: 16 }}>Nada encontrado para “{query}”.</p> : null}
          {results.map((r, i) => {
            const header = i === 0 || results[i - 1].group !== r.group ? <p className="dc-cmd__group">{r.group}</p> : null;
            return (
              <div key={r.id}>
                {header}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === index}
                  className="dc-cmd__item"
                  onMouseMove={() => setIndex(i)}
                  onClick={r.run}
                >
                  {r.icon}
                  <span>{r.label}</span>
                  {r.hint ? <small>{r.hint}</small> : i === index ? <small><CornerDownLeft size={13} /></small> : null}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </>,
    document.body,
  );
}
