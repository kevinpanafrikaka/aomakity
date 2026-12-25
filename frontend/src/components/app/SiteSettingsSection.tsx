import { useEffect, useState } from "react";
import { fetchSiteSettings, saveSiteSettings, type SiteSettings } from "../../lib/siteSettings";

// Onglet admin « Site public » (25/12/2026, demande de Kevin) : réseaux sociaux, contact et texte de présentation
// du pied de page. Un champ vide masque l'élément sur le site. Les changements sont visibles sans redéploiement
// (au plus 5 minutes de cache navigateur).
const FIELDS: {
  key: keyof SiteSettings;
  label: string;
  hint: string;
  type?: "textarea";
}[] = [
  {
    key: "facebook",
    label: "Facebook",
    hint: "Adresse complète, par exemple https://facebook.com/aomakity",
  },
  {
    key: "linkedin",
    label: "LinkedIn",
    hint: "https://www.linkedin.com/company/…",
  },
  { key: "instagram", label: "Instagram", hint: "https://www.instagram.com/…" },
  { key: "tiktok", label: "TikTok", hint: "https://www.tiktok.com/@…" },
  {
    key: "contact_email",
    label: "Email de contact",
    hint: "Affiché dans le pied de page",
  },
  {
    key: "contact_phone",
    label: "Téléphone de contact",
    hint: "Par exemple +224 6XX XX XX XX",
  },
  { key: "contact_city", label: "Ville", hint: "Vide : « Conakry, Guinée »" },
  {
    key: "footer_text",
    label: "Texte de présentation",
    hint: "400 caractères au plus. Vide : texte par défaut.",
    type: "textarea",
  },
];

export default function SiteSettingsSection() {
  const [values, setValues] = useState<SiteSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    fetchSiteSettings(true).then(setValues);
  }, []);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!values) return;
    setSaving(true);
    setMessage(null);
    try {
      const payload: Record<string, string> = {};
      for (const field of FIELDS) payload[field.key] = values[field.key] ?? "";
      setValues(await saveSiteSettings(payload));
      setMessage({
        tone: "ok",
        text: "Enregistré. Le site affiche les nouveaux réglages (quelques minutes au plus pour les visiteurs déjà venus).",
      });
    } catch (error) {
      setMessage({
        tone: "error",
        text: error instanceof Error ? error.message : "Erreur à l'enregistrement",
      });
    } finally {
      setSaving(false);
    }
  }

  if (!values)
    return <div className="rounded-xl border border-line bg-white p-4 text-sm text-ink-soft">Chargement…</div>;

  return (
    <div className="space-y-4">
      <h1 className="font-head text-2xl font-bold text-ink">Site public</h1>
      <p className="text-sm text-ink-soft">
        Réseaux sociaux, contact et présentation du pied de page. Un champ vide masque l'élément sur le site.
      </p>
      <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-line bg-white p-5">
        {FIELDS.map((field) => (
          <label key={field.key} className="block">
            <span className="text-sm font-semibold text-ink">{field.label}</span>
            {field.type === "textarea" ? (
              <textarea
                rows={3}
                maxLength={400}
                value={values[field.key] ?? ""}
                onChange={(e) => setValues({ ...values, [field.key]: e.target.value })}
                className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-[15px] text-ink outline-none focus:border-lime"
              />
            ) : (
              <input
                type={
                  field.key === "contact_email"
                    ? "email"
                    : field.key === "contact_phone"
                      ? "tel"
                      : field.key.startsWith("contact")
                        ? "text"
                        : "url"
                }
                value={values[field.key] ?? ""}
                onChange={(e) => setValues({ ...values, [field.key]: e.target.value })}
                className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-[15px] text-ink outline-none focus:border-lime"
              />
            )}
            <span className="mt-1 block text-xs text-ink-soft">{field.hint}</span>
          </label>
        ))}
        {message && (
          <p className={`text-sm ${message.tone === "ok" ? "text-lime-deep" : "text-red-600"}`}>{message.text}</p>
        )}
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-ink px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {saving ? "Enregistrement…" : "Enregistrer"}
        </button>
      </form>
    </div>
  );
}
