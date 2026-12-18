import {
  Bean,
  Carrot,
  CloudLightning,
  Coffee,
  Croissant,
  Droplet,
  Flame,
  Fuel,
  Gem,
  Laugh,
  Leaf,
  Moon,
  Orbit,
  Plane,
  Rocket,
  Ship,
  Timer,
  TrainFront,
  Waves,
  Wheat,
  Wind,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { UiIcon } from "@/components/ui/ui-icon";
import type { FuelIcon } from "@/lib/smiles/fuels";

const ICONS: Record<FuelIcon, LucideIcon> = {
  fuel: Fuel,
  oil: Droplet,
  coffee: Coffee,
  waves: Waves,
  ship: Ship,
  plane: Plane,
  wind: Wind,
  leaf: Leaf,
  train: TrainFront,
  electric: Zap,
  wheat: Wheat,
  moon: Moon,
  carrot: Carrot,
  flame: Flame,
  lightning: CloudLightning,
  rocket: Rocket,
  gem: Gem,
  orbit: Orbit,
  timer: Timer,
  bean: Bean,
  laugh: Laugh,
  croissant: Croissant,
};

export function SmilesFuelIcon({ icon }: { icon: FuelIcon }) {
  return <UiIcon icon={ICONS[icon]} className="mt-0.5 size-3.5 text-foreground/75" />;
}
