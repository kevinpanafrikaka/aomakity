import { CardIcon } from "./CardIcon";

// Icônes d'interaction : planche fournie par Kevin (02/01/2027), dans le même style que les autres. Une image ne change pas de
// couleur au clic : « Enregistrer » a donc deux images (marque-page vide, puis vert avec une coche).
type Props = { className?: string };

export const ViewsIcon = ({ className }: Props) => <CardIcon name="vues" className={`${className ?? ""} scale-125`} />;
export const DownloadsIcon = ({ className }: Props) => <CardIcon name="telecharger" className={className} />;
export const SharesIcon = ({ className }: Props) => <CardIcon name="partager" className={className} />;
export const OpenIcon = ({ className }: Props) => <CardIcon name="ouvrir" className={className} />;
export const SavesIcon = ({ className, saved = false }: Props & { saved?: boolean }) => <CardIcon name={saved ? "enregistre" : "enregistrer"} className={className} />;
