// أيقونات خطية بسيطة: نفس سماكة components.css (1.7) وبتاخد اللون من النص.
const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  viewBox: '0 0 24 24',
  'aria-hidden': 'true',
};

export function HomeIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" />
    </svg>
  );
}

// مكتبة: رفّ عليه كتب بأطوال مختلفة وكتاب مايل — مش شريطين متساويين (ده رمز إيقاف).
export function LibraryIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M4 4.5h3.5V19H4z" />
      <path d="M9.5 6.5H13V19H9.5z" />
      <path d="M15 5.2l3.2 1.1 3.3 12.1-3.2 1.1z" />
      <path d="M3 21h18" />
    </svg>
  );
}

export function CalendarIcon(props) {
  return (
    <svg {...base} {...props}>
      <rect x="4" y="6" width="16" height="14" rx="2.5" />
      <path d="M8 3.5v4M16 3.5v4M4 11h16" />
    </svg>
  );
}

export function SlidersIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M5 8h9M18 8h1M5 16h3M12 16h7" />
      <circle cx="16" cy="8" r="2" />
      <circle cx="10" cy="16" r="2" />
    </svg>
  );
}

export function BellIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 1.5 5.5h-15S6 13 6 9" />
      <path d="M10 18a2 2 0 0 0 4 0" />
    </svg>
  );
}

export function FileIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20z" />
      <path d="M14 3.5V8h4M9.5 13h5M9.5 16.5h3.5" />
    </svg>
  );
}

export function CheckIcon(props) {
  return (
    <svg {...base} strokeWidth="2.4" {...props}>
      <path d="M5 12.5 9.5 17 19 7.5" />
    </svg>
  );
}

export function ChevronIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M14.5 6 9 12l5.5 6" />
    </svg>
  );
}

export function AlertIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M12 4.5 21 20H3z" />
      <path d="M12 10v4.5M12 17.2v.1" />
    </svg>
  );
}

export function OfflineIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M3 3l18 18M8.5 15.5a5 5 0 0 1 7 0M5 12a10 10 0 0 1 3.5-2.3M19 12a10 10 0 0 0-3-2.1M12 19v.1" />
    </svg>
  );
}

export function PlusIcon(props) {
  return (
    <svg {...base} strokeWidth="2" {...props}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function UploadIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" />
      <path d="M5 15v4.5h14V15" />
    </svg>
  );
}

export function SunIcon(props) {
  return (
    <svg {...base} {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4" />
    </svg>
  );
}

export function MoonIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5" />
    </svg>
  );
}

export function MonitorIcon(props) {
  return (
    <svg {...base} {...props}>
      <rect x="3" y="4.5" width="18" height="12" rx="2" />
      <path d="M9 20h6M12 16.5V20" />
    </svg>
  );
}

export function UserIcon(props) {
  return (
    <svg {...base} {...props}>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
    </svg>
  );
}

export function BookOpenIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M12 6.5C10.5 5 8.5 4.5 5 4.5v13c3.5 0 5.5.5 7 2 1.5-1.5 3.5-2 7-2v-13c-3.5 0-5.5.5-7 2z" />
      <path d="M12 6.5v13" />
    </svg>
  );
}

// تقدّم: أعمدة بأطوال مختلفة — مش شريطين متساويين اللي بيتقروا كإيقاف.
export function ChartIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M5 20v-5" />
      <path d="M12 20V9" />
      <path d="M19 20V4" />
    </svg>
  );
}
