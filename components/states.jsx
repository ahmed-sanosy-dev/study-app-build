import Link from 'next/link';
import { AlertIcon, OfflineIcon } from './icons';

export function ScreenSkeleton({ rows = 3 }) {
  return (
    <div className="stack" aria-busy="true" aria-live="polite">
      <div className="skel skel--line" style={{ width: '42%' }} />
      <div className="skel" style={{ height: 104, borderRadius: 'var(--r-lg)' }} />
      <div className="skel skel--line" style={{ width: '30%', marginBlockStart: 8 }} />
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="skel skel--row" />
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, line, action }) {
  return (
    <div className="card">
      <div className="empty">
        {icon ? <div className="icon-circle icon-circle--lg">{icon}</div> : null}
        <div className="empty__title">{title}</div>
        <div className="empty__line">{line}</div>
        {action || null}
      </div>
    </div>
  );
}

export function ErrorState({ title = 'حصلت مشكلة', line = 'الحاجة دي مظبطتش دلوقتي. جرّب تاني بعد لحظة.', retryHref, retryLabel = 'جرب تاني' }) {
  return (
    <div className="card card--tint">
      <div className="empty">
        <div className="icon-circle icon-circle--lg">
          <AlertIcon />
        </div>
        <div className="empty__title">{title}</div>
        <div className="empty__line">{line}</div>
        {retryHref ? (
          <Link className="btn btn--secondary btn--sm" href={retryHref}>
            {retryLabel}
          </Link>
        ) : null}
      </div>
    </div>
  );
}

export function OfflineStrip({ children = 'مفيش نت دلوقتي. اللي بتكتبه بيتحفظ على الجهاز.' }) {
  return (
    <div className="offline" role="status">
      <OfflineIcon />
      <span>{children}</span>
    </div>
  );
}

export function Toast({ children, href, actionLabel }) {
  return (
    <div className="toast" role="status">
      <span className="grow">{children}</span>
      {href ? (
        <Link className="toast__action" href={href}>
          {actionLabel || 'اعرض'}
        </Link>
      ) : null}
    </div>
  );
}
