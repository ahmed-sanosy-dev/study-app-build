import './theme.css';
import './components.css';
import './app.css';
import { cookies } from 'next/headers';
import { Cairo, IBM_Plex_Sans_Arabic } from 'next/font/google';
import PwaRegister from '../components/pwa-register';
import { APP_NAME, APP_DESCRIPTION, APP_THEME_COLOR } from '../lib/app-identity.mjs';

// العناوين 24px وطالع بخط Cairo، وكل حاجة تانية IBM Plex Sans Arabic (أوزانه بتقف عند 700)
const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700', '800', '900'],
  variable: '--font-cairo',
  display: 'swap',
});

const plex = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plex',
  display: 'swap',
});

export const metadata = {
  title: APP_NAME,
  description: APP_DESCRIPTION,
  applicationName: APP_NAME,
  // المانيفست بيجي لوحده من app/manifest.js، والأيقونات من public/icons
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/favicon-16.png', sizes: '16x16', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: 'default',
  },
  formatDetection: { telephone: false },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: APP_THEME_COLOR },
    { media: '(prefers-color-scheme: dark)', color: '#0D090B' },
  ],
};

// الوضع الافتراضي "زي النظام": السكربت بيسأل النظام قبل أول رسم، ومفيش فلاش
const THEME_INIT = `(function(){try{var d=document.documentElement;if(d.dataset.theme)return;var m=window.matchMedia('(prefers-color-scheme: dark)');var set=function(){d.dataset.theme=m.matches?'dark':'light'};set();if(m.addEventListener)m.addEventListener('change',set);else if(m.addListener)m.addListener(set);}catch(e){}})();`;

export default async function RootLayout({ children }) {
  const jar = await cookies();
  const saved = jar.get('theme')?.value;
  const theme = saved === 'light' || saved === 'dark' ? saved : undefined;

  return (
    <html lang="ar" dir="rtl" data-theme={theme} className={`${cairo.variable} ${plex.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
