import { useEffect, useState } from 'react';

type Prompt = Event & { prompt: () => Promise<unknown> };
let saved: Prompt | null = null; // Chrome bắn sự kiện rất sớm, giữ lại từ lúc tải trang
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); saved = e as Prompt; window.dispatchEvent(new Event('can-install')); });

/** Gợi ý cài app ra màn hình chính; ẩn khi đã mở từ biểu tượng hoặc bấm ✕. */
export default function InstallHint() {
  const [, setTick] = useState(0);
  const [hidden, setHidden] = useState(() => localStorage.getItem('xlnl-hint') === 'off'
    || window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);
  useEffect(() => {
    const f = () => setTick((n) => n + 1);
    window.addEventListener('can-install', f);
    return () => window.removeEventListener('can-install', f);
  }, []);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (hidden || (!ios && !saved)) return null;
  return (
    <div className="card row between">
      {saved
        ? <button className="btn" onClick={() => { saved?.prompt(); saved = null; setHidden(true); }}>📲 Cài app ra màn hình chính</button>
        : <span className="small">📲 Cài ra màn hình chính: mở bằng <b>Safari</b> → nút <b>Chia sẻ</b> → <b>Thêm vào MH chính</b>.</span>}
      <button className="link" aria-label="Ẩn gợi ý" onClick={() => { localStorage.setItem('xlnl-hint', 'off'); setHidden(true); }}>✕</button>
    </div>
  );
}
