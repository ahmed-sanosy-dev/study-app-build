// اسم التطبيق وألوانه في مكان واحد وبس.
// الاسم لسه مؤقت (أحمد لسه بيختار)، فالتغيير بيتم هنا: المانيفست، واسم الصفحة،
// والدوك، وشاشة «مفيش نت»، وصفحة الإعدادات كلهم بيقروا من الملف ده.
// scripts/check-pwa.mjs بيفشل البوابة لو الاسم اتكتب تاني في أي مكان في الواجهة.
export const APP_NAME = 'ذاكر';

// الاسم اللي بيظهر تحت الأيقونة على الشاشة. الأندرويد بيقص عند ~12 حرف،
// فبنستخدم الصيغة القصيرة بدل ما يتقص من نصه.
export const APP_SHORT_NAME = 'ذاكر';

export const APP_DESCRIPTION = 'مذاكرة من محاضراتك';

// سطر العلامة اللي بيظهر تحت الاسم لما يكون فيه مكان (مش تحت الأيقونة)
export const APP_LOCKUP = 'من ADSY';

// نفس توكنز theme.css: الخلفية الكريمية في الوضع الفاتح (--bg).
export const APP_THEME_COLOR = '#FBF8F3';
export const APP_BACKGROUND_COLOR = '#FBF8F3';

// ألوان الأيقونة نفسها (--primary-fill في الوضع الفاتح)
export const APP_ICON_TOP = '#8E1139';
export const APP_ICON_BOTTOM = '#700C2C';
export const APP_ICON_INK = '#FBF8F3';

// بيتزود مع كل تغيير في القشرة، عشان الـservice worker يمسح الكاش القديم
export const APP_CACHE_VERSION = 'pwa-v1';
