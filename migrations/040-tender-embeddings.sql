-- AO similaires (01/10/2026) : un vecteur de 384 dimensions par AO (MiniLM multilingue, calculé dans le conteneur du worker ocr),
-- stocké en base64 (Float32 little-endian, normalisé : produit scalaire = similarité cosinus). Vectorize n'est pas utilisé (le jeton
-- n'a pas la permission) ; ~340 vecteurs se comparent en quelques millisecondes dans le worker tenders.
CREATE TABLE IF NOT EXISTS tender_embeddings (
  tender_id TEXT PRIMARY KEY,
  vector TEXT NOT NULL,
  text_hash TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
