import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';

/** Quét barcode / QR bằng camera sau. */
export default function Scanner({ onResult, onClose }: { onResult: (text: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let stop: (() => void) | undefined;
    let done = false;
    new BrowserMultiFormatReader()
      .decodeFromConstraints({ video: { facingMode: 'environment' } }, video.current!, (res) => {
        if (res && !done) { done = true; navigator.vibrate?.(80); onResult(res.getText()); }
      })
      .then((c) => { if (done) c.stop(); else stop = () => c.stop(); })
      .catch(() => setErr('Không mở được camera. Hãy cho phép trình duyệt dùng camera.'));
    return () => { done = true; stop?.(); };
  }, []);

  return (
    <div className="overlay">
      <button type="button" className="btn back" aria-label="Quay lại" onClick={onClose}>←</button>
      <video ref={video} playsInline muted />
      {err ? <p className="err">{err}</p> : <p>Đưa mã đơn vào giữa khung hình</p>}
      <button className="btn big" onClick={onClose}>Đóng</button>
    </div>
  );
}
