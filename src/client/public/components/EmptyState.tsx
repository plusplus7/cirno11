import type { Navigate } from '../navigation';

import { SiteLink } from '../navigation';

export function EmptyState({
  title,
  body,
  actionLabel,
  actionHref,
  navigate,
  onAction,
  role,
}: {
  title: string;
  body: string;
  actionLabel?: string;
  actionHref?: string;
  navigate?: Navigate;
  onAction?: () => void;
  role?: 'alert' | 'status';
}) {
  return (
    <div className="empty-state" role={role}>
      <h2>{title}</h2>
      <p>{body}</p>
      {actionLabel && actionHref && navigate && (
        <SiteLink href={actionHref} navigate={navigate}>
          {actionLabel}
        </SiteLink>
      )}
      {actionLabel && onAction && <button onClick={onAction}>{actionLabel}</button>}
    </div>
  );
}
