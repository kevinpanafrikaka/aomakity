import Nav from "../components/Nav";
import Hero from "../components/Hero";
import AboutUs from "../components/AboutUs";
import HowItWorks from "../components/HowItWorks";
import Regions from "../components/Regions";
import Sectors from "../components/Sectors";
import Sources from "../components/Sources";
import Pricing from "../components/Pricing";
import FinalCta from "../components/FinalCta";
import Footer from "../components/Footer";
import Reveal from "../components/Reveal";

// Écran de présentation complet — ordre validé avec Kevin le 27/09/2026 (parcours de
// conversion : accroche > crédibilité > mécanisme > preuves > fiabilité > offre). Fonds en
// vert foncé (--color-darker) sur Comment ça marche / Secteurs / Tarifs / Footer ; le reste
// reste clair — remplace l'alternance stricte précédente.
export default function LandingPage() {
  return (
    <div className="landing-page min-h-screen bg-white">
      <Nav />
      <Hero />
      <Reveal>
        <AboutUs />
      </Reveal>
      <Reveal>
        <HowItWorks />
      </Reveal>
      <Reveal>
        <Regions />
      </Reveal>
      <Sectors />
      <Reveal>
        <Sources />
      </Reveal>
      <Reveal>
        <Pricing />
      </Reveal>
      <Reveal>
        <FinalCta />
      </Reveal>
      <Footer />
    </div>
  );
}
