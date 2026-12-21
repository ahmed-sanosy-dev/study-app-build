import {
  APP_NAME,
  APP_SHORT_NAME,
  APP_DESCRIPTION,
  APP_THEME_COLOR,
  APP_BACKGROUND_COLOR,
} from '../lib/app-identity.mjs';

// المانيفست بيتولد من ملف الهوية، فمفيش نسخة تانية من الاسم أو الألوان.
// Next بيخدمه على /manifest.webmanifest وبيحط <link rel="manifest"> لوحده.
export default function manifest() {
  return {
    id: '/',
    name: APP_NAME,
    short_name: APP_SHORT_NAME,
    description: APP_DESCRIPTION,
    lang: 'ar',
    dir: 'rtl',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: APP_BACKGROUND_COLOR,
    theme_color: APP_THEME_COLOR,
    categories: ['education', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
