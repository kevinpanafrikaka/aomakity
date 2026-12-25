import type { Env } from "./types";

// Client de l'API Chariow (doc lue le 09/12/2026 : chariow.dev, « Initiate Checkout » et « Get Sale »).
// Authentification : en-tête « Authorization: Bearer sk_live_… » (secret CHARIOW_API_KEY, jamais dans le dépôt).
// La clé doit avoir les droits checkout.write (créer un paiement) et sales.read (relire une vente).
const BASE_URL = "https://api.chariow.com/v1";

// Erreur renvoyée par Chariow : `providerMessage` est leur texte lisible (ex. « Invalid phone number… »).
export class ChariowError extends Error {
  constructor(
    public readonly status: number,
    public readonly providerMessage: string | null,
    body: string
  ) {
    super(`Chariow : HTTP ${status} — ${body.slice(0, 500)}`);
  }
}

// Les montants Chariow sont des objets { value, formatted, short, currency } ; on tolère aussi un nombre nu.
export interface Money {
  value: number | null;
  currency: string | null;
}
export function readMoney(raw: unknown): Money {
  if (typeof raw === "number") return { value: raw, currency: null };
  if (raw && typeof raw === "object") {
    const o = raw as { value?: unknown; currency?: unknown };
    const value = typeof o.value === "number" ? o.value : typeof o.value === "string" ? Number(o.value) : null;
    return { value: Number.isFinite(value) ? value : null, currency: typeof o.currency === "string" ? o.currency : null };
  }
  return { value: null, currency: null };
}

async function call(env: Env, path: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.CHARIOW_API_KEY}`,
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  const text = await response.text();
  if (!response.ok) {
    let message: string | null = null;
    try {
      const parsed = JSON.parse(text) as { message?: unknown };
      if (typeof parsed.message === "string") message = parsed.message;
    } catch {
      // corps non JSON : on garde seulement le texte brut dans l'erreur
    }
    throw new ChariowError(response.status, message, text);
  }
  return JSON.parse(text);
}

export interface CheckoutInput {
  productId: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string; // chiffres seulement, sans indicatif (ex. « 622123456 »)
  phoneCountry: string; // code pays ISO à 2 lettres (« GN »)
  redirectUrl: string;
  metadata: Record<string, string>; // renvoyé par Chariow dans le webhook (sale.custom_metadata)
  customerIp: string | null;
  discountCode?: string; // code de réduction Chariow (facultatif), lié à un produit dans le tableau de bord Chariow
}

export interface CheckoutResult {
  saleId: string; // « sal_… » : identifiant de la vente chez Chariow, stocké dans transactions.provider_ref
  step: string; // « payment » (rediriger), « completed » (rien à payer), « already_purchased »
  checkoutUrl: string | null;
  amount: Money;
}

export async function createCheckout(env: Env, input: CheckoutInput): Promise<CheckoutResult> {
  const body: Record<string, unknown> = {
    product_id: input.productId,
    email: input.email,
    first_name: input.firstName.slice(0, 50),
    last_name: input.lastName.slice(0, 50),
    phone: { number: input.phoneNumber, country_code: input.phoneCountry },
    redirect_url: input.redirectUrl,
    custom_metadata: input.metadata,
  };
  if (input.customerIp) body.customer_ip = input.customerIp;
  if (input.discountCode) body.discount_code = input.discountCode;

  const json = (await call(env, "/checkout", { method: "POST", body: JSON.stringify(body) })) as {
    data?: { step?: string; purchase?: { id?: string } | null; payment?: { checkout_url?: string | null } | null; amount?: unknown };
  };
  const data = json.data ?? {};
  const saleId = data.purchase?.id;
  if (!saleId && data.step !== "already_purchased") throw new ChariowError(200, null, "réponse sans identifiant de vente");
  return {
    saleId: saleId ?? "",
    step: data.step ?? "",
    checkoutUrl: data.payment?.checkout_url ?? null,
    amount: readMoney(data.amount),
  };
}

export interface ChariowSale {
  id: string;
  status: string; // initiated | awaiting_payment | completed | failed | abandoned | settled
  amount: Money;
  productIds: string[]; // identifiant public et slug du produit, pour vérifier qu'on a payé le bon produit
}

// Relit une vente chez Chariow : c'est la source de vérité, utilisée par le webhook ET par le cron de rattrapage.
export async function getSale(env: Env, saleId: string): Promise<ChariowSale> {
  const json = (await call(env, `/sales/${encodeURIComponent(saleId)}`, { method: "GET" })) as {
    data?: { id?: string; status?: string; amount?: unknown; product?: { id?: string; slug?: string } | null };
  };
  const data = json.data ?? {};
  return {
    id: data.id ?? saleId,
    status: data.status ?? "",
    amount: readMoney(data.amount),
    productIds: [data.product?.id, data.product?.slug].filter((x): x is string => typeof x === "string"),
  };
}
