import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, LocateFixed, Sun } from 'lucide-react';
import type { WeatherSnapshot } from '@stylesage/shared';

function Icon({ code, className }: { code: number; className: string }) {
  if (code === 0 || code === 1) return <Sun className={className} />;
  if (code === 2) return <CloudSun className={className} />;
  if (code === 45 || code === 48) return <CloudFog className={className} />;
  if (code >= 95) return <CloudLightning className={className} />;
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return <CloudSnow className={className} />;
  if (code >= 51) return <CloudRain className={className} />;
  return <Cloud className={className} />;
}

export function WeatherCard({ weather, note, onLocate, locating }: {
  weather: WeatherSnapshot | null | undefined; note?: string; onLocate?: () => void; locating?: boolean;
}) {
  if (!weather) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 p-3.5 text-sm">
        <p className="text-muted">{note ?? 'Weather unknown, picks assume mild weather.'}</p>
        {onLocate && (
          <button type="button" className="btn-ghost shrink-0 py-2" onClick={onLocate} disabled={locating}>
            <LocateFixed className="size-4" /> {locating ? 'Locating…' : 'Use my location'}
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-br from-sky-50 to-amber-50 p-3.5 dark:from-sky-500/10 dark:to-amber-500/10">
      <Icon code={weather.code} className="size-9 shrink-0 text-amber-500 dark:text-amber-300" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {Math.round(weather.tempC)}°C <span className="font-normal text-muted">feels {Math.round(weather.feelsLikeC)}°</span> · {weather.condition}
        </p>
        <p className="truncate text-xs text-muted">
          {Math.round(weather.minC)}° / {Math.round(weather.maxC)}° · {weather.precipProb}% rain · wind {weather.windKmh} km/h
          {weather.location ? ` · ${weather.location}` : ''}
        </p>
      </div>
      <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="self-end text-[10px] text-muted hover:underline">
        Open-Meteo
      </a>
    </div>
  );
}
