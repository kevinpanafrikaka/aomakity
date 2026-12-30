const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Le nom est saisi par l'utilisateur : une seule ligne, longueur bornée, HTML neutralisé.
export function companyVerifiedEmail(name: string, domain: string, email: string, companyId: string): { subject: string; emailBody: string } {
  const cleanName = name.replace(/\s+/g, " ").trim().slice(0, 100);
  const row = (label: string, value: string) =>
    `<tr><td style="padding:4px 16px 4px 0;color:#5b665d">${label}</td><td style="padding:4px 0;font-weight:bold">${escapeHtml(value.slice(0, 200))}</td></tr>`;
  return {
    subject: `Entreprise vérifiée : ${cleanName} (${domain.slice(0, 80)})`,
    emailBody: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#16211a">
<p>Une entreprise vient d'obtenir le badge vert.</p>
<table style="border-collapse:collapse;font-size:15px">${row("Nom", cleanName)}${row("Site", domain)}${row("Adresse confirmée", email)}</table>
<p>Le nom et le site vont ensemble ? Tu n'as rien à faire. Sinon, demande le retrait du badge.</p>
<p style="font-size:12px;color:#5b665d">Référence : ${escapeHtml(companyId.slice(0, 80))}</p></div>`,
  };
}
