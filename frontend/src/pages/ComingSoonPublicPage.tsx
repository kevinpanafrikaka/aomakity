import { ArrowLeft } from "lucide-react";
import PublicNav from "../components/landing/PublicNav";
import Footer from "../components/Footer";
import { siteHref } from "../lib/urls";

// Page d'attente des pages publiques pas encore construites (À propos, Appels d'offres, Publier un AO, Tarifs) et
// des adresses inconnues (25/12/2026) : l'accueil public les lie déjà ; sans cette page, elles s'affichaient vides.
export default function ComingSoonPublicPage({ title }: { title?: string }) {
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <PublicNav />
      <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col items-start justify-center px-5 py-24 sm:px-6 lg:px-8">
        <h1 className="font-head text-4xl font-bold text-ink">{title ?? "Page introuvable"}</h1>
        <p className="mt-4 max-w-xl text-lg text-ink-soft">
          {title
            ? "Cette page arrive très bientôt. En attendant, retrouve les derniers appels d'offres sur l'accueil."
            : "Cette adresse n'existe pas ou n'existe plus."}
        </p>
        <a href={siteHref("/")} className="mt-8 inline-flex items-center gap-2 rounded-lg bg-ink px-5 py-3 font-semibold text-white">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Retour à l'accueil
        </a>
      </main>
      <Footer />
    </div>
  );
}
