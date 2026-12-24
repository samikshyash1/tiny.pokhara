import { origin } from './geo/config.js';

export const presets = { Sunrise: 6.6, Day: 12, Night: 22 };
export const isNight = hour => hour < 6 || hour >= 18;
// Start-of-trip light, with Nepali labels: the clock in Pokhara now, or a chosen hour.
export const tripTimes = [['Now','अहिले'],['Morning','बिहान',7.4],['Golden hour','साँझपख',16.9],['Dusk','साँझ',18.3]];
export function pokharaHour(date = new Date()) {
  const [h, m] = date.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kathmandu', hour12: false }).split(':').map(Number);
  return h + m / 60;
}

const weatherUrl = new URL('https://api.open-meteo.com/v1/forecast');
weatherUrl.search = new URLSearchParams({
  latitude: origin[1], longitude: origin[0], timezone: 'Asia/Kathmandu',
  current: 'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,precipitation,cloud_cover,weather_code,is_day',
  daily: 'sunrise,sunset,temperature_2m_max,temperature_2m_min', forecast_days: '1',
});

export async function fetchWeather(signal) {
  const response = await fetch(weatherUrl, { signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]) });
  if (!response.ok) throw new Error('Weather request failed');
  const { current, daily } = await response.json();
  if (!Number.isFinite(current?.temperature_2m)) throw new Error('Weather data is incomplete');
  const day = key => daily?.[key]?.[0];
  return { ...current, sunrise: day('sunrise'), sunset: day('sunset'), high: day('temperature_2m_max'), low: day('temperature_2m_min') };
}

export function condition(code) {
  if (code === 0) return 'Clear';
  if (code <= 3) return 'Cloudy';
  if (code <= 48) return 'Fog';
  if (code >= 95) return 'Thunderstorms';
  if (code >= 71 && code <= 77 || code >= 85 && code <= 86) return 'Snow';
  return 'Rain';
}

// How hard it is raining in Pokhara right now, 0 to 1, from the WMO weather code.
export function liveRain(code) {
  if ([65, 67, 82, 95, 96, 99].includes(code)) return 1;
  if ([63, 81].includes(code)) return .7;
  if (code >= 51 && code <= 67 || code >= 80 && code <= 82) return .4;
  return 0;
}

export const nepali = { Clear: 'घमाइलो', Cloudy: 'बादल', Fog: 'कुहिरो', Rain: 'पानी', Snow: 'हिउँ', Thunderstorms: 'चट्याङ' };

export function icon(code, day = true) {
  const kind = condition(code);
  return kind === 'Clear' ? (day ? '☀' : '☾') : kind === 'Cloudy' ? (code === 1 || code === 2 ? (day ? '⛅' : '☁') : '☁')
    : kind === 'Fog' ? '🌫' : kind === 'Thunderstorms' ? '⛈' : kind === 'Snow' ? '❄' : '🌧';
}
