(() => {
const q = s => document.querySelector(s), all = s => document.querySelectorAll(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, ms = t => calm ? 0 : t;
let zoomBy = -.6;
const home = () => ({ center: SPOTS.runway, zoom: (innerWidth < 900 ? VIEW.zoom - 1 : VIEW.zoom) + zoomBy, pitch: VIEW.pitch, bearing });
let bearing = VIEW.bearing, speed = 0, held = 0, x = null, last = 0;
const stop = () => { speed = 0; held = 0; x = null; };
let map;

all('[data-open]').forEach(b => b.addEventListener('click', () => {
  const d = q('#' + b.dataset.open), r = b.getBoundingClientRect();
  stop();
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
window.aws = { map };
const pin = (el, at, offset) => new maplibregl.Marker({ element: el, offset }).setLngLat(at).addTo(map);
const things = ['office', 'runway', 'hangars'].map(k => q('#o-' + k));
things.forEach(e => pin(e, SPOTS[e.dataset.open]));
// Camera windows float above their spot but never slide under the top bar.
const cams = ['cam0', 'cam1'].map(k => { const el = q('#' + k); things.push(el); return [el, pin(el, SPOTS[k], [0, -90]), SPOTS[k]]; });
map.on('render', () => {
  const top = q('#top').getBoundingClientRect().bottom;
  cams.forEach(([el, marker, at]) => {
    const p = map.project(at);
    marker.setOffset([0, Math.max(-90, top + el.offsetHeight / 2 + 8 - p.y)]);
    el.classList.toggle('right', p.x > innerWidth / 2);
  });
});
cams.forEach(([el]) => el.addEventListener('click', e => { if (!el.classList.contains('big')) { e.preventDefault(); el.classList.add('big'); } else if (!e.target.closest('a')) el.classList.remove('big'); }));
addEventListener('pointerdown', e => cams.forEach(([el]) => { if (!el.contains(e.target)) el.classList.remove('big'); }));

// Endless rotation: drag with momentum, or hold an arrow. One update per screen frame.
const scene = q('#scene');
scene.addEventListener('pointerdown', e => { stop(); x = e.clientX; last = e.timeStamp; });
addEventListener('pointermove', e => {
  if (x === null) return;
  const d = -(e.clientX - x) / 4;
  bearing += d;
  speed = d / Math.max(e.timeStamp - last, 8);
  x = e.clientX; last = e.timeStamp;
});
const release = e => { if (x !== null && (calm || e.timeStamp - last > 80)) speed = 0; x = null; held = 0; };
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
all('[data-spin]').forEach(b => {
  b.onpointerdown = () => { held = +b.dataset.spin; };
  b.onkeydown = e => { if (e.key === 'Enter') bearing += 15 * b.dataset.spin; };
});
let then = performance.now(), shown = bearing;
(function frame(now) {
  const dt = Math.max(0, Math.min(now - then, 50)); then = now;
  if (x === null) {
    speed += (held * .03 - speed) * (1 - Math.exp(-dt / (held ? 150 : 600)));
    if (Math.abs(speed) < .0005) speed = 0;
    bearing += speed * dt;
  }
  if (bearing !== shown && !document.body.classList.contains('overview')) map.setBearing(shown = bearing);
  requestAnimationFrame(frame);
})(then);

// Zoom with the mouse wheel, trackpad or two fingers.
const zoom = d => {
  if (document.body.classList.contains('overview')) return;
  zoomBy = Math.max(-2.2, Math.min(1.4, zoomBy + d)); map.setZoom(home().zoom);
};
q('#scene').addEventListener('wheel', e => { e.preventDefault(); zoom(-e.deltaY * (e.ctrlKey ? .01 : .0018)); }, { passive: false });
const fingers = new Map(); let gap = 0;
q('#scene').addEventListener('pointerdown', e => fingers.set(e.pointerId, e));
addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, e);
  if (fingers.size !== 2) return;
  const [a, b] = [...fingers.values()], now = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  x = null; speed = 0;
  if (gap) zoom(Math.log2(now / gap));
  gap = now;
});
['pointerup', 'pointercancel'].forEach(t => addEventListener(t, e => { fingers.delete(e.pointerId); gap = 0; }));

// Aerodrome chooser: the same map, seen from high above.
const leax = document.createElement('button');
leax.className = 'orb'; leax.innerHTML = '<i></i><span><b>LEAX</b>Open aerodrome</span>';
let marker;
const overview = on => {
  stop();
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
