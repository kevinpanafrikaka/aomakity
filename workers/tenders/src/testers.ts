// AO de démonstration (02/01/2027, décision de Kevin) : un AO de test montré à tout le monde avec la mention « Démonstration ».
// Son statut reste 'test' : ni alerte, ni rapport, ni compteur ne le voient. Le drapeau est dans issuer_card ({"demo": true}).
export const DEMO_SQL = `(status = 'test' AND json_extract(issuer_card, '$.demo') = 1)`;

export function isDemo(tender: { status?: string | null; issuer_card?: string | null }): boolean {
  if (tender.status !== "test" || !tender.issuer_card) return false;
  try {
    return (JSON.parse(tender.issuer_card) as { demo?: unknown }).demo === true;
  } catch {
    return false;
  }
}

// Comptes de l'essai complet (table test_users, migration 099). Une panne de cette lecture ne doit rien bloquer : false.
export async function isTester(db: D1Database, userId: string): Promise<boolean> {
  try {
    return !!(await db.prepare(`SELECT 1 FROM test_users WHERE user_id = ?`).bind(userId).first());
  } catch {
    return false;
  }
}
