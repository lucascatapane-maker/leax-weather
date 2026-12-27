// Add aerodromes here. The first entry in ALTERNATES order is shown first.
const HOME = { id: 'LEAX', name: 'La Axarquía, El Trapiche', lat: 36.8011, lon: -4.1342, elev: 130, runways: [120, 300] };
const ALTERNATES = [
  { id: 'LEMG', name: 'Málaga Costa del Sol' },
  { id: 'LEGR', name: 'Federico García Lorca Granada' }
];
const CAMERAS = [
  { name: 'Torre del Mar, coast', lat: 36.74, lon: -4.09 },
  { name: 'La Viñuela, lake', lat: 36.88, lon: -4.13 }
];
// Advisory display thresholds. These are not operating minima.
const LIMITS = { vis: 5000, ceiling: 1500, marginalVis: 8000, marginalCeiling: 3000, crosswind: 12, gust: 20, altitude: 1000, temp: 35 };
