import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, LoaderCircle } from "lucide-react";
import ImageUploader from "../components/ImageUploader";
import { fetchMyProfile, type MyProfile } from "../lib/api";

// « Mes photos » : photo de profil et logo de l'entreprise. Ces images s'affichent dans l'espace connecté.
export default function PhotosPage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchMyProfile()
      .then((profile) => {
        if (cancelled) return;
        if (!profile) return navigate("/inscription", { replace: true });
        setMe(profile);
        setAvatar(profile.avatarUrl);
        setLogo(profile.companyLogoUrl);
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <div className="min-h-screen bg-[#f0f3ee]">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <a href="/" className="font-head text-2xl font-bold tracking-tight text-ink">
            AOMakity<span className="text-lime">.</span>
          </a>
          <a href="/app" className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
            Retour au fil
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-5 px-4 pb-24 pt-6">
        <h1 className="font-head text-3xl font-bold text-ink">Mes photos</h1>
        {error && <p role="alert" className="text-ink-soft">Impossible de charger ton profil. Réessaie dans un instant.</p>}
        {!me && !error && (
          <div className="flex justify-center py-20">
            <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
          </div>
        )}
        {me && (
          <>
            <ImageUploader
              target="avatar"
              label="Photo de profil"
              hint="Une photo de toi. Elle apparaît dans ton espace AOMakity. JPEG, PNG ou WebP."
              initial={(me.firstName ?? "?").slice(0, 1).toUpperCase()}
              url={avatar}
              onChange={setAvatar}
            />
            <ImageUploader
              target="logo"
              label="Logo de ton entreprise"
              hint="Le logo de ton entreprise ou de ton organisation. Il est recadré au carré : choisis une image bien centrée."
              initial={<Building2 className="h-10 w-10 text-white/70" aria-hidden="true" />}
              url={logo}
              onChange={setLogo}
            />
          </>
        )}
      </main>
    </div>
  );
}
