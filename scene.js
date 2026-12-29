(() => {
const q = s => document.querySelector(s), all = s => document.querySelectorAll(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, ms = t => calm ? 0 : t;
const home = () => ({ center: SPOTS.runway, zoom: innerWidth < 900 ? VIEW.zoom - 1 : VIEW.zoom, pitch: VIEW.pitch, bearing: +q('#turn').value });
const turn = q('#turn');
Object.assign(turn, { min: VIEW.bearing - VIEW.swing, max: VIEW.bearing + VIEW.swing, value: VIEW.bearing });
let map;

all('[data-open]').forEach(b => b.addEventListener('click', () => {
  const d = q('#' + b.dataset.open), r = b.getBoundingClientRect();
  if (map) map.easeTo({ center: SPOTS[d.id], zoom: home().zoom + 1.2, duration: ms(900) });
  d.style.setProperty('--x', r.x - innerWidth / 2 + 'px');
  d.style.setProperty('--y', r.y - innerHeight / 2 + 'px');
  setTimeout(() => { d.showModal(); if (d.id === 'hangars' && !q('#map').src) q('[data-tab=radar]').click(); }, ms(450));
}));
all('dialog').forEach(d => {
  d.querySelector('.close').onclick = () => d.close();
  d.onclick = e => { if (e.target === d) d.close(); };
  d.addEventListener('close', () => map && map.easeTo({ ...home(), duration: ms(900) }));
});

if (!window.maplibregl) { document.body.classList.add('flat'); return; }
map = new maplibregl.Map({
  container: 'scene', ...home(), maxTileCacheSize: 600, fadeDuration: 500, maxPitch: 70, interactive: false,
  style: { version: 8,
    sources: {
      osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      photo: { type: 'raster', tileSize: 256, maxzoom: 19, attribution: 'PNOA © Instituto Geográfico Nacional',
        tiles: ['https://www.ign.es/wmts/pnoa-ma?service=WMTS&request=GetTile&version=1.0.0&layer=OI.OrthoimageCoverage&style=default&format=image/jpeg&tilematrixset=GoogleMapsCompatible&tilematrix={z}&tilerow={y}&tilecol={x}'] },
      dem: { type: 'raster-dem', tileSize: 256, maxzoom: 14, encoding: 'terrarium', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'] }
    },
    layers: [{ id: 'photo', type: 'raster', source: 'photo', paint: { 'raster-fade-duration': 600 } },
      { id: 'buildings', type: 'fill-extrusion', source: 'osm', 'source-layer': 'building', minzoom: 13,
        paint: { 'fill-extrusion-color': '#e9e7e2', 'fill-extrusion-height': ['max', ['coalesce', ['get', 'render_height'], 6], 6], 'fill-extrusion-opacity': 0.95 } }],
    terrain: { source: 'dem', exaggeration: 1.3 } }
});
const pin = (el, at, offset) => new maplibregl.Marker({ element: el, offset }).setLngLat(at).addTo(map);
const things = ['office', 'runway', 'hangars'].map(k => q('#o-' + k));
things.forEach(e => pin(e, SPOTS[e.dataset.open]));
['cam0', 'cam1'].forEach(k => { pin(q('#' + k), SPOTS[k], [0, -90]); things.push(q('#' + k)); });

turn.oninput = () => map.setBearing(+turn.value);
let x = null;
const scene = q('#scene');
scene.onpointerdown = e => { x = e.clientX; };
addEventListener('pointerup', () => x = null);
scene.onpointermove = e => { if (x === null) return; turn.value = +((+turn.value - (e.clientX - x) / 4 + 540) % 360) - 180; x = e.clientX; turn.oninput(); };

// Aerodrome chooser: the same map, seen from high above.
const leax = document.createElement('button');
leax.className = 'orb'; leax.innerHTML = '<i></i><span><b>LEAX</b>Open aerodrome</span>';
let marker;
const overview = on => {
  document.body.classList.toggle('overview', on);
  things.forEach(e => e.hidden = on);
  marker?.remove();
  if (on) marker = pin(leax, SPOTS.runway);
  document.body.classList.add('flying');
  map.once('moveend', () => document.body.classList.remove('flying'));
  map.flyTo({ ...(on ? { center: [-3.7, 39.6], zoom: 5.2, pitch: 0, bearing: 0 } : home()), duration: ms(4200), curve: 1.25, easing: t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2 });
};
q('#menu').onclick = () => overview(true);
leax.onclick = () => overview(false);

if (location.search.includes('place')) map.on('click', e => prompt('Position [lon, lat]', `[${e.lngLat.lng.toFixed(5)}, ${e.lngLat.lat.toFixed(5)}]`));
})();
