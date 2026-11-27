// IntaSend webhook → confirms the payment with IntaSend's API, then turns on Premium.
// Set this URL + a challenge string in the IntaSend dashboard (Settings > Webhooks).
import { adminClient, cors, json, reconcile } from '../_shared/intasend.ts';

const CHALLENGE = Deno.env.get('INTASEND_WEBHOOK_CHALLENGE') ?? '';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function safeEqual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const body = await req.json().catch(() => null);
  if (!body || !safeEqual(String(body.challenge ?? ''), CHALLENGE)) return json({ error: 'Unauthorized' }, 401);

  const ref = String(body.api_ref ?? '');
  if (!UUID.test(ref)) return json({ ok: true, ignored: 'not a Velvet payment' });

  const db = adminClient();
  const { data: pay } = await db.from('vl_payments').select('id').eq('id', ref).maybeSingle();
  if (!pay) return json({ ok: true, ignored: 'unknown payment' });

  // The webhook only tells us something changed; reconcile() asks IntaSend for the truth.
  await reconcile(ref, body.invoice_id ? String(body.invoice_id) : null);
  return json({ ok: true });
});
