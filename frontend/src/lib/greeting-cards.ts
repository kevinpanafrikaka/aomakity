// Messages d'accueil des cartes « Mes sources » et « Favoris » (30/09/2026, demande de Kevin), sur le modèle de l'accueil
// (`greeting.ts`) : pas d'IA, des textes écrits d'avance, tutoiement sobre. La salutation en gras est celle de l'accueil (mêmes
// listes, même graine : on dit la même chose partout le même jour) ; la phrase dépend de la situation de la carte. L'information
// utile (nouveautés, échéances) passe avant l'ambiance. Le choix change d'un jour à l'autre et selon le moment de la journée.
import { MESSAGES, daySlot, withName, type DaySlot } from "./greeting";

const SLOTS: DaySlot[] = ["tot-matin", "matinee", "midi", "fin-apres-midi", "soiree"];
const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function whenLabel(days: number): string {
  return days <= 0 ? "aujourd'hui" : days === 1 ? "demain" : `dans ${days} jours`;
}

function seedFor(firstName: string | null, date: Date): number {
  return Math.floor(date.getTime() / 86_400_000) + (firstName?.charCodeAt(0) ?? 0);
}

// Même salutation que l'accueil pour un même jour et un même moment.
export function cardTitle(firstName: string | null, hour: number, date: Date = new Date()): string {
  const slot = MESSAGES[daySlot(hour)];
  return withName(slot.salutations[seedFor(firstName, date) % slot.salutations.length] as string, firstName);
}

function pick(variants: string[], firstName: string | null, hour: number, date: Date): string {
  const seed = seedFor(firstName, date);
  const slotIndex = SLOTS.indexOf(daySlot(hour));
  return variants[(seed * 5 + slotIndex * 3) % variants.length] as string;
}

// Phrases calmes propres à chaque moment de la journée (2 par moment et par carte).
const CALM_SOURCES: Record<DaySlot, string[]> = {
  "tot-matin": ["Un café, et tes sources n'auront plus de secret pour toi.", "Commence la journée en faisant le tour de tes sources."],
  matinee: ["Bon moment pour parcourir ce que publient tes sources.", "Prends quelques minutes pour relire le fil de tes sources."],
  midi: ["Une pause, et un tour rapide chez tes sources ?", "Profite de ta pause pour voir si tes sources ont bougé."],
  "fin-apres-midi": ["Un dernier tour chez tes sources avant de finir la journée ?", "Avant de partir, vérifie que tes sources n'ont rien publié."],
  soiree: ["Le calme du soir est idéal pour relire ce que publient tes sources.", "Un dernier coup d'œil à tes sources avant de te reposer ?"],
};

const CALM_FAVORITES: Record<DaySlot, string[]> = {
  "tot-matin": ["Un café, et un coup d'œil sur ta liste de suivi ?", "Commence la journée en relisant tes annonces enregistrées."],
  matinee: ["Bon moment pour avancer sur les annonces que tu as gardées.", "Prends quelques minutes pour relire ta liste de suivi."],
  midi: ["Une pause, et un regard sur ta liste de suivi ?", "Profite de ta pause pour relire tes annonces enregistrées."],
  "fin-apres-midi": ["Avant de partir, décide quelles annonces traiter demain.", "Un dernier tour de ta liste de suivi avant de finir la journée ?"],
  soiree: ["Le calme du soir est idéal pour relire tes annonces enregistrées.", "Prépare demain : relis ta liste de suivi tranquillement."],
};

const CALM_AWARDS: Record<DaySlot, string[]> = {
  "tot-matin": ["Un café, et un coup d'œil sur qui remporte quoi ?", "Commence la journée en voyant qui a gagné récemment."],
  matinee: ["Bon moment pour regarder les prix pratiqués par la concurrence.", "Prends quelques minutes pour voir qui remporte les marchés."],
  midi: ["Une pause, et un tour des dernières attributions ?", "Profite de ta pause pour voir qui gagne quoi en ce moment."],
  "fin-apres-midi": ["Avant de finir la journée, regarde qui a été attributaire récemment.", "Un dernier tour des attributions avant de partir ?"],
  soiree: ["Le calme du soir est idéal pour étudier la concurrence.", "Un dernier coup d'œil aux attributions avant de te reposer ?"],
};

const CALM_PROJECTS: Record<DaySlot, string[]> = {
  "tot-matin": ["Un café, et un tour de ce que financent les bailleurs ?", "Commence la journée en repérant les projets à venir."],
  matinee: ["Bon moment pour voir ce qui se prépare du côté des bailleurs.", "Prends quelques minutes pour repérer les prochains financements."],
  midi: ["Une pause, et un coup d'œil aux projets en cours ?", "Profite de ta pause pour voir où va le financement."],
  "fin-apres-midi": ["Avant de finir la journée, repère les projets qui vont lancer des marchés.", "Un dernier tour des projets avant de partir ?"],
  soiree: ["Le calme du soir est idéal pour anticiper les prochains marchés.", "Un dernier coup d'œil aux projets avant de te reposer ?"],
};

// ─── Mes sources ─────────────────────────────────────────────────────────────

export interface SourcesSentenceInput {
  firstName: string | null;
  hour: number;
  sources: number; // sources suivies
  news: number; // appels d'offres non vus depuis la dernière visite
  soon: number; // appels d'offres de ces sources qui se terminent dans les 7 jours
  date?: Date;
}

export function sourcesVariants(input: Pick<SourcesSentenceInput, "sources" | "news" | "soon" | "hour">): string[] {
  const { sources, news, soon, hour } = input;
  const src = sources > 1 ? "tes sources" : "ta source";
  const nb = `${news} ${plural(news, "nouvel appel d'offres", "nouveaux appels d'offres")}`;
  const soonNb = soon === 1 ? "un appel d'offres" : `${soon} appels d'offres`;
  const soonVerb = plural(soon, "se termine", "se terminent");
  const tail = soon > 0 ? (sources > 1 ? ` Parmi tes sources, ${soonNb} ${soonVerb} dans les 7 jours.` : ` ${cap(soonNb)} ${soonVerb} dans les 7 jours.`) : "";

  if (sources === 0) {
    return [
      "Tu ne suis aucune source pour le moment.",
      "Suis des sources pour voir leurs annonces ici dès qu'elles paraissent.",
      "Ton fil de sources est vide : choisis les sources qui t'intéressent.",
      "Commence par suivre une source : ses annonces arriveront ici.",
      "Suivre une source, c'est recevoir ses annonces en premier, ici.",
      "Rien à afficher pour l'instant. Suis une source pour remplir ce fil.",
      "Choisis les sources à suivre : tu verras leurs nouveautés dès ton retour.",
      "Ce fil se remplit quand tu suis des sources. Commence par une seule.",
      "Pas encore de source suivie : les annonces qui t'intéressent commenceront ici.",
      "Suis les sources qui publient dans tes domaines, et ce fil fera le tri pour toi.",
    ];
  }

  if (news > 0) {
    return [
      `${cap(nb)} chez ${src} depuis ta dernière visite.${tail}`,
      `Du nouveau chez ${src} : ${nb}.${tail}`,
      `${sources > 1 ? "Tes sources ont publié" : "Ta source a publié"} ${nb} depuis ta dernière visite.${tail}`,
      `${cap(nb)} ${plural(news, "t'attend", "t'attendent")} dans ton fil de sources.${tail}`,
      `À lire : ${nb} de ${src}, pas encore ${plural(news, "vu", "vus")}.${tail}`,
      `Tu as ${news} ${plural(news, "annonce non vue", "annonces non vues")} dans ton fil de sources.${tail}`,
      `Ton fil de sources a bougé : ${nb}.${tail}`,
      `${cap(nb)} ${plural(news, "est arrivé", "sont arrivés")} depuis ta dernière visite.${tail}`,
      `Mise à jour de ${src} : ${nb}.${tail}`,
      `Depuis ta dernière visite, ${nb} ${plural(news, "a été publié", "ont été publiés")} par ${src}.${tail}`,
      `Prends une minute : ${nb} ${plural(news, "mérite", "méritent")} ton attention chez ${src}.${tail}`,
      `${cap(src)} ${sources > 1 ? "continuent" : "continue"} de publier : ${nb} à découvrir.${tail}`,
    ];
  }

  if (soon > 0) {
    return [
      `Rien de nouveau, mais ${soonNb} ${soonVerb} dans les 7 jours.`,
      `Pas de nouveauté chez ${src}. À surveiller : ${soonNb} ${soonVerb} dans les 7 jours.`,
      `Tu es à jour. Garde un œil sur les échéances : ${soonNb} ${soonVerb} dans les 7 jours.`,
      `Calme chez ${src}, mais ${soonNb} ${soonVerb} d'ici 7 jours.`,
      `Aucune nouvelle annonce, et ${soonNb} ${soonVerb} dans les 7 jours.`,
      `Tout est lu. Pense aux échéances : ${soonNb} ${soonVerb} dans les 7 jours.`,
      `Rien à découvrir pour l'instant ; ${soonNb} ${soonVerb} toutefois dans les 7 jours.`,
      `Tu as tout vu. Il reste ${soonNb} qui ${soonVerb} dans les 7 jours.`,
    ];
  }

  return [
    `Rien de nouveau chez ${src} : tu es à jour.`,
    `Tu as tout vu : ${src} n'${sources > 1 ? "ont" : "a"} rien publié depuis ta dernière visite.`,
    `Calme plat chez ${src} pour le moment.`,
    "Aucune nouvelle annonce depuis ta dernière visite.",
    `Ton fil de sources est à jour. Reviens plus tard, ${src} publie${sources > 1 ? "nt" : ""} régulièrement.`,
    `Rien à rattraper : tu as lu tout ce que ${src} ${sources > 1 ? "ont" : "a"} publié.`,
    "Pas de nouveauté pour l'instant. Les annonces arrivent ici dès qu'elles paraissent.",
    `Tout est lu chez ${src}. Bonne nouvelle, tu n'as rien manqué.`,
    `${cap(src)} ${sources > 1 ? "sont" : "est"} calme${sources > 1 ? "s" : ""} aujourd'hui : rien de nouveau à lire.`,
    "Tu es à jour, il n'y a rien de nouveau dans ton fil.",
    ...CALM_SOURCES[daySlot(hour)],
  ];
}

export function buildSourcesSentence(input: SourcesSentenceInput): string {
  return pick(sourcesVariants(input), input.firstName, input.hour, input.date ?? new Date());
}

// ─── Favoris ─────────────────────────────────────────────────────────────────

export interface FavoritesSentenceInput {
  firstName: string | null;
  hour: number;
  total: number; // annonces enregistrées
  soon: number; // encore ouvertes et se terminant dans les 7 jours
  closed: number; // clôturées, annulées ou attribuées
  nearestDays: number | null; // jours avant la première échéance à venir (0 = aujourd'hui)
  date?: Date;
}

export function favoritesVariants(input: Pick<FavoritesSentenceInput, "total" | "soon" | "closed" | "nearestDays" | "hour">): string[] {
  const { total, soon, closed, nearestDays, hour } = input;

  if (total === 0) {
    return [
      "Tu n'as encore rien enregistré.",
      "Enregistre une annonce avec le marque-page pour la retrouver ici.",
      "Ta liste est vide pour l'instant : le marque-page sous chaque annonce t'aide à la remplir.",
      "Rien à suivre ici pour le moment. Enregistre les annonces qui t'intéressent.",
      "Commence par enregistrer une annonce : elle t'attendra ici.",
      "Les annonces que tu enregistres apparaissent ici, avec leur échéance.",
      "Ta liste de suivi est prête : il ne manque que tes annonces.",
      "Garde ici les annonces à traiter : un clic sur le marque-page suffit.",
      "Pas encore de favori. Le marque-page d'une annonce l'ajoute à cette liste.",
      "Une liste bien tenue commence par une première annonce enregistrée.",
    ];
  }

  const one = soon === 1;
  const favS = one ? "Un de tes favoris" : `${soon} de tes favoris`; // début de phrase
  const favM = one ? "un de tes favoris" : `${soon} de tes favoris`; // milieu de phrase
  const verb = plural(soon, "se termine", "se terminent");
  const when = nearestDays === null ? "" : whenLabel(nearestDays);
  const first = one ? "l'échéance tombe" : "la première échéance tombe";
  const First = cap(first);
  const closedFav = closed === 1 ? "Un de tes favoris est clôturé" : `${closed} de tes favoris sont clôturés`;
  const saved = `${total} ${plural(total, "annonce enregistrée", "annonces enregistrées")}`;

  if (soon > 0 && nearestDays !== null && nearestDays <= 3) {
    const common = [
      `Ne tarde pas : ${favM} ${verb} dans les 7 jours, ${first} ${when}.`,
      `${favS} ${verb} bientôt : ${first} ${when}.`,
      `À surveiller : ${favM} ${verb} dans les 7 jours, ${first} ${when}.`,
      `Garde un œil sur ton agenda : ${favM} ${verb} dans les 7 jours, ${first} ${when}.`,
      `Petit rappel : ${favM} ${verb} dans les 7 jours. ${First} ${when}.`,
      `Ta liste de suivi te rappelle à l'ordre : ${favM} ${verb} dans les 7 jours. ${First} ${when}.`,
      `${First} ${when}. ${favS} ${verb} dans les 7 jours : ${plural(soon, "ouvre-le", "ouvre-les")} avant qu'il soit trop tard.`,
      `Les échéances se rapprochent : ${favM} ${verb} dans les 7 jours, ${first} ${when}.`,
    ];
    if (nearestDays <= 0) {
      return [
        ...common,
        one ? "Ça se joue aujourd'hui : un de tes favoris ferme ses portes." : `Ça se joue aujourd'hui : l'un de tes favoris ferme, et ${soon - 1} ${plural(soon - 1, "autre suit", "autres suivent")} dans les 7 jours.`,
        `Dernier jour pour ${one ? "un de tes favoris" : "l'un de tes favoris"} : c'est le moment de t'y mettre.`,
        `Aujourd'hui, c'est la clôture ${one ? "d'un de tes favoris" : "de l'un de tes favoris"}.`,
      ];
    }
    if (nearestDays === 1) {
      return [
        ...common,
        `Demain, ${one ? "un de tes favoris ferme" : "l'un de tes favoris ferme"} ses portes.`,
        `Demain, c'est la clôture ${one ? "d'un de tes favoris" : "de l'un de tes favoris"}.`,
      ];
    }
    return [
      ...common,
      `Plus que ${nearestDays} jours avant la première clôture de ta liste.`,
      `Encore ${nearestDays} jours pour ${one ? "traiter ton favori" : "traiter le premier de tes favoris"}.`,
    ];
  }

  if (soon > 0) {
    return [
      `Tu as encore de la marge : ${favM} ${verb} dans les 7 jours, ${first} ${when}.`,
      `${favS} ${verb} dans les 7 jours : ${first} ${when}.`,
      `Rien d'urgent : ${first} ${when}, ${favM} ${verb} dans les 7 jours.`,
      `${saved}, dont ${one ? "un" : soon} ${verb} dans les 7 jours.`,
      `Pense à planifier : ${favM} ${verb} dans les 7 jours.`,
      `Ta liste avance bien : ${first} ${when}.`,
      `Le temps de préparer ton dossier : ${first} ${when}.`,
      `${First} ${when}, sans urgence. ${cap(saved)} au total.`,
    ];
  }

  if (closed > 0) {
    return [
      `${closedFav} : tu peux ${closed > 1 ? "les retirer" : "le retirer"} de ta liste quand tu veux.`,
      total > closed ? `${closedFav}. Aucune échéance dans les 7 jours pour les autres.` : `${closedFav}. Rien d'autre à suivre pour l'instant.`,
      `Aucune échéance dans les 7 jours. ${closedFav}.`,
      `${saved}, dont ${closed} ${plural(closed, "clôturée", "clôturées")}. Rien d'urgent.`,
      `Ta liste est calme : ${closedFav.toLowerCase()}.`,
      `Fais un peu de ménage : ${closedFav.toLowerCase()}.`,
      `Rien ne presse : aucune échéance à venir, et ${closedFav.toLowerCase()}.`,
      `${cap(saved)} : les clôturées restent visibles en bas de liste.`,
    ];
  }

  return [
    `${cap(saved)}, aucune échéance dans les 7 jours.`,
    `Ta liste de suivi est à jour : ${saved}, rien d'urgent.`,
    `Rien ne presse : ${saved}, aucune échéance proche.`,
    `Pas d'échéance dans les 7 jours. ${cap(saved)}.`,
    `Tout est calme : ${saved}.`,
    `Tu peux souffler : aucune échéance dans les 7 jours.`,
    `${cap(saved)}, et aucune clôture à l'horizon.`,
    `Ta liste avance tranquillement : ${saved}.`,
    `Aucune urgence dans ta liste : ${saved}.`,
    `Bonne nouvelle : rien ne se termine dans les 7 jours.`,
    ...CALM_FAVORITES[daySlot(hour)],
  ];
}

export function buildFavoritesSentence(input: FavoritesSentenceInput): string {
  return pick(favoritesVariants(input), input.firstName, input.hour, input.date ?? new Date());
}

// ─── AOM Awards ──────────────────────────────────────────────────────────────

export interface AwardsSentenceInput {
  firstName: string | null;
  hour: number;
  total: number; // marchés attribués (après filtre éventuel de secteur/recherche)
  last30: number; // marchés attribués dans les 30 derniers jours
  provisional: number; // dont attribution encore provisoire
  date?: Date;
}

export function awardsVariants(input: Pick<AwardsSentenceInput, "total" | "last30" | "provisional" | "hour">): string[] {
  const { total, last30, provisional, hour } = input;
  const totalNb = `${total} ${plural(total, "marché attribué", "marchés attribués")}`;
  const last30Nb = last30 === 1 ? "un marché" : `${last30} marchés`;
  const provNb = provisional === 1 ? "une attribution provisoire" : `${provisional} attributions provisoires`;

  if (total === 0) {
    return [
      "Aucune attribution à afficher pour l'instant.",
      "Rien à afficher avec ces filtres : essaie d'en retirer un.",
      "Aucun marché attribué ne correspond à ta recherche.",
    ];
  }

  if (last30 > 0) {
    return [
      `${cap(last30Nb)} ${plural(last30, "a été attribué", "ont été attribués")} ces 30 derniers jours, sur ${totalNb} au total.`,
      `Du mouvement ces 30 derniers jours : ${last30Nb} ${plural(last30, "attribué", "attribués")}.`,
      `${cap(totalNb)}, dont ${last30Nb} ces 30 derniers jours.`,
      `Ces 30 derniers jours : ${last30Nb} ${plural(last30, "nouvelle attribution", "nouvelles attributions")}.`,
      `${cap(last30Nb)} ${plural(last30, "vient", "viennent")} d'être attribué${plural(last30, "", "s")} ces 30 derniers jours.`,
      `À voir sur les 30 derniers jours : ${last30Nb} ${plural(last30, "attribution", "attributions")}.`,
      `${cap(totalNb)} répertoriés, ${last30Nb} tout frais sur les 30 derniers jours.`,
    ];
  }

  if (provisional > 0) {
    return [
      `${cap(totalNb)}, dont ${provNb} pas encore définitive${plural(provisional, "", "s")}.`,
      `Rien de nouveau ces 30 derniers jours, mais ${provNb} ${plural(provisional, "reste", "restent")} à suivre.`,
      `${cap(totalNb)} au total ; ${provNb} ${plural(provisional, "attend", "attendent")} confirmation.`,
      `Calme ces 30 derniers jours. ${cap(provNb)} ${plural(provisional, "est", "sont")} encore en cours.`,
      `${cap(totalNb)}, avec ${provNb} à surveiller.`,
    ];
  }

  return [
    `${cap(totalNb)} répertoriés sur AOMakity.`,
    `Rien de nouveau ces 30 derniers jours. ${cap(totalNb)} au total.`,
    `${cap(totalNb)} à parcourir, pour connaître les prix pratiqués.`,
    `Calme ces 30 derniers jours, mais ${totalNb} déjà répertoriés.`,
    `${cap(totalNb)} : de quoi comparer les prix de la concurrence.`,
    ...CALM_AWARDS[daySlot(hour)],
  ];
}

export function buildAwardsSentence(input: AwardsSentenceInput): string {
  return pick(awardsVariants(input), input.firstName, input.hour, input.date ?? new Date());
}

// ─── AOM Projets ─────────────────────────────────────────────────────────────

export interface ProjectsSentenceInput {
  firstName: string | null;
  hour: number;
  total: number; // projets (après filtre éventuel de secteur/organisme/recherche)
  upcoming: number; // pas encore démarrés
  ongoing: number; // déjà démarrés (ou date de début inconnue)
  date?: Date;
}

export function projectsVariants(input: Pick<ProjectsSentenceInput, "total" | "upcoming" | "ongoing" | "hour">): string[] {
  const { total, upcoming, ongoing, hour } = input;
  const totalNb = `${total} ${plural(total, "projet", "projets")}`;
  const upcomingNb = upcoming === 1 ? "un projet" : `${upcoming} projets`;
  const ongoingNb = ongoing === 1 ? "un projet" : `${ongoing} projets`;

  if (total === 0) {
    return [
      "Aucun projet à afficher pour l'instant.",
      "Rien à afficher avec ces filtres : essaie d'en retirer un.",
      "Aucun projet ne correspond à ta recherche.",
    ];
  }

  if (upcoming > 0) {
    return [
      `${cap(upcomingNb)} ${plural(upcoming, "n'a pas encore démarré", "n'ont pas encore démarré")}, sur ${totalNb} au total.`,
      `À surveiller : ${upcomingNb} à venir, dont les premiers marchés devraient bientôt sortir.`,
      `${cap(totalNb)} répertoriés, dont ${upcomingNb} pas encore lancé${plural(upcoming, "", "s")}.`,
      `${cap(upcomingNb)} ${plural(upcoming, "arrive", "arrivent")} prochainement : prépare-toi.`,
      `${cap(totalNb)} au total, ${upcomingNb} à venir.`,
    ];
  }

  return [
    `${cap(ongoingNb)} déjà en cours, sur ${totalNb} au total.`,
    `${cap(totalNb)} répertoriés sur AOMakity.`,
    `${cap(totalNb)} à parcourir, pour anticiper les prochains marchés.`,
    `Rien de nouveau à venir pour l'instant, mais ${totalNb} déjà en cours.`,
    `${cap(totalNb)} : de quoi savoir qui finance quoi en Guinée.`,
    ...CALM_PROJECTS[daySlot(hour)],
  ];
}

export function buildProjectsSentence(input: ProjectsSentenceInput): string {
  return pick(projectsVariants(input), input.firstName, input.hour, input.date ?? new Date());
}

// ─── AOM Radar ───────────────────────────────────────────────────────────────

const CALM_RADAR: Record<DaySlot, string[]> = {
  "tot-matin": ["Un café, et un tour de ce que les organismes prévoient de lancer ?", "Commence la journée en repérant les marchés à venir."],
  matinee: ["Bon moment pour voir ce qui se prépare côté marchés publics.", "Prends quelques minutes pour repérer les prochains appels d'offres."],
  midi: ["Une pause, et un coup d'œil aux marchés prévus ?", "Profite de ta pause pour anticiper les prochains marchés."],
  "fin-apres-midi": ["Avant de finir la journée, repère les marchés qui vont sortir bientôt.", "Un dernier tour des marchés prévus avant de partir ?"],
  soiree: ["Le calme du soir est idéal pour anticiper les prochains marchés.", "Un dernier coup d'œil aux marchés prévus avant de te reposer ?"],
};

export interface RadarSentenceInput {
  firstName: string | null;
  hour: number;
  total: number; // marchés prévus crédibles : avec une date de dépôt connue (09/10/2026), ni dépassée ni trop proche par défaut
  date?: Date;
}

// « dated » retiré (09/10/2026, décision de Kevin : les marchés sans date de dépôt connue ne sont plus affichés du
// tout) — total ne compte plus que des marchés déjà datés, donc plus de distinction « dont X sont datés » à faire.
export function radarVariants(input: Pick<RadarSentenceInput, "total" | "hour">): string[] {
  const { total, hour } = input;
  const totalNb = `${total} ${plural(total, "marché prévu", "marchés prévus")}`;

  if (total === 0) {
    return [
      "Aucun marché prévu à afficher pour l'instant.",
      "Rien à afficher avec ces filtres : essaie d'en retirer un.",
      "Aucun marché prévu ne correspond à ta recherche.",
    ];
  }

  return [
    `${cap(totalNb)} avec une date de dépôt déjà connue, à surveiller.`,
    `${cap(totalNb)} répertoriés sur AOMakity, prêts à anticiper.`,
    `${cap(totalNb)} à parcourir, pour anticiper les prochains appels d'offres.`,
    `${cap(totalNb)} : de quoi te préparer avant que les AO ne sortent.`,
    ...CALM_RADAR[daySlot(hour)],
  ];
}

export function buildRadarSentence(input: RadarSentenceInput): string {
  return pick(radarVariants(input), input.firstName, input.hour, input.date ?? new Date());
}

// ─── Admin : Utilisateurs (10/10/2026, demande de Kevin : « applique cette architecture » aux onglets admin,
// en commençant par celui-là) ──────────────────────────────────────────────────────────────────────────────

const CALM_USERS: Record<DaySlot, string[]> = {
  "tot-matin": ["Un café, et un coup d'œil sur les comptes ?", "Commence la journée en voyant qui s'est inscrit."],
  matinee: ["Bon moment pour voir où en sont les comptes.", "Prends quelques minutes pour parcourir les utilisateurs."],
  midi: ["Une pause, et un tour des comptes ?", "Profite de ta pause pour voir qui s'est abonné."],
  "fin-apres-midi": ["Avant de finir la journée, un œil sur les comptes ?", "Un dernier tour des utilisateurs avant de partir ?"],
  soiree: ["Le calme du soir est idéal pour relire les comptes.", "Un dernier coup d'œil aux utilisateurs avant de te reposer ?"],
};

export interface AdminUsersSentenceInput {
  firstName: string | null;
  hour: number;
  total: number;
  payants: number; // plan Pro ou Entreprise
  nonVerifies: number; // email_verified = 0
  date?: Date;
}

export function adminUsersVariants(input: Pick<AdminUsersSentenceInput, "total" | "payants" | "nonVerifies" | "hour">): string[] {
  const { total, payants, nonVerifies, hour } = input;
  const totalNb = `${total} ${plural(total, "utilisateur", "utilisateurs")}`;
  const payantsNb = payants === 1 ? "un compte payant" : `${payants} comptes payants`;
  const nonVerifiesNb = nonVerifies === 1 ? "un compte" : `${nonVerifies} comptes`;

  if (total === 0) {
    return ["Aucun utilisateur pour l'instant."];
  }

  if (payants > 0) {
    return [
      `${cap(totalNb)} au total, dont ${payantsNb}.`,
      `${cap(payantsNb)} sur ${totalNb} en tout.`,
      `${cap(totalNb)} inscrits, ${payantsNb} parmi eux.`,
    ];
  }

  if (nonVerifies > 0) {
    return [
      `${cap(totalNb)} au total, dont ${nonVerifiesNb} sans email vérifié.`,
      `${cap(totalNb)} inscrits ; ${nonVerifiesNb} n'${plural(nonVerifies, "a", "ont")} pas encore confirmé son email.`,
    ];
  }

  return [`${cap(totalNb)} au total sur AOMakity.`, ...CALM_USERS[daySlot(hour)]];
}

export function buildAdminUsersSentence(input: AdminUsersSentenceInput): string {
  return pick(adminUsersVariants(input), input.firstName, input.hour, input.date ?? new Date());
}

// « AO suivis », partie Candidatures (02/01/2027) : ce qu'il reste à faire passe avant le reste.
export function buildApplicationsSentence({ drafts, submitted, opened, draftDays }: { drafts: number; submitted: number; opened: number; draftDays: number | null }): string {
  if (drafts > 0) {
    const what = drafts === 1 ? "Il te reste un dossier à terminer" : `Il te reste ${drafts} dossiers à terminer`;
    return draftDays === null ? `${what}.` : `${what} : ${drafts === 1 ? "la date limite tombe" : "la première date limite tombe"} ${whenLabel(draftDays)}.`;
  }
  if (submitted > 0) return `Rien à compléter : ${submitted === 1 ? "ta candidature est déposée" : `tes ${submitted} candidatures sont déposées`}.`;
  if (opened > 0) return opened === 1 ? "L'émetteur peut lire ton dossier. Rien à faire de ton côté." : "Les émetteurs peuvent lire tes dossiers. Rien à faire de ton côté.";
  return "Tes candidatures sur AOMakity s'afficheront ici, étape par étape.";
}
