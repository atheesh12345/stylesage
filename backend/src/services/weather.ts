import type { WeatherSnapshot } from '@stylesage/shared';

/** WMO weather interpretation codes (Open-Meteo docs) → short labels. */
const WMO: Record<number, string> = {
  0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers',
  85: 'Snow showers', 86: 'Snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm',
};

interface Entry<T> { at: number; value: T }

/** Tiny bounded TTL cache, so a popular demo doesn't hammer Open-Meteo (and stays well under 512 MB). */
export class TtlCache<T> {
  private map = new Map<string, Entry<T>>();
  constructor(private ttlMs: number, private max = 300, private now = () => Date.now()) {}
  get(key: string): T | undefined {
    const e = this.map.get(key);
    if (!e) return undefined;
    if (this.now() - e.at > this.ttlMs) {
      this.map.delete(key);
      return undefined;
    }
    return e.value;
  }
  set(key: string, value: T): void {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value!);
    this.map.set(key, { at: this.now(), value });
  }
}

export interface WeatherResult {
  weather: WeatherSnapshot;
  /** Local date at the location, YYYY-MM-DD. */
  localDate: string;
}

export class WeatherService {
  private forecasts = new TtlCache<WeatherResult>(30 * 60_000);
  private places = new TtlCache<{ lat: number; lon: number; name: string } | null>(24 * 60 * 60_000);

  constructor(private fetchImpl: typeof fetch = fetch) {}

  private async getJson<T>(url: string): Promise<T> {
    const res = await this.fetchImpl(url, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'StyleSage-demo' } });
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    return (await res.json()) as T;
  }

  async geocode(city: string): Promise<{ lat: number; lon: number; name: string } | null> {
    const key = city.trim().toLowerCase();
    const hit = this.places.get(key);
    if (hit !== undefined) return hit;
    const data = await this.getJson<{ results?: { name: string; latitude: number; longitude: number; country?: string }[] }>(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city.trim())}&count=1&language=en&format=json`,
    );
    const r = data.results?.[0];
    const place = r ? { lat: r.latitude, lon: r.longitude, name: r.country ? `${r.name}, ${r.country}` : r.name } : null;
    this.places.set(key, place);
    return place;
  }

  async forecast(lat: number, lon: number, name?: string): Promise<WeatherResult> {
    // ~1 km grid is plenty for "what should I wear", and keeps the cache hit rate high.
    const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
    const hit = this.forecasts.get(key);
    if (hit) return { ...hit, weather: { ...hit.weather, location: name ?? hit.weather.location } };
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}` +
      '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m' +
      '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1';
    const d = await this.getJson<{
      current: { time: string; temperature_2m: number; apparent_temperature: number; weather_code: number; wind_speed_10m: number };
      daily: { temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: (number | null)[] };
    }>(url);
    const result: WeatherResult = {
      localDate: d.current.time.slice(0, 10),
      weather: {
        tempC: Math.round(d.current.temperature_2m * 10) / 10,
        feelsLikeC: Math.round(d.current.apparent_temperature * 10) / 10,
        minC: d.daily.temperature_2m_min[0] ?? d.current.temperature_2m,
        maxC: d.daily.temperature_2m_max[0] ?? d.current.temperature_2m,
        precipProb: d.daily.precipitation_probability_max[0] ?? 0,
        windKmh: Math.round(d.current.wind_speed_10m),
        code: d.current.weather_code,
        condition: WMO[d.current.weather_code] ?? 'Unknown',
        location: name,
      },
    };
    this.forecasts.set(key, result);
    return result;
  }
}
