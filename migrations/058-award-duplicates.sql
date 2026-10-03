-- Doublons d'attribution (03/10/2026) : un même marché publié par deux avis (notification puis PV, ou deux fois par
-- l'ARMP) comptait deux fois dans « marchés remportés ». L'avis écarté pointe vers celui conservé ; réversible
-- (remettre NULL). Les listes d'attributions et les fiches entreprises ignorent les lignes avec duplicate_of.
ALTER TABLE awards ADD COLUMN duplicate_of TEXT;
UPDATE awards SET duplicate_of = 'src_armp_29942' WHERE notice_id = 'src_armp_29613';
UPDATE awards SET duplicate_of = 'src_armp_29998' WHERE notice_id = 'src_armp_29987';
UPDATE awards SET duplicate_of = 'src_isdb_2882' WHERE notice_id = 'src_isdb_2735';
