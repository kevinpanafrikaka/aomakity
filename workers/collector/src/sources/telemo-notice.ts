// Lecture des pages « Annonces » de Telemo (telemo.gov.gn) : liste des avis et fiche d'un avis. Fonctions pures, testées sur les pages réelles (03/10/2026).
export interface NoticeRow {
  internalId: string; // « 000001/F/AOIO/2026/32 » : identifiant interne, sert de clé du POST de détail
  stage: string; // tendStageCd (« O »)
  typeCd: string; // tendTypeCd (« G »)
  title: string;
  reference: string; // « 000001/F/AOIO/2026/MT »
  status: string; // Publié, Prolongé, Annulé…
  invitedAt: string | null; // AAAA-MM-JJ
  deadlineAt: string | null; // AAAA-MM-JJ HH:MM
  openingAt: string | null;
}

export interface NoticeDetail {
  buyer: string | null;
  procurementType: string | null; // Fournitures / Travaux / Services courants / Prestations intellectuelles
  method: string | null;
  description: string | null;
  guarantee: string | null;
  feeText: string | null;
  fileId: string | null;
  fileName: string | null;
  text: string; // texte de la fiche (avis + informations générales)
}

// Décodage minimal : l'avis rédigé est décodé en entier côté extractor (decodeHtmlEntities), ici on ne garde que les entités qui gênent la lecture.
export function decode(input: string): string {
  return input.replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

export function toText(html: string): string {
  return decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t ]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// « 09/11/2026 10:00 » -> « 2026-11-09 10:00 »
export function frDateTime(value: string | null | undefined): string | null {
  const m = /(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}))?/.exec(value ?? "");
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}${m[4] ? ` ${m[4]}` : ""}`;
}

export function parseNoticeList(html: string): NoticeRow[] {
  const rows: NoticeRow[] = [];
  for (const chunk of html.split(/<tr[\s>]/i).slice(1)) {
    const view = /ViewDetail\('([^']+)','([^']*)','([^']*)'\)/.exec(chunk);
    if (!view) continue;
    const cells = [...chunk.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => toText(c[1] ?? ""));
    // cellules : radio, intitulé, N°, état, rapport d'ouverture, date d'invitation, date limite, ouverture prévue, phasage
    rows.push({
      internalId: view[1] as string,
      stage: view[2] as string,
      typeCd: view[3] as string,
      title: cells[1] ?? "",
      reference: (cells[2] ?? "").split("\n")[0]?.trim() ?? "",
      status: cells[3] ?? "",
      invitedAt: frDateTime(cells[5])?.slice(0, 10) ?? null,
      deadlineAt: frDateTime(cells[6]),
      openingAt: frDateTime(cells[7]),
    });
  }
  return rows;
}

// Valeur qui suit une étiquette de la fiche (« Type de marché Fournitures Méthode… ») : on lit sur les lignes, les cellules <th>/<td> étant séparées.
function labelled(html: string, label: string): string | null {
  const re = new RegExp(`<th[^>]*>(?:\\s*<span[^>]*>\\s*</span>)?\\s*${label}\\s*</th>\\s*<td[^>]*>([\\s\\S]*?)</td>`, "i");
  const m = re.exec(html);
  const v = m ? toText(m[1] as string) : "";
  return v || null;
}

export function parseNoticeDetail(html: string): NoticeDetail {
  const file = /util_fileIdDownload\('([^']+)'\)\s*;?"?>\s*([^<]*)</.exec(html);
  // L'avis rédigé est dans un champ caché (valeur HTML brute, entités &eacute;… non décodées, qui se termine par "/>).
  const notice = /id="eBBAVInvitVO\.contnt"\s+value="([\s\S]*?)"\s*\/>/.exec(html)?.[1] ?? "";
  return {
    buyer: labelled(html, "Nom de l’autorité contractante"),
    procurementType: labelled(html, "Type de marché"),
    method: labelled(html, "Méthode de passation de marché"),
    description: labelled(html, "Brève Description"),
    guarantee: labelled(html, "Garantie de Soumission \\(somme de tous les LOTs\\)"),
    feeText: labelled(html, "Frais d’Acquisition du Dossier d’Appel d’offres"),
    fileId: file?.[1] ?? null,
    fileName: file ? (file[2] ?? "").trim() || null : null,
    text: toText(notice),
  };
}
