// Nominatim (OpenStreetMap) free geocoding.
// Usage policy: max 1 req/sec, set a descriptive User-Agent (we pass it via headers
// which the browser ignores — that's OK at low volume from a CRM tool).
// French addresses go first to the Base Adresse Nationale (api-adresse.data.gouv.fr).
// Docs: https://nominatim.org/release-docs/develop/api/Search/

export interface GeocodeResult {
  lat: number;
  lng: number;
  displayName: string;
  /** "address": the street was found; "city": only the town (good enough for a map). */
  precision?: 'address' | 'city';
}

export interface AddressParts {
  address?: string | null;
  postal_code?: string | null;
  city?: string | null;
  country?: string | null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Nominatim: 1 request per second. */
const NOMINATIM_GAP_MS = 1100;

/** "Bourges (Antre Peaux)" → "Bourges"; "Maubec / Coustellet" → "Maubec". */
export function cleanCity(city?: string | null): string {
  return (city || '')
    .replace(/\([^)]*\)/g, ' ')
    .split(/\s+\/\s+/)[0]
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The street part, without the place name in front ("Le Tetris, 54 bd de Strasbourg"
 * → "54 bd de Strasbourg") and without non-addresses ("Diverses salles Berlin").
 */
export function cleanStreet(address?: string | null): string {
  const a = (address || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!a || /^(diverses|divers|plusieurs|multiples?)\b/i.test(a)) return '';
  const parts = a.split(',').map((p) => p.trim()).filter(Boolean);
  return parts.find((p) => /\d/.test(p)) ?? parts[parts.length - 1] ?? '';
}

export function isFrance(country?: string | null): boolean {
  const c = (country || '').trim().toLowerCase();
  return !c || c === 'france' || c === 'fr';
}

/** Does an OpenStreetMap answer carry this postal code ("500 02" = "50002")? */
export function samePostcode(displayName: string, postcode: string): boolean {
  return displayName.replace(/\s/g, '').includes(postcode.replace(/\s/g, ''));
}

/** Nominatim free-text queries, most precise first, without duplicates. */
export function nominatimQueries(parts: AddressParts): string[] {
  const street = cleanStreet(parts.address);
  const country = (parts.country || '').trim();
  let city = cleanCity(parts.city);
  // "Pays-Bas (ville non précisée)": no town, and the country alone is no location.
  if (city.toLowerCase() === country.toLowerCase()) city = '';
  const pc = (parts.postal_code || '').trim();
  const join = (...xs: string[]) => xs.filter(Boolean).join(', ');
  const qs = [
    city || pc ? join(street, pc, city, country) : '',
    join(pc, city, country),
    city ? join(city, country) : '',
  ].filter((q) => q && q !== country);
  return [...new Set(qs)];
}

/** OpenStreetMap kinds of answer that are a town, not a street or a shop of the same name. */
const PLACE_TYPES = new Set(['city', 'town', 'village', 'hamlet', 'municipality', 'suburb', 'borough', 'city_district', 'quarter', 'neighbourhood', 'county', 'state_district']);

async function nominatim(q: string): Promise<{ lat: number; lng: number; displayName: string; addressType?: string } | null> {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', q);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '1');
  url.searchParams.set('accept-language', 'fr');
  const res = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Nominatim error: ${res.status}`);
  const data: Array<{ lat: string; lon: string; display_name: string; addresstype?: string }> = await res.json();
  if (!data.length) return null;
  return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), displayName: data[0].display_name, addressType: data[0].addresstype };
}

interface BanFeature {
  geometry: { coordinates: [number, number] };
  properties: { label: string; score: number; type: string };
}

/** Base Adresse Nationale (api-adresse.data.gouv.fr): free, no rate limit for this volume. */
async function ban(q: string, opts: { postcode?: string; type?: 'municipality' } = {}): Promise<BanFeature | null> {
  const url = new URL('https://api-adresse.data.gouv.fr/search/');
  url.searchParams.set('q', q);
  url.searchParams.set('limit', '1');
  if (opts.postcode && /^\d{5}$/.test(opts.postcode)) url.searchParams.set('postcode', opts.postcode);
  if (opts.type) url.searchParams.set('type', opts.type);
  const res = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`BAN error: ${res.status}`);
  const data: { features?: BanFeature[] } = await res.json();
  return data.features?.[0] ?? null;
}

const fromBan = (f: BanFeature, precision: 'address' | 'city'): GeocodeResult => ({
  lat: f.geometry.coordinates[1],
  lng: f.geometry.coordinates[0],
  displayName: f.properties.label,
  precision,
});

/** France: the street when the BAN is sure of it, else the town. */
async function geocodeFrance(parts: AddressParts): Promise<GeocodeResult | null> {
  const street = cleanStreet(parts.address);
  const city = cleanCity(parts.city);
  const pc = (parts.postal_code || '').trim();
  if (street && (city || pc)) {
    const f = await ban(`${street} ${city}`.trim(), { postcode: pc });
    // Below 0.7 the BAN often returns another street: not trusted.
    if (f && f.properties.score >= 0.7 && ['housenumber', 'street', 'locality'].includes(f.properties.type))
      return fromBan(f, 'address');
  }
  if (city) {
    const f = (await ban(city, { postcode: pc, type: 'municipality' })) ?? (pc ? await ban(city, { type: 'municipality' }) : null);
    if (f && f.properties.score >= 0.6) return fromBan(f, 'city');
  } else if (pc) {
    const f = await ban(pc, { postcode: pc, type: 'municipality' });
    if (f) return fromBan(f, 'city');
  }
  return null;
}

/**
 * Coordinates of a venue. France: Base Adresse Nationale. Elsewhere (or if it finds
 * nothing): OpenStreetMap, from the full address down to the town alone.
 */
export async function geocodeAddress(parts: AddressParts): Promise<GeocodeResult | null> {
  if (isFrance(parts.country)) {
    const r = await geocodeFrance(parts).catch(() => null);
    if (r) return r;
  }
  const queries = nominatimQueries(parts);
  const street = cleanStreet(parts.address);
  const pc = (parts.postal_code || '').replace(/\s/g, '');
  for (let i = 0; i < queries.length; i++) {
    if (i > 0) await sleep(NOMINATIM_GAP_MS);
    const r = await nominatim(queries[i]);
    if (!r) continue;
    // Guard against namesakes elsewhere: a query with the postal code must get it back;
    // the town alone must come back as a town.
    const ok = pc && queries[i].replace(/\s/g, '').includes(pc) ? samePostcode(r.displayName, pc) : PLACE_TYPES.has(r.addressType ?? '');
    if (ok) return { lat: r.lat, lng: r.lng, displayName: r.displayName, precision: i === 0 && street ? 'address' : 'city' };
  }
  return null;
}

/** A town in a given country (ISO alpha-2), e.g. for the radar map. Same 1 req/sec rule. */
export async function geocodeCity(city: string, countryCode: string): Promise<GeocodeResult | null> {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', city);
  url.searchParams.set('countrycodes', countryCode);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '1');
  url.searchParams.set('accept-language', 'fr');
  const res = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Nominatim error: ${res.status}`);
  const data: Array<{ lat: string; lon: string; display_name: string }> = await res.json();
  if (!data.length) return null;
  return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), displayName: data[0].display_name };
}

/** Up to 5 places matching free text, anywhere (place picker: "Berlin", "Gand", "Lyon 7e"…). */
export async function searchPlaces(q: string): Promise<{ label: string; lat: number; lng: number }[]> {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', q);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '5');
  url.searchParams.set('accept-language', 'fr');
  const res = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Nominatim error: ${res.status}`);
  const data: Array<{ lat: string; lon: string; display_name: string }> = await res.json();
  return data.map((d) => {
    const parts = d.display_name.split(',').map((s) => s.trim());
    const label = parts.length > 1 ? `${parts[0]}, ${parts[parts.length - 1]}` : parts[0];
    return { label, lat: Math.round(parseFloat(d.lat) * 1e4) / 1e4, lng: Math.round(parseFloat(d.lon) * 1e4) / 1e4 };
  });
}
