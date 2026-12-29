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
// Estimated positions [lon, lat]. Open the site with ?place, tap the map and copy the true values here.
const SPOTS = { office: [-4.1370, 36.8035], runway: [-4.1342, 36.8011], hangars: [-4.1336, 36.7993], cam0: [-4.1279, 36.7982], cam1: [-4.1405, 36.8040] };
const VIEW = { bearing: 15, swing: 180, pitch: 62, zoom: 15.6 };
