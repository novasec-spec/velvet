// Shared IntaSend + Supabase helpers for the Velvet edge functions.
import { createClient } from 'npm:@supabase/supabase-js@2';

export const PLAN_PRICES: Record<string, number> = { week: 199, month: 599, quarter: 1499 };

// The publishable key is a public, client-safe key (same one Hustle Hub uses, sandbox).
// Override with the INTASEND_PUBLISHABLE_KEY secret when you switch to live.
export const INTASEND_PUBLIC = Deno.env.get('INTASEND_PUBLISHABLE_KEY') || 'ISPubKey_test_839498ee-9825-4066-b740-c087aa51d39c';
// Optional: only needed for direct M-Pesa STK push. Without it, M-Pesa runs through IntaSend's checkout page.
export const INTASEND_SECRET = Deno.env.get('INTASEND_SECRET_KEY') ?? '';
const modeEnv = (Deno.env.get('INTASEND_TEST_MODE') ?? '').toLowerCase();
export const TEST_MODE = modeEnv ? modeEnv !== 'false' : INTASEND_PUBLIC.includes('_test_');
export const INTASEND_BASE = TEST_MODE ? 'https://sandbox.intasend.com' : 'https://payment.intasend.com';

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

export function adminClient() {
  const url = Deno.env.get('SUPABASE_URL')!;
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function intasend(path: string, body: Record<string, unknown>, withSecret: boolean) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', INTASEND_PUBLIC_API_KEY: INTASEND_PUBLIC };
  if (withSecret) headers.Authorization = `Bearer ${INTASEND_SECRET}`;
  const res = await fetch(INTASEND_BASE + path, {
    method: 'POST',
    headers,
    body: JSON.stringify({ ...body, public_key: INTASEND_PUBLIC }),
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    console.error('IntaSend error', res.status, text.slice(0, 500));
    const msg = (data.errors as { detail?: string }[] | undefined)?.[0]?.detail ?? (data.detail as string) ?? `IntaSend error ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

interface PaymentRow {
  id: string;
  user_id: string;
  plan: string;
  amount: number;
  currency: string;
  status: string;
  invoice_id: string | null;
  checkout_id: string | null;
  checkout_signature: string | null;
}

/**
 * Asks IntaSend for the real state of a payment and applies Premium when it is complete.
 * Never trusts client- or webhook-supplied state on its own.
 */
export async function reconcile(paymentId: string, invoiceHint?: string | null) {
  const db = adminClient();
  const { data: pay } = await db.from('vl_payments').select('*').eq('id', paymentId).maybeSingle();
  const p = pay as PaymentRow | null;
  if (!p || p.status === 'paid' || p.status === 'failed') return p;

  const invoiceId = p.invoice_id ?? invoiceHint ?? null;
  const q: Record<string, unknown> = {};
  if (invoiceId) q.invoice_id = invoiceId;
  if (p.checkout_id && p.checkout_signature) {
    q.checkout_id = p.checkout_id;
    q.signature = p.checkout_signature;
  }
  if (!q.invoice_id && !q.checkout_id) return p;

  let inv: Record<string, unknown> | undefined;
  try {
    const res = await intasend('/api/v1/payment/status/', q, false);
    inv = (res.invoice as Record<string, unknown>) ?? res;
  } catch (e) {
    console.error('status check failed', (e as Error).message);
    return p;
  }

  const state = String(inv?.state ?? '').toUpperCase();
  const patch: Record<string, unknown> = {};
  if (!p.invoice_id && inv?.invoice_id) patch.invoice_id = String(inv.invoice_id);

  if (state === 'COMPLETE') {
    const okRef = !inv?.api_ref || String(inv.api_ref) === p.id;
    const okAmount = Number(inv?.value ?? 0) + 0.01 >= Number(p.amount);
    const okCurrency = !inv?.currency || String(inv.currency) === p.currency;
    if (okRef && okAmount && okCurrency) {
      if (Object.keys(patch).length) await db.from('vl_payments').update(patch).eq('id', p.id);
      await db.rpc('vl_apply_payment', { p_payment_id: p.id });
    } else {
      patch.status = 'failed';
      patch.failed_reason = 'Payment details did not match. Contact support.';
      await db.from('vl_payments').update(patch).eq('id', p.id);
    }
  } else if (state === 'FAILED') {
    patch.status = 'failed';
    patch.failed_reason = String(inv?.failed_reason ?? 'Payment failed or was cancelled.');
    await db.from('vl_payments').update(patch).eq('id', p.id);
  } else if (state === 'PROCESSING' || state === 'PENDING') {
    patch.status = 'processing';
    await db.from('vl_payments').update(patch).eq('id', p.id);
  }

  const { data: after } = await db.from('vl_payments').select('*').eq('id', p.id).maybeSingle();
  return after as PaymentRow | null;
}

export function publicPayment(p: Record<string, unknown> | null) {
  if (!p) return null;
  const { checkout_signature: _s, checkout_id: _c, ...rest } = p;
  return rest;
}
