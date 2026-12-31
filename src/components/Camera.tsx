import { useEffect, useRef, useState } from 'react';
import { nowText, setPlace, stamp, toJpeg } from '../pick';
import { address } from '../place';
import { logEvent } from '../log';

export const MAX_SECONDS = 30;
export type Shot = { blob: Blob; type: 'image' | 'video'; ext: string; url: string };

/** Camera trong app: chụp ảnh (nén JPEG) hoặc quay clip tối đa 30 giây (720p, không ghi âm). */
export default function Camera({ onShot, onClose, count }: { onShot: (s: Shot) => void; onClose: () => void; count: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null); // clip quay từ canvas để in được ngày giờ
  const frame = useRef(0);
  const [ready, setReady] = useState(false);
  const [sec, setSec] = useState<number | null>(null); // khác null = đang quay
  const [err, setErr] = useState('');
  const [now, setNow] = useState(nowText);
  const [gps, setGps] = useState<{ lines: string[]; note: string }>({ lines: [], note: 'Đang định vị…' });
  useEffect(() => {
    if (!navigator.geolocation) { setGps({ lines: [], note: 'Máy không hỗ trợ định vị' }); return; }
    let gone = false;
    let asked: { lat: number; lon: number; at: number } | null = null;
    let found = false;
    const show = (lines: string[]) => { if (!gone) { setPlace(lines); setGps({ lines, note: '' }); } };
    const id = navigator.geolocation.watchPosition(
      ({ coords: { latitude: lat, longitude: lon } }) => {
        if (!found) show([`${lat.toFixed(6)}, ${lon.toFixed(6)}`]); // toạ độ trong lúc chờ địa chỉ
        // chỉ hỏi lại địa chỉ khi đi xa hơn ~30 m, cách nhau ít nhất 5 giây
        if (asked && (Date.now() - asked.at < 5000 || (found && Math.hypot(lat - asked.lat, lon - asked.lon) < 0.0003))) return;
        asked = { lat, lon, at: Date.now() };
        address(lat, lon).then((lines) => { if (lines) { found = true; show(lines); } });
      },
      (e) => {
        if (!found) logEvent('loi_dinh_vi', `${e.code}: ${e.message}`);
        setGps((g) => (g.lines.length ? g : { lines: [], note: e.code === 1 ? 'Chưa cho phép định vị' : 'Không lấy được vị trí' }));
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 },
    );
    return () => { gone = true; navigator.geolocation.clearWatch(id); setPlace([]); };
  }, []);
  useEffect(() => { const t = setInterval(() => setNow(nowText()), 500); return () => clearInterval(t); }, []);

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
      .catch((e) => { setErr('Không mở được camera. Hãy cho phép trình duyệt dùng camera.'); logEvent('loi_camera', `${e?.name}: ${e?.message}`); });
    return () => {
      gone = true;
      cancelAnimationFrame(frame.current);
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
    toJpeg(v, v.videoWidth, v.videoHeight, true)
      .then((b) => onShot({ blob: b, type: 'image', ext: 'jpg', url: URL.createObjectURL(b) }))
      .catch(() => setErr('Không chụp được, hãy thử lại.'));
  };

  const record = () => {
    const mime = ['video/mp4', 'video/webm;codecs=vp8', 'video/webm'].find((m) => window.MediaRecorder?.isTypeSupported(m));
    if (!mime) return setErr('Trình duyệt này không quay được clip. Hãy dùng Chrome hoặc Safari bản mới.');
    const chunks: Blob[] = [];
    const v = video.current!;
    let source = v.srcObject as MediaStream;
    const c = canvas.current!;
    if (c.captureStream) {
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      const g = c.getContext('2d')!;
      const draw = () => { g.drawImage(v, 0, 0, c.width, c.height); stamp(g, c.width, c.height); frame.current = requestAnimationFrame(draw); };
      draw();
      source = c.captureStream(30);
    }
    const r = new MediaRecorder(source, { mimeType: mime, videoBitsPerSecond: 1_200_000 });
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    r.onstop = () => {
      cancelAnimationFrame(frame.current);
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
      <button type="button" className="btn back" aria-label="Quay lại" disabled={recording} onClick={onClose}>←</button>
      <div className="cam-view">
        <video ref={video} autoPlay playsInline muted />
        <span className="cam-time">{[now, ...(gps.lines.length ? gps.lines : [gps.note])].map((t, i) => <span key={i}>{t}</span>)}</span>
      </div>
      <canvas ref={canvas} aria-hidden style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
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
