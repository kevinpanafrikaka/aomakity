import Logo from "../components/Logo";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Calendar, Download } from "lucide-react";
import { BuildingIcon, ExternalLinkIcon, PinIcon, TagIcon } from "../components/icons/NavIcons";
import { LoaderCircle } from "../components/icons/ControlIcons";
import { SaveButton, ShareButton, StatsRow } from "../components/TenderActions";
import SourceBadge from "../components/SourceBadge";
import { formatDate } from "../components/TenderItem";
import { fetchSources, fetchTender, recordEvent, tenderPdfUrl, type SourceProfile, type TenderDetail } from "../lib/api";

// Page d'un appel d'offres : lien partageable (WhatsApp…), publique. L'ouverture compte comme une vue.

function Chip({ icon: Icon, children }: { icon: typeof PinIcon; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-[#f3f6ef] px-2.5 py-1 text-xs font-semibold text-ink-soft">
      <Icon className="h-3.5 w-3.5 text-lime" aria-hidden="true" />
      {children}
    </span>
  );
}

export default function TenderPage() {
  const { id = "" } = useParams();
  const [tender, setTender] = useState<TenderDetail | null | undefined>(undefined);
  const [source, setSource] = useState<SourceProfile | undefined>();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setTender(undefined);
    fetchTender(id)
      .then((found) => {
        if (cancelled) return;
        setTender(found);
        setSaved(found?.saved ?? false);
        if (found) recordEvent(found.id, "view");
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // La fiche de la source est retrouvée une fois l'AO chargé.
  useEffect(() => {
    if (!tender) return;
    fetchSources()
      .then((all) => setSource(all.find((s) => s.id === tender.source)))
      .catch(() => undefined);
  }, [tender]);

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen bg-[#f7f9f5]">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <a href="/" className="inline-flex items-center">
            <Logo className="h-7" />
          </a>
          <a href="/app" className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
            Mon espace
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-8">{children}</main>
    </div>
  );

  if (tender === null) {
    return shell(
      <>
        <h1 className="font-head text-2xl font-bold text-ink">Appel d'offres introuvable</h1>
        <p className="mt-2 text-ink-soft">Il a peut-être été retiré, ou le lien est incomplet.</p>
        <a href="/app" className="mt-4 inline-block font-semibold text-ink underline underline-offset-4 hover:text-lime">
          Voir les appels d'offres
        </a>
      </>
    );
  }
  if (tender === undefined) {
    return shell(
      error ? (
        <p role="alert" className="text-ink-soft">Impossible de charger cet appel d'offres. Réessaie dans un instant.</p>
      ) : (
        <div className="flex justify-center py-20">
          <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
        </div>
      )
    );
  }

  const published = formatDate(tender.published_at);
  const deadline = formatDate(tender.deadline_at);
  const budget =
    tender.budget_amount != null ? `${new Intl.NumberFormat("fr-FR").format(tender.budget_amount)} ${tender.budget_currency}` : null;

  return shell(
    <article className="rounded-xl border border-line bg-white p-5 sm:p-8">
      {source && (
        <div className="-mt-2 mb-2">
          <SourceBadge source={source} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {tender.procurement_type && <Chip icon={TagIcon}>{tender.procurement_type}</Chip>}
        {tender.region && <Chip icon={PinIcon}>{tender.region}</Chip>}
        {tender.sector && <Chip icon={BuildingIcon}>{tender.sector}</Chip>}
      </div>
      <h1 className="mt-3 font-head text-2xl font-bold leading-snug text-ink sm:text-3xl">{tender.display_title || tender.title}</h1>
      {tender.buyer && <p className="mt-1.5 font-semibold text-ink-soft">{tender.buyer}</p>}

      <dl className="mt-5 grid grid-cols-1 gap-3 border-y border-line py-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-ink-soft">Publié le</dt>
          <dd className="font-semibold text-ink">{published ?? "Non précisé"}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1 text-ink-soft">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" /> Date limite
          </dt>
          <dd className="font-semibold text-ink">{deadline ?? "Non précisée"}</dd>
        </div>
        {budget && (
          <div>
            <dt className="text-ink-soft">Budget</dt>
            <dd className="font-semibold text-ink">{budget}</dd>
          </div>
        )}
      </dl>

      {tender.summary && (
        <section className="mt-5">
          <h2 className="font-head text-lg font-bold text-ink">Résumé</h2>
          <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-ink-soft">{tender.summary}</p>
        </section>
      )}
      {tender.description && tender.description !== tender.summary && (
        <section className="mt-5">
          <h2 className="font-head text-lg font-bold text-ink">Description d'origine</h2>
          <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-ink-soft">{tender.description}</p>
        </section>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-4">
        {tender.pdf_url && (
          <a
            href={tenderPdfUrl(tender.id)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => recordEvent(tender.id, "download")}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-lime px-4 text-[15px] font-bold text-darker hover:opacity-90"
          >
            <Download className="h-5 w-5" aria-hidden="true" />
            Télécharger le PDF
          </a>
        )}
        {tender.source_url && (
          <a
            href={tender.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-ink underline-offset-4 hover:text-lime hover:underline"
          >
            Voir l'annonce d'origine
            <ExternalLinkIcon className="h-4 w-4" aria-hidden="true" />
          </a>
        )}
        <div className="ml-auto flex items-center gap-1">
          <SaveButton tenderId={tender.id} saved={saved} onChange={setSaved} />
          <ShareButton tenderId={tender.id} title={tender.display_title || tender.title} />
        </div>
      </div>
      <div className="mt-2">
        <StatsRow stats={tender.stats} />
      </div>
    </article>
  );
}
