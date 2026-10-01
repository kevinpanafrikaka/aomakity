-- J360 (1er/10/2026) : depuis un worker Cloudflare, le site répond « Making sure you're not a bot! » (contrôle anti-robot Anubis, HTTP 202) ;
-- le collecteur ne reçoit donc aucune fiche. Pas de contournement. Source désactivée et fiche masquée ; code laissé en place.
UPDATE sources SET active = 0, profile_public = 0 WHERE id = 'src_j360';
