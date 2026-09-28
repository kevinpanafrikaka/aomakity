interface SectionHeadingProps {
  pre: string;
  highlight: string;
  post?: string;
  tone?: "lime" | "lime-2";
  dark?: boolean;
  align?: "center" | "left";
  badge?: string;
}

// Style de titre repris du site de référence (Efficience Globale) : un mot-clé en italique,
// alternant entre deux nuances de lime, au milieu d'un titre par ailleurs neutre. "badge"
// reprend l'eyebrow utilisé au-dessus du titre "Qui sommes-nous" (ex: "DOMAINES
// D'INTERVENTION" chez eux) — même style, réutilisable pour n'importe quelle section.
export default function SectionHeading({
  pre,
  highlight,
  post = "",
  tone = "lime",
  dark = false,
  align = "center",
  badge,
}: SectionHeadingProps) {
  return (
    <div className={align === "center" ? "text-center" : "text-left"}>
      {badge && (
        <span
          className={`inline-block rounded border px-3 py-1 text-xs font-bold uppercase tracking-wide ${
            tone === "lime" ? "border-lime text-lime" : "border-lime-2 text-lime-2"
          }`}
        >
          {badge}
        </span>
      )}
      <h2
        className={`font-head text-3xl font-bold md:text-4xl ${badge ? "mt-4" : ""} ${
          dark ? "text-white" : "text-ink"
        }`}
      >
        {pre} <span className={`italic ${tone === "lime" ? "text-lime" : "text-lime-2"}`}>{highlight}</span> {post}
      </h2>
    </div>
  );
}
