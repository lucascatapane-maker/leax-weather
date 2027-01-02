// Modelled weather and real sun position, drawn over the 3D scene.
(() => {
const R = Math.PI / 180, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
window.sunAt = sun;
function sun(lat, lon, at = Date.now()) {
  const d = at / 864e5 - 10957.5, g = (357.529 + .98560028 * d) * R;
  const L = (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * R, e = 23.439 * R;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const H = (280.46061837 + 360.98564736629 * d + lon) * R - ra, p = lat * R;
  return { alt: Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(H)) / R,
    az: (Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(p) - Math.sin(p) * Math.cos(H)) / R + 360) % 360 };
}
const cv = document.createElement('canvas'); cv.id = 'sky'; document.body.append(cv);
const g = cv.getContext('2d');
let w = null, t0 = performance.now();
const rnd = i => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };
const blob = (x, y, rx, ry, rgb, a) => {
  g.save(); g.translate(x, y); g.scale(rx, ry);
  const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  f.addColorStop(0, `rgba(${rgb},${a})`); f.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = f; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
};

// Building shadows: outline of each footprint plus its copy shifted away from the sun.
function hull(p) {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = list => { const h = []; for (const c of list) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (c[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (c[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(c); } h.pop(); return h; };
  const out = [...half(p), ...half([...p].reverse())]; out.push(out[0]); return out;
}
function light() {
  const map = window.aws?.map; if (!map?.getLayer('buildings')) return;
  const s = sun(HOME.lat, HOME.lon), day = Math.max(0, Math.min(1, (s.alt + 6) / 18));
  const dull = w ? Math.min(1, (w.low + w.mid * .5) / 100) : 0;
  map.setPaintProperty('photo', 'raster-brightness-max', .28 + .72 * day - .18 * dull * day);
  map.setPaintProperty('photo', 'raster-saturation', -.5 * dull - .4 * (1 - day));
  map.setLight({ anchor: 'map', position: [1.5, s.az, Math.min(90, Math.max(5, 90 - s.alt))], intensity: .2 + .35 * day * (1 - dull), color: s.alt < 10 ? '#ffd2a1' : '#ffffff' });
  const len = s.alt > 3 ? 1 / Math.tan(s.alt * R) : 0;
  const features = !len || map.getZoom() < 13 ? [] : map.queryRenderedFeatures({ layers: ['buildings'] }).filter(f => f.geometry.type === 'Polygon').map(f => {
    const m = Math.min(150, (f.properties.render_height || 6) * len), ring = f.geometry.coordinates[0];
    const dx = -Math.sin(s.az * R) * m / (111320 * Math.cos(HOME.lat * R)), dy = -Math.cos(s.az * R) * m / 111320;
    return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [hull([...ring, ...ring.map(([x, y]) => [x + dx, y + dy])])] } };
  });
  const data = { type: 'FeatureCollection', features };
  if (map.getSource('shade')) map.getSource('shade').setData(data);
  else { map.addSource('shade', { type: 'geojson', data }); map.addLayer({ id: 'shade', type: 'fill', source: 'shade', paint: { 'fill-color': '#0b1530', 'fill-opacity': .3 } }, 'buildings'); }
  map.getSource('shade') && map.setPaintProperty('shade', 'fill-opacity', .35 * (1 - dull));
}

function draw(now) {
  const W = innerWidth, H = innerHeight, map = window.aws?.map;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  g.clearRect(0, 0, W, H);
  if (map && w && !document.body.classList.contains('overview') && !document.body.classList.contains('dry')) {
    const t = calm ? 0 : (now - t0) / 1000, pitch = map.getPitch() * R;
    const mpp = 40075016 * Math.cos(HOME.lat * R) / (512 * 2 ** map.getZoom());
    const to = (w.dir + 180) * R, drift = t * w.spd * .514;
    const clouds = (cover, alt, size, alpha, seed) => {
      for (let i = 0; i < Math.round(cover / 6); i++) {
        const wrap = v => ((v % 3000) + 4500) % 3000 - 1500;
        const east = wrap(rnd(seed + i) * 3000 + Math.sin(to) * drift), north = wrap(rnd(seed + i + 50) * 3000 + Math.cos(to) * drift);
        const p = map.project([HOME.lon + east / (111320 * Math.cos(HOME.lat * R)), HOME.lat + north / 111320]);
        const y = p.y - alt / mpp * Math.sin(pitch), r = size / mpp;
        blob(p.x, p.y, r, r * .45, '8,18,40', .22);
        for (let k = 0; k < 5; k++) blob(p.x + (rnd(i * 9 + k) - .5) * r * 1.4, y + (rnd(i * 7 + k) - .5) * r * .4, r * .6, r * .38, w.rain > 1 ? '150,160,175' : '255,255,255', alpha);
      }
    };
    if (w.low > 5) clouds(w.low, Math.max(60, w.base * .3048), 170, .42, 1);
    if (w.mid > 10) clouds(w.mid * .5, 1500, 230, .2, 200);
    for (let i = 0; i < w.high / 8; i++) blob((rnd(i + 300) * W + t * 3) % W, H * (.1 + rnd(i + 400) * .2), 260, 14, '255,255,255', .3);
    const fog = w.fog ? .75 : Math.max(0, (8000 - w.vis) / 8000) * .65;
    if (fog) {
      const f = g.createLinearGradient(0, 0, 0, H);
      f.addColorStop(0, `rgba(222,227,232,${Math.min(.92, fog + .2)})`); f.addColorStop(1, `rgba(222,227,232,${fog * .6})`);
      g.fillStyle = f; g.fillRect(0, 0, W, H);
    }
    if (w.rain > 0 || w.snow) {
      const n = Math.min(500, 120 + w.rain * 90);
      g.strokeStyle = 'rgba(220,235,255,.55)'; g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath();
      for (let i = 0; i < n; i++) {
        const x = rnd(i) * W, y = (rnd(i + 999) * H + t * (w.snow ? 60 : 900)) % H;
        if (w.snow) g.rect(x, y, 3, 3); else { g.moveTo(x, y); g.lineTo(x - 3, y + 16); }
      }
      w.snow ? g.fill() : g.stroke();
      if (!w.snow) for (let i = 0; i < 14; i++) { // drops on the glass
        const x = rnd(i + 600) * W, y = rnd(i + 700) * H, r = 4 + rnd(i + 800) * 9;
        blob(x, y, r, r * 1.2, '190,215,240', .55); blob(x - r * .3, y - r * .4, r * .3, r * .3, '255,255,255', .9);
      }
    }
    if (w.storm) { g.fillStyle = 'rgba(20,24,45,.28)'; g.fillRect(0, 0, W, H); }
  }
  requestAnimationFrame(draw);
}
addEventListener('wx', e => { w = e.detail; light(); });
window.aws?.map?.once('idle', light);
window.aws?.map?.on('moveend', light);
setInterval(light, 60000);
requestAnimationFrame(draw);
})();
