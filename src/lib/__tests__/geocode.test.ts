import { describe, expect, it } from 'vitest';
import { cleanCity, cleanStreet, isFrance, nominatimQueries, samePostcode } from '../geocode';
import { estimateBookingLead, formatBookingLead } from '../booking-lead';

describe('cleanCity', () => {
  it('drops notes in parentheses and alternatives', () => {
    expect(cleanCity('Bourges (Antre Peaux)')).toBe('Bourges');
    expect(cleanCity('Maubec / Coustellet (Vaucluse, près d\'Avignon)')).toBe('Maubec');
    expect(cleanCity('Lyon (9 arrondissements)')).toBe('Lyon');
  });
});

describe('cleanStreet', () => {
  it('keeps the part with the number, without the place name', () => {
    expect(cleanStreet('Le Tetris, 54 bd de Strasbourg')).toBe('54 bd de Strasbourg');
    expect(cleanStreet('49 rue du Breuil, Café des Sports')).toBe('49 rue du Breuil');
  });
  it('drops what is not an address', () => {
    expect(cleanStreet('Diverses salles Berlin')).toBe('');
    expect(cleanStreet('Plusieurs lieux Lausanne-Renens')).toBe('');
  });
});

describe('nominatimQueries', () => {
  it('goes from the full address to the town alone', () => {
    expect(nominatimQueries({ address: 'Szent István krt. 2', postal_code: '1137', city: 'Budapest', country: 'Hongrie' })).toEqual([
      'Szent István krt. 2, 1137, Budapest, Hongrie',
      '1137, Budapest, Hongrie',
      'Budapest, Hongrie',
    ]);
  });
  it('gives nothing when only the country is known', () => {
    expect(nominatimQueries({ city: 'Pays-Bas (ville non précisée sur le site)', country: 'Pays-Bas' })).toEqual([]);
  });
});

describe('isFrance', () => {
  it('treats an empty country as France', () => {
    expect(isFrance(null)).toBe(true);
    expect(isFrance('France')).toBe(true);
    expect(isFrance('Suisse')).toBe(false);
  });
});

describe('booking lead', () => {
  it('estimates from the type', () => {
    expect(estimateBookingLead('bar')).toBe(1);
    expect(estimateBookingLead('salle')).toBe(6);
    expect(estimateBookingLead('festival')).toBe(9);
    expect(estimateBookingLead('media')).toBeNull();
    expect(estimateBookingLead('other')).toBe(3);
  });
  it('formats months', () => {
    expect(formatBookingLead(12)).toBe('1 an');
    expect(formatBookingLead(6)).toBe('6 mois');
  });
});

describe('samePostcode', () => {
  it('matches postal codes whatever the spacing', () => {
    expect(samePostcode('Hradec Králové, 500 02, Tchéquie', '50002')).toBe(true);
    expect(samePostcode('Carrer de Montalegre, Tiana, 08391, Espagne', '08001')).toBe(false);
  });
});
