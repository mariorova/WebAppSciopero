import { Bus, TrainFront, Plane, Ship, Megaphone, Layers, CarTaxiFront, Route, Container, TramFront } from 'lucide-react';

// Pittogrammi in stile segnaletica di stazione, uno per settore
const ICONS = {
  TPL: Bus,
  Ferroviario: TrainFront,
  Aereo: Plane,
  Marittimo: Ship,
  'Sciopero Generale': Megaphone,
  Plurisettoriale: Layers,
  'Taxi / NCC': CarTaxiFront,
  Strade: Route,
  Merci: Container,
};

export default function SectorIcon({ sector, size = 16 }) {
  const Icon = ICONS[sector] || TramFront;
  return (
    <span className="pictogram" aria-hidden="true">
      <Icon size={size} strokeWidth={2.2} />
    </span>
  );
}
