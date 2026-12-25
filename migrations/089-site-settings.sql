-- Réglages du site public modifiables dans l'admin (25/12/2026, demande de Kevin) : réseaux sociaux,
-- contact et texte de présentation du pied de page. Une ligne par réglage. db-users.
-- Aucune valeur n'est posée ici : Kevin les saisit dans l'onglet admin « Site public ».
CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
