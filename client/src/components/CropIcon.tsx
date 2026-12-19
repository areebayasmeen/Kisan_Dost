import { Flower2, Sprout, Wheat, type LucideIcon } from 'lucide-react';
import type { CropId, MandiCropId } from '../types';

const ICONS: Record<CropId, LucideIcon> = {
  cotton: Flower2,
  wheat: Wheat,
  rice: Sprout,
};

export function CropIcon({
  crop,
  size = 20,
  strokeWidth = 1.7,
  className = '',
}: {
  crop: CropId | MandiCropId;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  const baseCrop: CropId = crop === 'basmati' || crop === 'irri' ? 'rice' : crop;
  const Icon = ICONS[baseCrop] ?? Sprout;
  return <Icon size={size} strokeWidth={strokeWidth} className={className} aria-hidden="true" />;
}
