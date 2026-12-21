// أيقونة «ذاكر»: الحرف ذ نفسه، من خط Cairo الأسود (نفس خط عناوين التطبيق)،
// على المارون المسطح #830E34 مع كريمي #FBF8F3 — نفس توكنز theme.css.
// مفيش تدرّجات ولا ظلال: الحرف هو الشكل كله.
//
// اتجاه أ: كريمي على مارون (اللي اتختار).
// اتجاه ب: مارون على كريمي — محفوظ لو أحمد غيّر رأيه.
import fs from 'node:fs';
import path from 'node:path';

export const PALETTE = {
  maroon: '#830E34',
  cream: '#FBF8F3',
};

export const FONT_FILE = path.join(process.cwd(), 'assets', 'fonts', 'cairo-black.woff2');
export const FONT_BASE64 = fs.readFileSync(FONT_FILE).toString('base64');

// الحرف بياخد 58% من البلاطة، وبيتوسّط بصريًا (جسم الحرف، مش النقطة)
const GLYPH_SHARE = 0.50;

/**
 * @param {{ direction?: 'A'|'B', lockup?: boolean, glyphScale?: number }} opts
 */
export function iconSvg({ direction = 'A', lockup = false, glyphScale = 1 } = {}) {
  const ink = direction === 'A' ? PALETTE.cream : PALETTE.maroon;
  const bg = direction === 'A' ? PALETTE.maroon : PALETTE.cream;
  // 1.876 = ارتفاع حبر «ذ» في Cairo الأسود لكل وحدة حجم خط (مقاس فعلًا)
  const size = (512 * GLYPH_SHARE * glyphScale) / 0.63;
  // القاعدة تحت، والحرف فوقها بهامش؛ واللوك-أب بياخد شريط لوحده في الآخر
  const base = lockup ? 372 : 396;
  const lockupMarkup = lockup
    ? `<text x="256" y="458" text-anchor="middle" font-family="CairoIcon" font-weight="700"
             font-size="36" letter-spacing="1" fill="${ink}" opacity=".82">من ADSY</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <style>
      @font-face{font-family:CairoIcon;font-weight:900;src:url(data:font/woff2;base64,${FONT_BASE64}) format('woff2')}
    </style>
    <rect width="512" height="512" rx="112" fill="${bg}"/>
    <g fill="${ink}">
      <text id="letter" x="256" y="${base}" text-anchor="middle" font-family="CairoIcon"
            font-weight="900" font-size="${size}">ذ</text>
      ${lockupMarkup}
    </g>
  </svg>`;
}
