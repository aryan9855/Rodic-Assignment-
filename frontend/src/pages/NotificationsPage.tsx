import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Mail, CheckCheck, ChevronDown, ChevronUp } from 'lucide-react';
import api, { formatISTBanner } from '../api';
import { Button, PageHeader, EmptyState, TableSkeleton, useToast } from '../components/ui';

export const NotificationsPage: React.FC = () => {
  const { showToast } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api
      .get('/notifications')
      .then((res) => {
        setItems(res.data.notifications);
        setUnreadCount(res.data.unreadCount);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: number) => {
    await api.patch(`/notifications/${id}/read`);
    showToast('Notification marked read', 'success');
    load();
  };

  const markAllRead = async () => {
    await api.patch('/notifications/read-all');
    showToast('All notifications marked read', 'success');
    load();
  };

  const toggleExpand = (id: number) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description={`${unreadCount} unread alert${unreadCount === 1 ? '' : 's'} across in-app and email outbox`}
        actions={
          unreadCount > 0 ? (
            <Button variant="secondary" icon={<CheckCheck className="w-4 h-4" />} onClick={markAllRead}>
              Mark all read
            </Button>
          ) : undefined
        }
      />

      {loading ? (
        <TableSkeleton rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-8 h-8" />}
          title="No notifications yet"
          description="Alerts appear here when grievances are raised, paused, resolved, or escalated."
        />
      ) : (
        <div className="bg-[var(--color-paper)] border border-[var(--color-border)] rounded-[var(--radius-panel)] divide-y divide-[var(--color-border)] overflow-hidden">
          {items.map((n) => {
            const isOpen = !!expanded[n.id];
            return (
              <div
                key={n.id}
                className={`p-4 transition-colors ${!n.is_read ? 'bg-[var(--color-sign-green-soft)]/35' : 'bg-[var(--color-paper)]'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleExpand(n.id)}
                    className="flex-1 text-left flex items-start gap-3"
                  >
                    <span
                      aria-label={n.is_read ? 'Read' : 'Unread'}
                      className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${
                        n.is_read ? 'bg-transparent border border-[var(--color-border)]' : 'bg-[var(--color-sign-green)]'
                      }`}
                    />
                    <span className="mt-0.5 text-[var(--color-muted)] shrink-0" title={`Channel: ${n.channel}`}>
                      {n.channel === 'email' ? <Mail className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`text-sm ${!n.is_read ? 'font-semibold text-[var(--color-asphalt)]' : 'font-medium text-[var(--color-asphalt)]'}`}>
                          {n.subject}
                        </span>
                        <span className="text-xs text-[var(--color-muted)] tabular-nums">
                          {formatISTBanner(n.created_at)}
                        </span>
                      </div>
                      {!isOpen && (
                        <p className="text-xs text-[var(--color-muted)] truncate mt-0.5">{n.body}</p>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    {!n.is_read && (
                      <Button size="sm" variant="ghost" onClick={() => markRead(n.id)}>
                        Mark read
                      </Button>
                    )}
                    <button
                      type="button"
                      aria-label={isOpen ? 'Collapse message' : 'Expand message'}
                      onClick={() => toggleExpand(n.id)}
                      className="p-1.5 rounded-[var(--radius-control)] text-[var(--color-muted)] hover:bg-[var(--color-road)]"
                    >
                      {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-3 pl-11 space-y-2">
                    <p className="text-sm text-[var(--color-asphalt)] leading-relaxed">{n.body}</p>
                    {n.grievance_id && (
                      <Link
                        to={`/grievances/${n.grievance_id}`}
                        className="inline-block text-xs font-medium text-[var(--color-sign-green)] hover:underline"
                      >
                        Open grievance &rarr;
                      </Link>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
