import type { CropId } from './types';

export const cropVisuals: Record<CropId, { image: string; accent: string; soft: string }> = {
  cotton: { image: '/images/crop-cotton.jpg', accent: '#B87832', soft: '#F4E8D8' },
  wheat: { image: '/images/crop-wheat.jpg', accent: '#B58A1D', soft: '#F8EFD4' },
  rice: { image: '/images/crop-rice.jpg', accent: '#3D8652', soft: '#E3F1E6' },
};

export const cropOrder: CropId[] = ['cotton', 'rice', 'wheat'];
