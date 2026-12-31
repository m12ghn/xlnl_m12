// POST { path } + header x-clip-key -> { url } (link tạm 600 giây của file trong bucket xlnl-media).
// Tắt verify_jwt vì tự kiểm khóa CLIP_KEY (secret đặt trong Supabase). Không log khóa hay link.
import { createClient } from 'npm:@supabase/supabase-js@2';

const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const sameKey = async (a: string, b: string) => {
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
};

Deno.serve(async (req) => {
  const key = (Deno.env.get('CLIP_KEY') ?? '').trim(); // dán khóa dễ dính ký tự xuống dòng
  // Chưa đặt khóa (hoặc ngắn hơn 32 ký tự) thì từ chối hết
  if (req.method !== 'POST' || key.length < 32 || !(await sameKey(req.headers.get('x-clip-key') ?? '', key))) {
    return new Response(null, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const path = String(body?.path ?? '');
  if (!/^\d{4}-\d{2}\/[0-9a-f-]{36}\.\w{3,4}$/.test(path)) return new Response(null, { status: 400 });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await db.storage.from('xlnl-media').createSignedUrl(path, 600);
  if (error) return new Response(null, { status: 404 });
  return Response.json({ url: data.signedUrl }, { headers: { 'Cache-Control': 'no-store' } });
});
