'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { HomeIcon, LibraryIcon, CalendarIcon, SlidersIcon, BookOpenIcon } from './icons';
import { APP_NAME } from '../lib/app-identity.mjs';

const TABS = [
  { href: '/', label: 'الرئيسية', Icon: HomeIcon },
  { href: '/library', label: 'المكتبة', Icon: LibraryIcon },
  { href: '/plan', label: 'الخطة', Icon: CalendarIcon },
  { href: '/progress', label: 'تقدمي', Icon: BookOpenIcon },
  { href: '/settings', label: 'الإعدادات', Icon: SlidersIcon },
];

export default function Dock() {
  const pathname = usePathname() || '/';
  return (
    <nav className="dock" aria-label="أقسام التطبيق">
      <div className="dock__brand">{APP_NAME}</div>
      {TABS.map(({ href, label, Icon }) => {
        const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={'dock__item' + (active ? ' is-active' : '')}
            aria-current={active ? 'page' : undefined}
          >
            <Icon />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
