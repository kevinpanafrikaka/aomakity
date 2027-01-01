// Message d'accueil de la carte du haut de /app. Pas d'IA : des messages écrits d'avance, rangés en 5 moments de la
// journée, avec au moins 10 salutations et 10 phrases d'ambiance par moment. La variante change chaque jour (graine =
// date + prénom) mais reste la même pendant toute la journée, pour que la page ne « clignote » pas d'une visite à
// l'autre. Ton : tutoiement, sobre, professionnel. `{name}` est remplacé par le prénom, ou retiré s'il est inconnu.
//
// Règle d'affichage : une échéance proche (≤ 3 jours) prend la place de la phrase d'ambiance, car c'est l'information
// utile ; sinon on montre la phrase d'ambiance du moment.
export type DaySlot = "tot-matin" | "matinee" | "midi" | "fin-apres-midi" | "soiree";

interface SlotMessages {
  salutations: string[];
  ambiance: string[];
}

export const MESSAGES: Record<DaySlot, SlotMessages> = {
  // 5h – 9h
  "tot-matin": {
    salutations: [
      "Bonjour {name}",
      "Bon matin {name}",
      "Bien le bonjour, {name}",
      "Belle matinée à toi, {name}",
      "Déjà debout, {name} ?",
      "Bonne journée, {name}",
      "Content de te retrouver, {name}",
      "Une nouvelle journée commence, {name}",
      "Salut {name}",
      "Heureux de te voir, {name}",
      "Belle journée qui s'annonce, {name}",
      "Bienvenue, {name}",
    ],
    ambiance: [
      "Une bonne journée commence par un bon appel d'offres.",
      "Prends une minute pour voir ce qui est arrivé depuis hier soir.",
      "Les opportunités du jour t'attendent déjà.",
      "Commence la journée avec une longueur d'avance.",
      "Un café, et un coup d'œil sur les nouveautés ?",
      "Les nouvelles annonces sont déjà en ligne.",
      "Le bon appel d'offres se repère de bon matin.",
      "Une journée bien organisée commence par la veille.",
      "Vois ce qui a été publié depuis hier soir.",
      "Prends de l'avance dès ce matin.",
      "Le marché ne s'arrête jamais, et toi tu es déjà là.",
      "Bonne énergie pour cette journée !",
    ],
  },
  // 9h – 12h
  matinee: {
    salutations: [
      "Bonjour {name}",
      "Belle matinée, {name}",
      "Bonne matinée, {name}",
      "Heureux de te retrouver, {name}",
      "Bienvenue, {name}",
      "Bonjour {name}, prêt pour la journée ?",
      "Content de te voir, {name}",
      "Salut {name}",
      "Bonne journée à toi, {name}",
      "Toujours au rendez-vous, {name}",
      "Ravi de te revoir, {name}",
      "Une matinée productive t'attend, {name}",
    ],
    ambiance: [
      "C'est le bon moment pour repérer ce qui te concerne.",
      "Fais ton tri pendant que la matinée est devant toi.",
      "Les annonces du jour sont à portée de clic.",
      "Prends le temps de lire les détails : c'est là que tout se joue.",
      "Une matinée bien utilisée, c'est un dossier bien préparé.",
      "Regarde ce qui correspond à ton activité.",
      "Garde un œil sur les dates limites.",
      "Chaque annonce lue est une chance de plus.",
      "Enregistre les annonces qui t'intéressent pour y revenir.",
      "Un bon dossier commence par la bonne information.",
      "Reste concentré : les meilleures offres se préparent tôt.",
      "Voici de quoi nourrir tes projets.",
    ],
  },
  // 12h – 15h
  midi: {
    salutations: [
      "Bon après-midi, {name}",
      "Bonne pause, {name}",
      "Bon appétit, {name}",
      "Salut {name}",
      "Bonjour {name}",
      "Content de te voir, {name}",
      "Heureux de te retrouver, {name}",
      "Petite pause, {name} ?",
      "L'après-midi commence, {name}",
      "Bienvenue, {name}",
      "Ravi de te revoir, {name}",
      "Bonne reprise, {name}",
    ],
    ambiance: [
      "Une pause, et un coup d'œil sur les nouveautés ?",
      "Profite de ta pause pour voir ce qui est arrivé.",
      "Le temps d'un café, jette un œil à tes opportunités.",
      "Midi passé : les annonces de la matinée sont en ligne.",
      "Quelques minutes suffisent pour rester à jour.",
      "Rien de tel qu'une pause pour repérer une bonne opportunité.",
      "L'après-midi est encore long : de quoi préparer un dossier.",
      "Fais le point sur les dates limites des 7 prochains jours.",
      "Un petit tour d'horizon avant de reprendre le travail.",
      "Reprends en douceur avec ce qui vient d'être publié.",
      "Les bonnes opportunités n'attendent pas la fin de la pause.",
      "Garde le rythme, tu es sur la bonne voie.",
    ],
  },
  // 15h – 19h
  "fin-apres-midi": {
    salutations: [
      "Bon après-midi, {name}",
      "Bonne fin de journée, {name}",
      "Bonne fin d'après-midi, {name}",
      "Bonjour {name}",
      "Content de te voir, {name}",
      "Salut {name}",
      "Heureux de te retrouver, {name}",
      "Toujours là, {name} ?",
      "La journée avance, {name}",
      "Bienvenue, {name}",
      "Ravi de te revoir, {name}",
      "Encore un peu de temps, {name}",
    ],
    ambiance: [
      "Il te reste du temps avant la fin de la journée.",
      "Un dernier tour d'horizon avant de terminer ?",
      "Fais le point sur ce qui est arrivé aujourd'hui.",
      "Avant de partir, note les échéances à venir.",
      "Bien finir la journée, c'est bien préparer demain.",
      "Enregistre les annonces à traiter demain.",
      "Les nouveautés de la journée sont là.",
      "Il n'est pas trop tard pour repérer une bonne opportunité.",
      "Quelques minutes maintenant, et demain sera plus léger.",
      "Regarde ce qui se termine bientôt avant de fermer le bureau.",
      "Une bonne fin de journée passe par un bon suivi.",
      "La journée n'est pas finie : les annonces continuent d'arriver.",
    ],
  },
  // 19h – 5h
  soiree: {
    salutations: [
      "Bonsoir {name}",
      "Bonne soirée, {name}",
      "Bienvenue, {name}",
      "Content de te retrouver, {name}",
      "Bonsoir {name}, encore debout ?",
      "Belle soirée à toi, {name}",
      "Heureux de te voir, {name}",
      "Bon retour, {name}",
      "Toujours au travail, {name} ?",
      "La soirée est calme, {name}",
      "Ravi de te revoir, {name}",
      "Salut {name}",
    ],
    ambiance: [
      "Prends le temps de préparer ta journée de demain.",
      "Le calme du soir est idéal pour lire les annonces en détail.",
      "Un dernier coup d'œil avant de te reposer ?",
      "Repère ce qui mérite ton attention demain matin.",
      "Enregistre tes favoris et repose-toi bien.",
      "Les annonces de la journée sont toutes là.",
      "Rien ne presse : prends ton temps.",
      "Une soirée bien utilisée fait gagner du temps demain.",
      "Fais le point tranquillement, sans interruption.",
      "Les opportunités continuent d'arriver, même quand tu te reposes.",
      "Bonne soirée, et bonne préparation !",
      "Regarde les échéances des 7 prochains jours avant de conclure ta journée.",
    ],
  },
};

export function daySlot(hour: number): DaySlot {
  if (hour >= 5 && hour < 9) return "tot-matin";
  if (hour >= 9 && hour < 12) return "matinee";
  if (hour >= 12 && hour < 15) return "midi";
  if (hour >= 15 && hour < 19) return "fin-apres-midi";
  return "soiree";
}

export interface GreetingInput {
  firstName: string | null;
  hour: number; // heure locale, 0–23
  forYou: number; // AO correspondant au profil
  allTenders?: boolean; // forfait gratuit : les chiffres portent sur tous les AO, on ne parle donc pas du profil
  soon: number; // dont ceux qui se terminent dans les 7 jours
  nearestDays: number | null; // jours avant l'échéance la plus proche (0 = aujourd'hui)
  date?: Date;
}

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

function whenLabel(days: number): string {
  return days <= 0 ? "aujourd'hui" : days === 1 ? "demain" : `dans ${days} jours`;
}

// Insère le prénom, ou retire proprement l'emplacement s'il est inconnu (« Bonjour {name} » → « Bonjour »).
export function withName(template: string, name: string | null): string {
  if (name) return template.replaceAll("{name}", name);
  return template.replace(/,?\s*\{name\}/g, "").replace(/\s+\?/g, " ?").replace(/\s{2,}/g, " ").trim();
}

// Phrases d'accueil quand une échéance approche (30/09/2026). `soon` = échéances dans les 7 jours, `nearest` = jours avant la première.
function urgentSentences(soon: number, nearest: number): string[] {
  const one = soon === 1;
  const when = whenLabel(nearest); // « aujourd'hui », « demain », « dans 2 jours » : toujours utilisé après un verbe (« tombe demain »)
  const nb = `${soon} ${plural(soon, "appel d'offres", "appels d'offres")}`;
  const echeances = `${soon} ${plural(soon, "échéance", "échéances")}`;
  const weekTail = one ? "" : ` (${soon} dans les 7 jours)`;
  const others = soon - 1;

  const common = [
    one ? `${nb} se termine ${when}.` : `${nb} se terminent dans les 7 jours, dont un ${when}.`,
    `Ne tarde pas : ${echeances} dans les 7 jours, ${one ? `elle tombe ${when}` : `dont une ${when}`}.`,
    one ? `Dans les 7 jours, ${nb} arrive à échéance : ${when}.` : `Dans les 7 jours, ${nb} arrivent à échéance. Le plus urgent : ${when}.`,
    `À surveiller : ${echeances} d'ici 7 jours, ${one ? "elle tombe" : "la première tombe"} ${when}.`,
    `${nb} à ne pas laisser passer dans les 7 jours. ${one ? "Il ferme" : "Le premier ferme"} ${when}.`,
    `Garde un œil sur ton agenda : ${echeances} dans les 7 jours, ${one ? "elle tombe" : "la plus proche tombe"} ${when}.`,
    one ? `Une échéance se rapproche : elle tombe ${when}.` : `Les échéances se rapprochent : ${echeances} dans les 7 jours, et la première tombe ${when}.`,
    `Petit rappel : ${nb} ${plural(soon, "se termine", "se terminent")} dans les 7 jours, ${one ? "il ferme" : "le prochain ferme"} ${when}.`,
  ];
  if (nearest <= 0) {
    return [
      ...common,
      one ? `Un appel d'offres de ton profil se termine aujourd'hui : c'est le moment d'y jeter un œil.` : `Au moins un appel d'offres de ton profil se termine aujourd'hui${weekTail} : c'est le moment d'y jeter un œil.`,
      `Dernier jour pour un appel d'offres de ton profil${weekTail}.`,
      `Ça se joue aujourd'hui : une échéance tombe${one ? "" : `, et ${others} autre${others > 1 ? "s" : ""} ${plural(others, "suit", "suivent")} dans les 7 jours`}.`,
    ];
  }
  if (nearest === 1) {
    return [
      ...common,
      `Demain, c'est la clôture d'un appel d'offres de ton profil${weekTail}.`,
      `Demain, un appel d'offres de ton profil ferme ses portes${weekTail}.`,
    ];
  }
  return [
    ...common,
    `Plus que ${nearest} jours avant la première clôture${weekTail}.`,
    `Tu as encore un peu de marge : ${one ? "l'échéance tombe" : "la première échéance tombe"} ${when}${one ? "" : `, ${others} autre${others > 1 ? "s" : ""} ${plural(others, "suit", "suivent")}`}.`,
  ];
}

export function buildGreeting(input: GreetingInput): { title: string; sentence: string } {
  const date = input.date ?? new Date();
  const dayNumber = Math.floor(date.getTime() / 86_400_000);
  const seed = dayNumber + (input.firstName?.charCodeAt(0) ?? 0);
  const slot = MESSAGES[daySlot(input.hour)];

  // Deux indices différents pour que salutation et phrase ne tournent pas au même rythme.
  const title = withName(slot.salutations[seed % slot.salutations.length] as string, input.firstName);
  const ambiance = slot.ambiance[(seed * 7 + 3) % slot.ambiance.length] as string;

  const { forYou, soon, nearestDays } = input;

  if (forYou === 0 && !input.allTenders) {
    return { title, sentence: "Aucun appel d'offres ne correspond encore à ton profil. Élargis tes secteurs ou tes régions pour en voir davantage." };
  }

  // Échéance proche : l'information utile passe avant l'ambiance. Les tournures dépendent du nombre d'échéances des 7 jours et
  // de la proximité de la première (aujourd'hui, demain, dans 2-3 jours) ; le choix change selon le jour ET le moment de la journée.
  if (soon > 0 && nearestDays !== null && nearestDays <= 3) {
    const variants = urgentSentences(soon, nearestDays);
    const slotIndex = ["tot-matin", "matinee", "midi", "fin-apres-midi", "soiree"].indexOf(daySlot(input.hour));
    const sentence = variants[(seed + slotIndex * 3) % variants.length] as string;
    return { title, sentence: input.allTenders ? sentence.replace(" de ton profil", "") : sentence };
  }

  return { title, sentence: ambiance };
}
