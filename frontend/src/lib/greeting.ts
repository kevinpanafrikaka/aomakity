// Phrases d'accueil de la carte du haut. Pas d'IA : des gabarits à variantes, avec de vrais chiffres tirés de la base
// (exacts, instantanés, gratuits). La variante change chaque jour (graine = date + prénom) mais reste la même pendant
// la journée, pour que la page ne « clignote » pas d'une visite à l'autre.
export interface GreetingInput {
  firstName: string | null;
  hour: number; // heure locale, 0–23
  forYou: number; // AO correspondant au profil
  soon: number; // dont ceux qui se terminent dans la semaine
  today: number; // publiés aujourd'hui
  nearestDays: number | null; // jours avant l'échéance la plus proche (0 = aujourd'hui)
  date?: Date;
}

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

function whenLabel(days: number): string {
  return days <= 0 ? "aujourd'hui" : days === 1 ? "demain" : `dans ${days} jours`;
}

function pick<T>(options: T[], seed: number): T {
  return options[seed % options.length] as T;
}

export function partOfDay(hour: number): "matin" | "apres-midi" | "soir" {
  return hour < 12 ? "matin" : hour < 18 ? "apres-midi" : "soir";
}

export function buildGreeting(input: GreetingInput): { title: string; sentence: string } {
  const date = input.date ?? new Date();
  const dayNumber = Math.floor(date.getTime() / 86_400_000);
  const seed = dayNumber + (input.firstName?.charCodeAt(0) ?? 0);

  const salutation = input.hour >= 18 || input.hour < 5 ? "Bonsoir" : "Bonjour";
  const title = input.firstName ? `${salutation} ${input.firstName}` : salutation;

  const { forYou, soon, today, nearestDays } = input;

  if (forYou === 0) {
    return { title, sentence: "Aucun appel d'offres ne correspond encore à ton profil. Élargis tes secteurs ou tes régions pour en voir davantage." };
  }

  if (soon > 0 && nearestDays !== null && nearestDays <= 3) {
    const when = whenLabel(nearestDays);
    const s = `${soon} ${plural(soon, "appel d'offres se termine", "appels d'offres se terminent")} cette semaine`;
    return {
      title,
      sentence: pick(
        [
          `${s}, le plus proche ${when}.`,
          `Ne tarde pas : ${soon} ${plural(soon, "échéance", "échéances")} cette semaine, dont une ${when}.`,
          `Cette semaine, ${soon} ${plural(soon, "appel d'offres arrive", "appels d'offres arrivent")} à échéance. Le plus urgent : ${when}.`,
        ],
        seed
      ),
    };
  }

  if (today > 0) {
    const n = `${today} ${plural(today, "nouvelle annonce", "nouvelles annonces")}`;
    return {
      title,
      sentence: pick(
        [
          `${n} ${plural(today, "correspond", "correspondent")} à ton profil aujourd'hui.`,
          `Du nouveau : ${n} publiée${today > 1 ? "s" : ""} aujourd'hui pour toi.`,
          `${today} ${plural(today, "nouveauté t'attend", "nouveautés t'attendent")} aujourd'hui.`,
        ],
        seed
      ),
    };
  }

  if (soon > 0) {
    return {
      title,
      sentence: pick(
        [
          `${soon} ${plural(soon, "appel d'offres se termine", "appels d'offres se terminent")} cette semaine.`,
          `Pense à ${soon > 1 ? `tes ${soon} échéances` : "ton échéance"} de la semaine.`,
        ],
        seed
      ),
    };
  }

  return {
    title,
    sentence: pick(
      [
        `${forYou} ${plural(forYou, "appel d'offres correspond", "appels d'offres correspondent")} à ton profil.`,
        `Voici les ${forYou} ${plural(forYou, "appel d'offres", "appels d'offres")} qui te concernent.`,
        `${forYou} ${plural(forYou, "opportunité t'attend", "opportunités t'attendent")} sur AOMakity.`,
      ],
      seed
    ),
  };
}
