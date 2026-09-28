import type { AuthedUser, Env, TransactionRow } from "./types";

export async function getStatus(env: Env, auth: AuthedUser, transactionId: string): Promise<Response> {
  const transaction = await env.DB.prepare(`SELECT * FROM transactions WHERE id = ? AND user_id = ?`)
    .bind(transactionId, auth.userId)
    .first<TransactionRow>();

  if (!transaction) {
    return Response.json({ ok: false, error: { code: "not_found", message: "Transaction introuvable" } }, { status: 404 });
  }

  return Response.json({ ok: true, transaction });
}
