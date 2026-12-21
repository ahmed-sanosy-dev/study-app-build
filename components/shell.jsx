import Link from 'next/link';
import Dock from './dock';
import OfflineWatch from './offline-watch';
import { ChevronIcon } from './icons';

export function AppShell({ title, crumb, back, action, header, children, toast, offlineNotice = true }) {
  return (
    <div className="app">
      <header className="app__top">
        {header ? (
          header
        ) : back ? (
          <div className="appbar appbar--nav">
            <Link className="iconbtn iconbtn--quiet" href={back} aria-label="رجوع">
              <ChevronIcon style={{ transform: 'scaleX(-1)' }} />
            </Link>
            <div className="appbar__text grow">
              {crumb ? <div className="appbar__crumb">{crumb}</div> : null}
              <div className="appbar__title">{title}</div>
            </div>
            {action || null}
          </div>
        ) : (
          <div className="appbar">
            <div className="appbar__text grow">
              {crumb ? <div className="appbar__crumb">{crumb}</div> : null}
              <div className="appbar__title">{title}</div>
            </div>
            {action || null}
          </div>
        )}
      </header>
      <main className="app__main">
        {offlineNotice ? <OfflineWatch /> : null}
        {children}
      </main>
      {toast ? <div className="app__toast">{toast}</div> : null}
      <Dock />
    </div>
  );
}
