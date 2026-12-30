// Comptes de l'essai complet (table test_users, migration 099). Une panne de cette lecture ne doit rien bloquer : false.
export async function isTester(db: D1Database, userId: string): Promise<boolean> {
  try {
    return !!(await db.prepare(`SELECT 1 FROM test_users WHERE user_id = ?`).bind(userId).first());
  } catch {
    return false;
  }
}
