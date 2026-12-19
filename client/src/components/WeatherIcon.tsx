import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudHail,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSun,
  MoonStar,
  Snowflake,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import type { WeatherCondition } from '../types';

const ICONS: Record<WeatherCondition['key'], LucideIcon> = {
  clear: Sun,
  'mostly-clear': CloudSun,
  'partly-cloudy': CloudSun,
  overcast: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  'heavy-rain': CloudRain,
  'freezing-rain': CloudHail,
  snow: Snowflake,
  thunderstorm: CloudLightning,
};

export function WeatherIcon({
  conditionKey,
  isNight = false,
  size = 24,
  strokeWidth = 1.7,
  className = '',
}: {
  conditionKey: WeatherCondition['key'];
  isNight?: boolean;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  let Icon = ICONS[conditionKey] ?? CloudSun;
  if (isNight && (conditionKey === 'clear' || conditionKey === 'mostly-clear')) {
    Icon = conditionKey === 'clear' ? MoonStar : CloudMoon;
  }
  return <Icon size={size} strokeWidth={strokeWidth} className={className} aria-hidden="true" />;
}
