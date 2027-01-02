import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useBuyerFollow } from "../lib/buyerFollow";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { CardIcon, typeIcon, type CardIconName } from "./icons/CardIcon";
import { useNavigate } from "react-router-dom";
import { fetchSimilar, parseIssuerCard, parseSummaryDetails, recordEvent, rememberNext, toggleBuyerFollow, toggleFollow, type SourceProfile, type SummaryDetails, type TenderCard } from "../lib/api";
import { SourceAvatar } from "./SourceBadge";
import VerifiedBadge from "./icons/VerifiedBadge";
import { DownloadButton, OpenButton, SaveButton, ShareButton, ViewsStat } from "./TenderActions";
import Countdown from "./Countdown";
import ImageGallery, { imageUrl } from "./ImageGallery";
import { NoticeFacts, NoticeText } from "./IssuerNotice";
import { daysUntil, isRecent, shortDate, timeAgo } from "../lib/dates";
import { appHref } from "../lib/urls";

const DATE_FORMAT = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : DATE_FORMAT.format(date);
}

// Pastille d'un repère (région, secteur, type…) — réutilisée par AOM Awards pour les cartes d'attribution (08/10/2026).
export function Tag2({ icon, children }: { icon: LucideIcon | CardIconName; children: string }) {
  const Icon = icon;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-ink-soft">
      {typeof Icon === "string" ? <CardIcon name={Icon} /> : <Icon className="h-4 w-4 text-lime" aria-hidden="true" />}
      {children}
    </span>
  );
}

// Rubriques du résumé détaillé, dans l'ordre d'affichage (clé de l'IA → intitulé).
export const DETAIL_SECTIONS: [string, string][] = [
  ["objet", "Ce qui est demandé"],
  ["beneficiaire", "Bénéficiaire"],
  ["financement", "Financement"],
  ["lots", "Lots"],
  ["eligibilite", "Conditions pour candidater"],
  ["documents", "Pièces à fournir"],
  ["criteres", "Critères d'évaluation"],
  ["garantie", "Garantie de soumission"],
  ["depot", "Dépôt de l'offre"],
  ["duree", "Durée"],
  ["visite_reunion", "Visite ou réunion"],
  ["contact", "Contact"],
];

export function detailSections(summary: SummaryDetails) {
  return DETAIL_SECTIONS.map(([key, label]) => ({ label, value: summary.details[key] })).filter((s) => (Array.isArray(s.value) ? s.value.length > 0 : Boolean(s.value)));
}

function DetailSections({ summary }: { summary: SummaryDetails }) {
  const sections = detailSections(summary);
  if (sections.length === 0) return null;
  return (
    <div className="mt-3 space-y-3 rounded-lg bg-surface px-3.5 py-3">
      {sections.map(({ label, value }) => (
        <div key={label}>
          <h4 className="!font-sans text-[13px] font-bold uppercase tracking-wide text-ink-soft">{label}</h4>
          {Array.isArray(value) ? (
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[14.5px] leading-relaxed text-ink">
              {value.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 whitespace-pre-line text-[14.5px] leading-relaxed text-ink">{value}</p>
          )}
        </div>
      ))}
      <p className="text-xs text-ink-soft/80">Résumé écrit par l'IA à partir de l'avis : vérifie les détails importants dans le document.</p>
    </div>
  );
}

// Résumé du document d'un AO publié sur AOMakity. Pièces, exigences et mode de dépôt viennent de l'émetteur : on ne les répète
// pas, et le dossier peut parler d'un dépôt sur place alors que tout se dépose ici.
const FROM_ISSUER = new Set(["Pièces à fournir", "Critères d'évaluation", "Dépôt de l'offre"]);

function DocumentSummary({ tender, detailed }: { tender: TenderCard; detailed: SummaryDetails | null }) {
  const sections = detailed ? detailSections(detailed).filter((section) => !FROM_ISSUER.has(section.label)) : [];
  const text = sections.length > 0 ? null : tender.summary;
  if (sections.length === 0 && !text) return <p className="mt-1.5 text-sm text-ink-soft">Résumé en préparation. Tu peux déjà consulter le document.</p>;
  return (
    <div className="mt-2 space-y-2.5 text-sm leading-relaxed text-ink-soft">
      {text && <p className="whitespace-pre-line">{text}</p>}
      {sections.map(({ label, value }) => (
        <div key={label}>
          <p className="font-bold text-ink">{label}</p>
          {Array.isArray(value) ? (
            <ul className="list-disc pl-5">
              {value.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="whitespace-pre-line">{value}</p>
          )}
        </div>
      ))}
      <p className="text-xs">Écrit par l'IA : vérifie les détails importants dans le document.</p>
    </div>
  );
}

// Résumé sur 3 lignes ; « Voir plus » se pose au bout de la 3e ligne et déplie la carte sur place (pas d'écran de détail).
// Réutilisé par AOM Awards pour les cartes d'attribution (08/10/2026, demande de Kevin : même style que les cartes AO).
export function Summary({ text, more }: { text: string; more?: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || expanded) return;
    const measure = () => setOverflowing(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, expanded]);

  return (
    <div className="mt-3">
      <div className="relative">
        <p ref={ref} className={`whitespace-pre-line text-[15px] leading-relaxed text-ink-soft ${expanded ? "" : "line-clamp-3"}`}>
          {text}
        </p>
        {!expanded && (overflowing || Boolean(more)) && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="absolute bottom-0 right-0 cursor-pointer bg-gradient-to-l from-white from-75% to-transparent pl-10 text-[15px] font-bold leading-relaxed text-ink hover:text-lime"
          >
            … Voir plus
          </button>
        )}
      </div>
      {expanded && more}
      {expanded && (
        <button type="button" onClick={() => setExpanded(false)} className="mt-1 cursor-pointer text-sm font-bold text-ink-soft hover:text-lime">
          Voir moins
        </button>
      )}
    </div>
  );
}

// « AO similaires » : chargé au premier clic seulement (un appel par carte ouverte), trois propositions au plus, aucune s'il n'y a rien de proche.
function SimilarTenders({ tenderId }: { tenderId: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<TenderCard[] | null>(null);
  const [failed, setFailed] = useState(false);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && items === null) {
      try {
        setItems(await fetchSimilar(tenderId));
      } catch {
        setFailed(true);
      }
    }
  }

  return (
    <div className="mx-4 border-t border-line sm:mx-5">
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full cursor-pointer items-center gap-2 py-2.5 text-sm font-bold text-ink-soft hover:text-lime">
        <CardIcon name="resume" />
        AO similaires
        <ChevronDown className={`ml-auto h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="pb-3">
          {failed ? (
            <p className="text-sm text-ink-soft">Impossible de charger les AO similaires pour le moment.</p>
          ) : items === null ? (
            <p className="text-sm text-ink-soft">Recherche en cours…</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-ink-soft">Aucun autre appel d'offres ouvert ne ressemble assez à celui-ci.</p>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => (
                <li key={item.id}>
                  <a href={`/ao/${item.id}`} className="block rounded-lg bg-surface px-3 py-2 hover:bg-line">
                    <span className="line-clamp-2 text-sm font-bold text-ink">{item.display_title || item.title}</span>
                    <span className="mt-0.5 block truncate text-xs text-ink-soft">
                      {[item.buyer, item.deadline_at ? `Limite : ${shortDate(item.deadline_at)}` : "Sans date limite"].filter(Boolean).join(" · ")}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// Une vue = la carte est restée à l'écran (au moins la moitié visible pendant 1,5 s). Une seule fois par carte et par
// chargement de page ; le serveur dédoublonne ensuite par personne et par jour.
const seen = new Set<string>();
function useViewOnce(tenderId: string) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen.has(tenderId) || typeof IntersectionObserver === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          timer = setTimeout(() => {
            if (seen.has(tenderId)) return;
            seen.add(tenderId);
            recordEvent(tenderId, "view");
            observer.disconnect();
          }, 1500);
        } else if (timer) {
          clearTimeout(timer);
        }
      },
      { threshold: 0.5 }
    );
    observer.observe(el);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [tenderId]);
  return ref;
}

// Carte du fil, façon publication : en-tête (source, date d'ajout), titre, « Lancé par », résumé déroulant, repères,
// échéance avec temps restant, puis actions avec leurs compteurs.
export default function TenderItem({
  tender,
  source,
  alsoSources = [],
  publishedBy = [],
  showSimilar = true,
  onFollowChange,
  onSaveChange,
}: {
  tender: TenderCard;
  source?: SourceProfile;
  alsoSources?: SourceProfile[]; // autres sources du même avis : « JAO Guinée & O'boulot »
  showSimilar?: boolean; // bouton « AO similaires » (retiré sur la page d'une source)
  publishedBy?: SourceProfile[]; // page d'une source (sans en-tête de source) : les autres sources qui ont publié le même avis
  onSaveChange?: (tenderId: string, saved: boolean) => void; // la liste des favoris en tient compte (annulation possible)
  onFollowChange?: (slug: string, following: boolean) => void; // le parent met à jour toutes les cartes de la même source
}) {
  const navigate = useNavigate();
  const [saved, setSaved] = useState(tender.saved ?? false);
  const [followBusy, setFollowBusy] = useState(false);
  const [followMenu, setFollowMenu] = useState(false);
  const following = source?.following ?? false;
  const [buyerFollowing, setBuyerFollowing] = useBuyerFollow(tender);
  // Plusieurs sources pour le même avis : un seul bouton, un petit menu avec l'état de chacune.
  const allSources = source ? [source, ...alsoSources] : [];
  const followedCount = allSources.filter((s) => s.following).length;

  async function handleFollow(target: SourceProfile | undefined = source) {
    if (!target || followBusy) return;
    setFollowBusy(true);
    try {
      const result = await toggleFollow(target.slug);
      if (result === null) {
        rememberNext(window.location.pathname + window.location.search);
        navigate("/inscription");
        return;
      }
      onFollowChange?.(target.slug, result);
    } catch {
      // échec réseau : l'état ne change pas
    } finally {
      setFollowBusy(false);
    }
  }
  async function handleBuyerFollow() {
    if (!tender.buyer_slug || followBusy) return;
    setFollowBusy(true);
    try {
      const result = await toggleBuyerFollow(tender.buyer_slug);
      if (result === null) {
        rememberNext(window.location.pathname + window.location.search);
        navigate("/inscription");
        return;
      }
      setBuyerFollowing(result);
    } catch {
      // échec réseau : l'état ne change pas
    } finally {
      setFollowBusy(false);
    }
  }
  const ref = useViewOnce(tender.id);
  const detailed = useMemo(() => parseSummaryDetails(tender.summary_details), [tender.summary_details]);
  const issuer = useMemo(() => parseIssuerCard(tender.issuer_card), [tender.issuer_card]);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const title = issuer ? tender.title : tender.display_title || tender.title;
  const deadline = formatDate(tender.deadline_at);
  const stats = tender.stats;

  return (
    <article ref={ref} className="overflow-hidden rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(22,33,26,0.04)]">
      <div className="px-4 pt-3 sm:px-5">
        {!source && publishedBy.length > 0 && (
          <p className="mb-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-ink-soft">
            Aussi publié par
            {publishedBy.slice(0, 3).map((other) => (
              <a key={other.slug} href={`/sources/${other.slug}`} className="inline-flex items-center gap-1 rounded-full bg-surface py-0.5 pl-0.5 pr-2 font-bold text-ink hover:underline">
                <SourceAvatar source={other} size={20} />
                {other.name}
                {other.verified === 1 && <VerifiedBadge />}
              </a>
            ))}
            {publishedBy.length > 3 && <span className="font-bold">+{publishedBy.length - 3}</span>}
          </p>
        )}
        <div className="flex items-center gap-3">
          {issuer &&
            (issuer.logoUrl ? (
              <img src={issuer.logoUrl} alt="" className="h-10 w-10 shrink-0 rounded-full border border-line bg-[#ffffff] object-cover" />
            ) : (
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#16211a] font-bold text-[#ffffff] dark:bg-[#2f4a35]">
                {issuer.org.charAt(0).toUpperCase()}
              </span>
            ))}
          {!issuer && source && (
            <div className="flex shrink-0 items-center">
              <a href={`/sources/${source.slug}`} aria-label={`Fiche de ${source.name}`} className="shrink-0">
                <SourceAvatar source={source} size={40} />
              </a>
              {alsoSources.slice(0, 2).map((extra) => (
                <a key={extra.slug} href={`/sources/${extra.slug}`} aria-label={`Fiche de ${extra.name}`} className="-ml-3 shrink-0 rounded-full ring-2 ring-white">
                  <SourceAvatar source={extra} size={40} />
                </a>
              ))}
            </div>
          )}
          <div className="min-w-0 flex-1 leading-tight">
            {issuer && (
              <p className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                <span className="flex min-w-0 items-center gap-1">
                {tender.buyer_slug ? (
                  <a href={`/acheteurs/${tender.buyer_slug}`} className="truncate hover:underline">
                    {issuer.org}
                  </a>
                ) : (
                  <span className="truncate">{issuer.org}</span>
                )}
                {/* Seule une entreprise vérifiée peut publier (workers/issuer/src/tenders.ts). */}
                <VerifiedBadge tone="green" />
                </span>
                {tender.buyer_slug && (
                  <>
                    <span aria-hidden="true" className="text-ink-soft">·</span>
                    <button
                      type="button"
                      onClick={handleBuyerFollow}
                      disabled={followBusy}
                      aria-pressed={buyerFollowing}
                      className={`shrink-0 cursor-pointer font-bold ${buyerFollowing ? "text-ink-soft hover:text-ink" : "text-lime hover:underline"}`}
                    >
                      {buyerFollowing ? "Suivi" : "Suivre"}
                    </button>
                  </>
                )}
              </p>
            )}
            {!issuer && source && (
              <div className="flex items-center gap-1.5">
                <a href={`/sources/${source.slug}`} className="flex min-w-0 items-center gap-1 text-[15px] font-bold text-ink hover:underline">
                  <span className="truncate">{source.name}</span>
                  {source.verified === 1 && <VerifiedBadge />}
                </a>
                {alsoSources.length > 0 && (
                  <span className="flex min-w-0 items-center gap-1 text-[15px] font-bold text-ink">
                    <span aria-hidden="true">&amp;</span>
                    <a href={`/sources/${alsoSources[0]!.slug}`} className="flex min-w-0 items-center gap-1 hover:underline">
                      <span className="truncate">{alsoSources[0]!.name}</span>
                      {alsoSources[0]!.verified === 1 && <VerifiedBadge />}
                    </a>
                    {alsoSources.length > 1 && (
                      <button type="button" onClick={() => setFollowMenu(true)} aria-label={`Voir les ${allSources.length} sources`} className="shrink-0 cursor-pointer text-ink-soft hover:text-ink">
                        +{alsoSources.length - 1}
                      </button>
                    )}
                  </span>
                )}
                {alsoSources.length === 0 && (
                  <>
                <span aria-hidden="true" className="text-ink-soft">·</span>
                  <button
                    type="button"
                    onClick={() => handleFollow()}
                    disabled={followBusy}
                    aria-pressed={following}
                    className={`shrink-0 cursor-pointer text-[15px] font-bold ${following ? "text-ink-soft hover:text-ink" : "text-lime hover:underline"}`}
                  >
                    {following ? "Suivi" : "Suivre"}
                  </button>

                  </>
                )}
              </div>
            )}
            <span className="flex items-center gap-1.5 text-[13px] text-ink-soft">
              {timeAgo(tender.published_at)}
              {(tender.is_new ?? isRecent(tender.published_at)) && (
                <span className="ml-1 rounded-full bg-lime/15 px-2 py-0.5 text-xs font-bold text-lime-deep">Nouveau</span>
              )}
              {alsoSources.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setFollowMenu((open) => !open)}
                      aria-expanded={followMenu}
                      aria-haspopup="true"
                      className={`cursor-pointer text-[15px] font-bold ${followedCount > 0 ? "text-ink-soft hover:text-ink" : "text-lime hover:underline"}`}
                    >
                      {followedCount === 0 ? "Suivre" : followedCount === allSources.length ? "Suivi" : `Suivi (${followedCount}/${allSources.length})`} ▾
                    </button>
                    {followMenu && (
                      <>
                        <button type="button" aria-label="Fermer" onClick={() => setFollowMenu(false)} className="fixed inset-0 z-10 cursor-default" />
                        <div role="menu" className="absolute right-0 top-full z-20 mt-1 w-60 rounded-xl border border-line bg-white p-1.5 shadow-lg">
                          {allSources.map((s) => (
                            <div key={s.slug} className="flex items-center gap-2 rounded-lg px-2 py-1.5">
                              <SourceAvatar source={s} size={28} />
                              <span className="flex min-w-0 flex-1 items-center gap-1 text-sm font-bold text-ink">
                                <span className="truncate">{s.name}</span>
                                {s.verified === 1 && <VerifiedBadge />}
                              </span>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => handleFollow(s)}
                                disabled={followBusy}
                                aria-pressed={s.following ?? false}
                                className={`shrink-0 cursor-pointer text-sm font-bold ${s.following ? "text-ink-soft hover:text-ink" : "text-lime hover:underline"}`}
                              >
                                {s.following ? "Suivi" : "Suivre"}
                              </button>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </>
              )}
            </span>
          </div>
        </div>

        <h3 className="mt-3 !font-sans text-[17px] font-bold leading-snug text-ink sm:text-[19px]">{title}</h3>
        {tender.display_title && title !== tender.title && (
          <p className="mt-0.5 truncate text-xs text-ink-soft/80" title={tender.title}>
            Titre d'origine : {tender.title}
          </p>
        )}
        {!issuer && tender.buyer && (
          <p className="mt-0.5 text-sm text-ink-soft">
            Lancé par :{" "}
            {tender.buyer_slug ? (
              <a href={`/acheteurs/${tender.buyer_slug}`} className="font-semibold hover:text-lime hover:underline">
                {tender.buyer}
              </a>
            ) : (
              <span className="font-semibold">{tender.buyer}</span>
            )}
          </p>
        )}

        {issuer ? (
          <NoticeText
            intro={tender.description?.trim() || detailed?.contexte || detailed?.accroche || tender.summary || ""}
            docs={issuer.docs}
            criteria={issuer.criteria}
            ai={tender.pdf_url ? <DocumentSummary tender={tender} detailed={detailed} /> : null}
            open={noticeOpen}
            onToggle={setNoticeOpen}
          />
        ) : detailed ? (
          <Summary text={detailed.contexte ?? detailed.accroche} more={detailSections(detailed).length > 0 ? <DetailSections summary={detailed} /> : undefined} />
        ) : tender.summary ? (
          <Summary text={tender.summary} />
        ) : (
          (tender.pdf_url || (tender.image_count ?? 0) > 0) && (
            <p className="mt-2 rounded-lg bg-surface px-3 py-2 text-sm text-ink-soft">Résumé en préparation. Tu peux déjà consulter le document.</p>
          )
        )}
        {(tender.image_count ?? 0) > 0 && <ImageGallery tenderId={tender.id} count={tender.image_count ?? 0} title={tender.display_title || tender.title} />}

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {tender.region && <Tag2 icon="region">{tender.region}</Tag2>}
          {tender.sector && <Tag2 icon="secteur">{tender.sector}</Tag2>}
          {tender.procurement_type && <Tag2 icon={typeIcon(tender.procurement_type)}>{tender.procurement_type}</Tag2>}
        </div>
        {issuer && !noticeOpen && <NoticeFacts docs={issuer.docs} criteria={issuer.criteria} />}

        <div className="mt-3 flex items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1.5 text-[13px] text-ink-soft">
            <CardIcon name="limite" />
            <span className="truncate">{deadline ? `Limite : ${shortDate(tender.deadline_at)}` : "Sans date limite"}</span>
          </p>
          <Countdown deadline={tender.deadline_at} />
        </div>
        {(issuer?.hasImage || issuer?.demo) && (
          <div className="relative mt-3">
            {issuer.hasImage && <img src={imageUrl(tender.id, 1)} alt="" loading="lazy" className="aspect-[16/9] w-full rounded-lg bg-surface object-cover" />}
            {/* AO de démonstration : étiquette sur l'image (bloc jaune refusé par Kevin, 02/01/2027). */}
            {issuer.demo && (
              <span className={`inline-flex rounded-full bg-[#16211a] px-3 py-1.5 text-[13px] font-bold text-[#ffffff] ${issuer.hasImage ? "absolute left-3 top-3 shadow-md" : ""}`}>
                Démonstration<span className="font-normal">&nbsp;· marché fictif</span>
              </span>
            )}
          </div>
        )}
        {/* AO publié sur AOMakity (28/12/2026) : le dossier se dépose ici, pas sur un site externe. */}
        {tender.source === "src_aomakity" && ["active", "test"].includes(tender.status ?? "active") && (daysUntil(tender.deadline_at) ?? 0) >= 0 && (
          <a
            href={appHref(`/app/candidature/${tender.id}`)}
            onClick={() => recordEvent(tender.id, "open")}
            className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-lime px-4 text-[15px] font-bold text-[#16211a] transition hover:bg-lime-2"
          >
            Postuler
          </a>
        )}
      </div>

      <div className="mx-4 mt-3 flex border-t border-line py-1 sm:mx-5">
        <ViewsStat count={stats.views} />
        <SaveButton tenderId={tender.id} saved={saved} onChange={(value) => { setSaved(value); onSaveChange?.(tender.id, value); }} bar count={stats.saves} />
        {(tender.pdf_url || (tender.image_count ?? 0) > 0) && (
          <DownloadButton tenderId={tender.id} count={stats.downloads} images={!tender.pdf_url} />
        )}
        <ShareButton tenderId={tender.id} title={tender.display_title || tender.title} bar count={stats.shares} />
        {/* Un AO publié sur AOMakity n'a pas d'annonce externe : son adresse ramène au fil. */}
        {tender.source_url && tender.source !== "src_aomakity" && <OpenButton tenderId={tender.id} url={tender.source_url} count={stats.opens} />}
      </div>
      {showSimilar && tender.summary && <SimilarTenders tenderId={tender.id} />}
    </article>
  );
}
