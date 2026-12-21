'use client';

import { useEffect, useState } from 'react';

// زرار التسطيب. بيظهر بس لما المتصفح يقول إن التطبيق قابل للتسطيب
// (كروم على أندرويد والكمبيوتر). على آيفون مفيش زرار — الطريق هو المشاركة،
// فالخطوات المكتوبة تحت هي اللي بتنفع هناك.
export default function InstallButton() {
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (event) => {
      event.preventDefault();
      setPrompt(event);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
    };
    const standalone =
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;
    if (standalone) setInstalled(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed) {
    return <p className="small">التطبيق متسطّب على الشاشة، وبتقدر تفتحه من الأيقونة.</p>;
  }
  if (!prompt) return null;

  return (
    <button
      className="btn btn--primary btn--block"
      type="button"
      onClick={async () => {
        prompt.prompt();
        const choice = await prompt.userChoice;
        if (choice && choice.outcome === 'accepted') setInstalled(true);
        setPrompt(null);
      }}
    >
      سطّب التطبيق دلوقتي
    </button>
  );
}
