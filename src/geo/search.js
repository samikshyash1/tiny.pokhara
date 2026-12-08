import { landmarkPlaces } from './places.js';

const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

export function searchPlaces(places, query, filter) {
  const normalized = normalize(query);
  const candidates = normalized || filter ? [...landmarkPlaces, ...places] : landmarkPlaces;
  const seen = new Set();
  const matches = [];
  for (const place of candidates) {
    const terms = [place.name, ...(place.aliases ?? [])].map(normalize);
    const score = !normalized || terms.includes(normalized) ? 0
      : terms.some(term => term.startsWith(normalized)) ? 1
        : terms.some(term => term.includes(normalized)) ? 2 : Infinity;
    const key = `${terms[0]}:${place.coordinates.map(value => value.toFixed(3)).join(',')}`;
    if (score === Infinity || filter && !filter.test(place.category) || seen.has(key)) continue;
    seen.add(key);
    matches.push({ place, score });
  }
  return matches.sort((a, b) => a.score - b.score).slice(0, 18).map(({ place }) => place);
}
