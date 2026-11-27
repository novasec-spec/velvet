// Velvet Premium checkout via IntaSend (M-Pesa STK push or hosted checkout).
// Body: { action: 'create', plan, method: 'mpesa' | 'checkout', phone?, redirect_url? }
//       { action: 'status', payment_id }
import {
  adminClient,
  cors,
  INTASEND_PUBLIC,
  INTASEND_SECRET,
  intasend,
  json,
  PLAN_PRICES,
  publicPayment,
  reconcile,
} from '../_shared/intasend.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const db = adminClient();
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: auth } = await db.auth.getUser(token);
    const user = auth?.user;
    if (!user) return json({ error: 'Please sign in again.' }, 401);

    const body = await req.json().catch(() => ({}));

    if (body.action === 'status') {
      if (!UUID.test(String(body.payment_id ?? ''))) return json({ error: 'Bad payment id' }, 400);
      const { data: own } = await db.from('vl_payments').select('id').eq('id', body.payment_id).eq('user_id', user.id).maybeSingle();
      if (!own) return json({ error: 'Not found' }, 404);
      const p = await reconcile(body.payment_id);
      return json({ payment: publicPayment(p as unknown as Record<string, unknown>) });
    }

    if (body.action !== 'create') return json({ error: 'Unknown action' }, 400);

    const plan = String(body.plan ?? '');
    const amount = PLAN_PRICES[plan];
    if (!amount) return json({ error: 'Unknown plan' }, 400);
    const method = body.method === 'checkout' ? 'checkout' : 'mpesa';
    const phone = String(body.phone ?? '');
    if (method === 'mpesa' && INTASEND_SECRET && !/^254[17]\d{8}$/.test(phone)) return json({ error: 'Enter a valid M-Pesa number.' }, 400);

    const { data: profile } = await db.from('vl_profiles').select('id, display_name, is_banned').eq('id', user.id).maybeSingle();
    if (!profile || profile.is_banned) return json({ error: 'Account not eligible.' }, 403);

    if (!INTASEND_PUBLIC) {
      return json({ error: 'Payments are not switched on yet. The site owner needs to add the IntaSend keys.' }, 503);
    }
    // Direct STK push needs the secret key; without it, M-Pesa goes through IntaSend's hosted checkout.
    const useStk = method === 'mpesa' && !!INTASEND_SECRET;

    // Throttle: max 5 payment attempts per 10 minutes per user.
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { count } = await db.from('vl_payments').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since);
    if ((count ?? 0) >= 5) return json({ error: 'Too many attempts. Try again in a few minutes.' }, 429);

    const { data: pay, error: insErr } = await db
      .from('vl_payments')
      .insert({ user_id: user.id, plan, amount, currency: 'KES', method: useStk ? 'mpesa' : 'checkout', phone: method === 'mpesa' ? phone : null })
      .select('*')
      .single();
    if (insErr || !pay) throw insErr ?? new Error('Could not start payment');

    if (useStk) {
      const res = await intasend(
        '/api/v1/payment/mpesa-stk-push/',
        {
          amount,
          phone_number: phone,
          api_ref: pay.id,
          currency: 'KES',
          method: 'M-PESA',
          email: user.email ?? undefined,
          narrative: `Velvet Premium (${plan})`,
        },
        true,
      ).catch(async (e) => {
        await db.from('vl_payments').update({ status: 'failed', failed_reason: (e as Error).message }).eq('id', pay.id);
        throw e;
      });
      const inv = (res.invoice as Record<string, unknown>) ?? {};
      await db.from('vl_payments').update({ status: 'processing', invoice_id: inv.invoice_id ? String(inv.invoice_id) : null }).eq('id', pay.id);
      return json({ payment_id: pay.id, mode: 'stk' });
    }

    // Hosted checkout (cards, M-Pesa, bank) — returns a URL to open.
    let redirect = String(body.redirect_url ?? '');
    if (!/^(https:\/\/|velvet:\/\/)/.test(redirect)) redirect = '';
    let host = '';
    try {
      if (redirect.startsWith('https://')) host = new URL(redirect).origin;
    } catch {
      host = '';
    }
    const res = await intasend(
      '/api/v1/checkout/',
      {
        amount,
        currency: 'KES',
        api_ref: pay.id,
        email: user.email ?? undefined,
        first_name: String(profile.display_name ?? '').slice(0, 30),
        ...(redirect ? { redirect_url: redirect } : {}),
        ...(host ? { host } : {}),
      },
      false,
    ).catch(async (e) => {
      await db.from('vl_payments').update({ status: 'failed', failed_reason: (e as Error).message }).eq('id', pay.id);
      throw e;
    });
    const url = String(res.url ?? '');
    await db
      .from('vl_payments')
      .update({
        checkout_url: url || null,
        checkout_id: res.id ? String(res.id) : null,
        checkout_signature: res.signature ? String(res.signature) : null,
      })
      .eq('id', pay.id);
    return json({ payment_id: pay.id, checkout_url: url, mode: 'checkout' });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message ?? 'Payment failed' }, 500);
  }
});
