import { origin } from './geo/config.js';

export const presets = { Sunrise: 6.6, Day: 12, Night: 22 };
export const isNight = hour => hour < 6 || hour >= 18;

const weatherUrl = new URL('https://api.open-meteo.com/v1/forecast');
weatherUrl.search = new URLSearchParams({
  latitude: origin[1], longitude: origin[0], timezone: 'Asia/Kathmandu',
  current: 'temperature_2m,cloud_cover,weather_code',
});

export async function fetchWeather(signal) {
  const response = await fetch(weatherUrl, { signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]) });
  if (!response.ok) throw new Error('Weather request failed');
  const { current } = await response.json();
  if (!Number.isFinite(current?.temperature_2m)) throw new Error('Weather data is incomplete');
  return current;
}

export function condition(code) {
  if (code === 0) return 'Clear';
  if (code <= 3) return 'Cloudy';
  if (code <= 48) return 'Fog';
  if (code >= 95) return 'Thunderstorms';
  if (code >= 71 && code <= 77 || code >= 85 && code <= 86) return 'Snow';
  return 'Rain';
}
