import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import type { AppNotification } from '../../types';
import { useWorkspace } from '../../workspace/WorkspaceContext';
import { useDismiss } from '../ui/useDismiss';
import { useCounters } from './useCounters';

const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
function ago(iso: string) {
  const diff = (Date.parse(iso) - Date.now()) / 1000;
  if (Number.isNaN(diff)) return '';
  const abs = Math.abs(diff);
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86_400) return rtf.format(Math.round(diff / 3600), 'hour');
  return rtf.format(Math.round(diff / 86_400), 'day');
}

/** Destino da notificação (mesma lógica da página de notificações). */
function targetOf(n: AppNotification) {
  const k = `${n.deep_link ?? ''} ${n.category ?? ''} ${n.type ?? ''}`;
  if (/subscription/.test(k)) return '/configuracoes';
  if (/workout|training/.test(k)) return '/treinos';
  if (/assessment/.test(k)) return '/avaliacoes';
  if (/message/.test(k)) return '/mensagens';
  if (/feedback|pain/.test(k) || n.feedback_id) return '/notificacoes';
  return '/notificacoes';
}

export function NotificationsPopover() {
  const { notifications, markNotificationRead, markAllNotificationsRead } = useWorkspace();
  const { notifications: unread } = useCounters();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  useDismiss(panelRef, open, () => setOpen(false), btnRef);
  const items = notifications.slice(0, 6);

  return (
    <div className="dc-pop-anchor">
      <button
        ref={btnRef}
        type="button"
        className="dc-iconbtn dc-topbar__bell"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread ? `Notificações, ${unread} não lidas` : 'Notificações'}
        onClick={() => setOpen((v) => !v)}
      >
        <Bell size={18} aria-hidden="true" />
        {unread > 0 ? <span className="dc-topbar__badge" aria-hidden="true">{unread > 9 ? '9+' : unread}</span> : null}
      </button>
      {open ? (
        <div ref={panelRef} className="dc-popover dc-notif" role="dialog" aria-label="Notificações">
          <div className="dc-popover__head">
            <p className="dc-popover__title">Notificações</p>
            {unread > 0 ? (
              <button type="button" className="dc-card__action" onClick={markAllNotificationsRead}>
                <CheckCheck size={14} aria-hidden="true" /> Marcar todas como lidas
              </button>
            ) : null}
          </div>
          {items.length === 0 ? (
            <p className="dc-notif__empty">Nenhuma notificação por aqui.</p>
          ) : (
            <ul className="dc-notif__list">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    className="dc-notif__item"
                    data-unread={!n.read}
                    onClick={() => {
                      if (!n.read) markNotificationRead(n.id);
                      setOpen(false);
                      navigate(targetOf(n));
                    }}
                  >
                    <span className="dc-notif__dot" aria-hidden="true" />
                    <span className="dc-notif__body">
                      <span className="dc-notif__title">{n.title}</span>
                      <span className="dc-notif__msg">{n.message ?? n.body}</span>
                    </span>
                    <time className="dc-notif__time" dateTime={n.created_at}>{ago(n.created_at)}</time>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Link to="/notificacoes" className="dc-popover__foot" onClick={() => setOpen(false)}>
            Ver todas as notificações
          </Link>
        </div>
      ) : null}
    </div>
  );
}
