import { useEffect, useRef, useState } from 'react';

export const MAX_SECONDS = 30;
export type Shot = { blob: Blob; type: 'image' | 'video'; ext: string; url: string };

/** Camera trong app: chụp ảnh (nén JPEG) hoặc quay clip tối đa 30 giây (720p, không ghi âm). */
export default function Camera({ onShot, onClose, count }: { onShot: (s: Shot) => void; onClose: () => void; count: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const [ready, setReady] = useState(false);
  const [sec, setSec] = useState<number | null>(null); // khác null = đang quay
  const [err, setErr] = useState('');

  useEffect(() => {
    let stream: MediaStream | undefined;
    let gone = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then((s) => {
        if (gone) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        video.current!.srcObject = s;
        setReady(true);
      })
      .catch(() => setErr('Không mở được camera. Hãy cho phép trình duyệt dùng camera.'));
    return () => {
      gone = true;
      if (rec.current?.state === 'recording') { rec.current.onstop = null; rec.current.stop(); }
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (sec === null) return;
    if (sec >= MAX_SECONDS) { rec.current?.stop(); return; }
    const t = setTimeout(() => setSec(sec + 1), 1000);
    return () => clearTimeout(t);
  }, [sec]);

  const photo = () => {
    const v = video.current!;
    const k = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * k);
    c.height = Math.round(v.videoHeight * k);
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob((b) => { if (b) onShot({ blob: b, type: 'image', ext: 'jpg', url: URL.createObjectURL(b) }); }, 'image/jpeg', 0.82);
  };

  const record = () => {
    const mime = ['video/mp4', 'video/webm;codecs=vp8', 'video/webm'].find((m) => window.MediaRecorder?.isTypeSupported(m));
    if (!mime) return setErr('Trình duyệt này không quay được clip. Hãy dùng Chrome hoặc Safari bản mới.');
    const chunks: Blob[] = [];
    const r = new MediaRecorder(video.current!.srcObject as MediaStream, { mimeType: mime, videoBitsPerSecond: 2_000_000 });
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    r.onstop = () => {
      setSec(null);
      const type = mime.split(';')[0];
      const blob = new Blob(chunks, { type });
      onShot({ blob, type: 'video', ext: type === 'video/mp4' ? 'mp4' : 'webm', url: URL.createObjectURL(blob) });
    };
    rec.current = r;
    r.start(1000);
    setSec(0);
  };

  const recording = sec !== null;
  return (
    <div className="overlay">
      <video ref={video} autoPlay playsInline muted />
      {err && <p className="err">{err}</p>}
      <p aria-live="polite">{recording ? `● Đang quay ${sec}/${MAX_SECONDS} giây` : `Đã có ${count} file`}</p>
      <div className="cam-actions">
        <button className="btn big" disabled={!ready || recording || count >= 10} onClick={photo}>📷 Chụp</button>
        {recording
          ? <button className="btn big danger" onClick={() => rec.current?.stop()}>⏹ Dừng</button>
          : <button className="btn big" disabled={!ready || count >= 10} onClick={record}>🎥 Quay</button>}
        <button className="btn big primary" disabled={recording} onClick={onClose}>Xong</button>
      </div>
    </div>
  );
}
