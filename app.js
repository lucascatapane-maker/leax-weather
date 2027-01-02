const $ = id => document.getElementById(id);
const pad = (n, w = 2) => String(n).padStart(w, '0');
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const rows = list => list.map(([k, v]) => { const d = el('div'); d.append(el('dt', k), el('dd', v)); return d; });
const stamp = t => { const d = new Date(t * 1000); return pad(d.getUTCDate()) + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + 'Z'; };
const LABEL = { good: 'VFR', marginal: 'Marginal VFR', below: 'Below VFR', unknown: 'Check report' };
let reports = null;

function category(vis, ceiling) {
  if (vis == null) return 'unknown';
  if (vis < LIMITS.vis || ceiling < LIMITS.ceiling) return 'below';
  if (vis < LIMITS.marginalVis || ceiling < LIMITS.marginalCeiling) return 'marginal';
  return 'good';
}

// ---- Model data for the home aerodrome ----
const FIELDS = 'cloud_cover_mid,cloud_cover_high,precipitation,freezing_level_height,wind_speed_80m,temperature_2m,dew_point_2m,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover_low,visibility,weather_code';
const WX = { 45: 'FG', 48: 'FG', 51: '-DZ', 53: 'DZ', 55: '+DZ', 56: 'FZDZ', 57: 'FZDZ', 61: '-RA', 63: 'RA', 65: '+RA', 66: 'FZRA', 67: 'FZRA', 71: '-SN', 73: 'SN', 75: '+SN', 77: 'SG', 80: '-SHRA', 81: 'SHRA', 82: '+SHRA', 85: 'SHSN', 86: '+SHSN', 95: 'TS', 96: 'TSGR', 99: 'TSGR' };

function conditions(m) {
  if ([m.wind_speed_10m, m.wind_direction_10m, m.temperature_2m, m.dew_point_2m, m.cloud_cover_low].some(v => v == null)) throw new Error('Incomplete model data');
  const spd = Math.round(m.wind_speed_10m), gust = Math.round(m.wind_gusts_10m);
  const dir = Math.round(m.wind_direction_10m / 10) * 10 || 360;
  const cover = m.cloud_cover_low;
  const amount = cover >= 88 ? 'OVC' : cover >= 51 ? 'BKN' : cover >= 26 ? 'SCT' : cover >= 6 ? 'FEW' : '';
  const base = Math.max(0, Math.round((m.temperature_2m - m.dew_point_2m) * 4) * 100);
  const ceiling = amount === 'BKN' || amount === 'OVC' ? base : Infinity;
  return { spd, gust, dir, amount, base, ceiling, vis: m.visibility, wx: WX[m.weather_code] || '' };
}

function body(c) {
  const wind = c.spd === 0 ? '00000KT' : pad(c.dir, 3) + pad(c.spd) + (c.gust >= c.spd + 10 ? 'G' + pad(c.gust) : '') + 'KT';
  const vis = c.vis == null ? '////' : c.vis >= 10000 ? '9999' : pad(Math.floor(c.vis / 100) * 100, 4);
  if (c.vis >= 10000 && !c.amount && !c.wx) return wind + ' CAVOK';
  return [wind, vis, c.wx, c.amount ? c.amount + pad(Math.floor(c.base / 100), 3) : 'NSC'].filter(Boolean).join(' ');
}

// ICAO change groups from hourly model values: BECMG for changes that persist, TEMPO for a single-hour excursion.
function taf(hourly, now) {
  const i = hourly.time.findIndex(t => t > now);
  const at = n => conditions(Object.fromEntries(Object.entries(hourly).map(([k, v]) => [k, v[n]])));
  const s = Array.from({ length: Math.min(24, hourly.time.length - i) }, (_, n) => at(i + n));
  const dh = n => { const d = new Date((hourly.time[i] + n * 3600) * 1000); return pad(d.getUTCDate()) + pad(d.getUTCHours()); };
  const band = (v, list) => list.filter(x => v >= x).length;
  const differs = (a, b) => (Math.abs(((a.dir - b.dir + 540) % 360) - 180) >= 60 && Math.max(a.spd, b.spd) >= 10) || Math.abs(a.spd - b.spd) >= 10 || Math.abs(a.gust - b.gust) >= 10 && Math.max(a.spd, b.spd) >= 15 || a.wx !== b.wx || band(a.vis, [1500, 3000, 5000]) !== band(b.vis, [1500, 3000, 5000]) || band(a.ceiling, [500, 1000, 1500]) !== band(b.ceiling, [500, 1000, 1500]);
  let base = s[0];
  const lines = [`SYNTHETIC TAF LEAX ${stamp(now)} ${dh(0)}/${dh(24)} ${body(base)}`];
  for (let n = 1; n < s.length; n++) {
    if (!differs(base, s[n])) continue;
    if (n + 1 < s.length && !differs(base, s[n + 1])) lines.push(`  TEMPO ${dh(n - 1)}/${dh(n + 2)} ${body(s[n])}`);
    else { lines.push(`  BECMG ${dh(n - 1)}/${dh(n)} ${body(s[n])}`); base = s[n]; }
  }
  return lines.join('\n');
}

const components = (dir, spd, rwy) => {
  const a = (dir - rwy) * Math.PI / 180;
  return { head: Math.round(spd * Math.cos(a)), cross: Math.round(Math.abs(spd * Math.sin(a))) };
};

function drawRose(c, rwy) {
  let s = '<circle r="92" fill="#fff" stroke="#0E1E38" stroke-width="3"/>';
  for (let d = 0; d < 360; d += 10) s += `<line y1="-90" y2="${d % 90 ? -84 : -78}" transform="rotate(${d})" stroke="#D9822B" stroke-width="2"/>`;
  [['N', 0, -101], ['E', 102, 4], ['S', 0, 108], ['W', -102, 4]].forEach(([t, x, y]) => s += `<text x="${x}" y="${y}" text-anchor="middle">${t}</text>`);
  s += `<g transform="rotate(${HOME.runways[0]})"><rect x="-13" y="-66" width="26" height="132" fill="#526575"/><line y1="-42" y2="42" stroke="#fff" stroke-width="2" stroke-dasharray="9 7"/>`;
  s += `<text y="58" text-anchor="middle" style="fill:#fff">${pad(HOME.runways[0] / 10)}</text><text transform="rotate(180)" y="58" text-anchor="middle" style="fill:#fff">${pad(HOME.runways[1] / 10)}</text></g>`;
  if (c.spd > 0) s += `<g transform="rotate(${c.dir})"><path d="M0 -88V-30" stroke="#1D8CAB" stroke-width="7"/><path d="M-11 -38L0 -14L11 -38Z" fill="#1D8CAB"/></g>`;
  $('rose').innerHTML = s;
}

async function loadHome() {
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${HOME.lat}&longitude=${HOME.lon}&elevation=${HOME.elev * 0.3048}&current=${FIELDS}&hourly=${FIELDS}&wind_speed_unit=kn&timeformat=unixtime&forecast_days=3`);
    if (!res.ok) throw new Error(res.status);
    const { current: m, hourly } = await res.json();
    const c = conditions(m);
    const t = m.temperature_2m, qnh = Math.floor(m.pressure_msl);
    const pa = Math.round(HOME.elev + (1013.25 - m.pressure_msl) * 27);
    const da = Math.round(pa + 118.8 * (t - (15 - 1.98 * pa / 1000)));
    const rwy = HOME.runways.reduce((a, b) => components(c.dir, c.spd, b).head > components(c.dir, c.spd, a).head ? b : a);
    const w = components(c.dir, c.spd, rwy), gustCross = components(c.dir, c.gust, rwy).cross;
    const temp = v => (v < 0 ? 'M' : '') + pad(Math.abs(Math.round(v)));

    $('wind-main').textContent = c.spd ? `${pad(c.dir, 3)}° / ${c.spd} kt` : 'Calm';
    $('components').replaceChildren(...rows([['Favoured runway', c.spd ? pad(rwy / 10) : 'Either'], ['Headwind', w.head + ' kt'], ['Crosswind', w.cross + ' kt'], ['Crosswind in gusts', gustCross + ' kt'], ['Gusts', c.gust + ' kt']]));
    $('readings').replaceChildren(...rows([['QNH', qnh + ' hPa'], ['Temperature', t.toFixed(0) + ' °C'], ['Dew point', m.dew_point_2m.toFixed(0) + ' °C'], ['Density altitude', da + ' ft'], ['Pressure altitude', pa + ' ft'], ['Low cloud', c.amount ? `${c.amount} about ${c.base} ft` : 'None significant']]));
    drawRose(c, rwy);
    $('s-metar').textContent = `SYNTHETIC METAR LEAX ${stamp(m.time)} ${body(c)} ${temp(t)}/${temp(m.dew_point_2m)} Q${pad(qnh, 4)}`;
    $('s-taf').textContent = taf(hourly, m.time);

    const threats = [], mm = m.precipitation || 0;
    if (/TS/.test(c.wx)) threats.push(c.wx.includes('GR') ? 'Thunderstorm with hail' : 'Thunderstorm');
    if (/FZ/.test(c.wx)) threats.push('Freezing precipitation');
    else if (c.amount && m.freezing_level_height != null && c.base * .3048 + HOME.elev * .3048 > m.freezing_level_height) threats.push('Icing risk in cloud');
    if (c.wx === 'FG') threats.push('Fog');
    if (c.vis < LIMITS.vis) threats.push(`Visibility ${(c.vis / 1000).toFixed(1)} km`);
    if (c.ceiling < LIMITS.ceiling) threats.push(`${c.ceiling < 1000 ? 'Low ceiling' : 'Ceiling'} about ${c.ceiling} ft`);
    if (c.wx.startsWith('+')) threats.push('Heavy precipitation');
    if (c.spd >= 30) threats.push(`Strong wind ${c.spd} kt`);
    if (Math.max(w.cross, gustCross) >= LIMITS.crosswind) threats.push(`Crosswind up to ${Math.max(w.cross, gustCross)} kt on runway ${pad(rwy / 10)}`);
    if (c.gust >= LIMITS.gust) threats.push(`Gusts ${c.gust} kt`);
    if (m.wind_speed_80m - m.wind_speed_10m >= 15) threats.push('Possible low-level wind shear');
    if (da >= LIMITS.altitude) threats.push(`Density altitude ${da} ft`);
    if (pa >= LIMITS.altitude) threats.push(`Pressure altitude ${pa} ft`);
    if (t >= LIMITS.temp) threats.push(`Temperature ${Math.round(t)} °C`);
    dispatchEvent(new CustomEvent('wx', { detail: { low: m.cloud_cover_low, mid: m.cloud_cover_mid || 0, high: m.cloud_cover_high || 0, base: c.base, vis: c.vis ?? 10000, fog: c.wx === 'FG', rain: /RA|DZ|TS/.test(c.wx) ? Math.max(mm, .2) : mm, snow: /SN|SG/.test(c.wx), storm: /TS/.test(c.wx), dir: c.dir, spd: c.spd } }));
    $('threats').replaceChildren(...(threats.length ? threats.map(x => el('li', x)) : [el('li', 'No threats flagged in the model data', 'clear')]));
    const cat = category(c.vis, c.ceiling);
    $('status').textContent = LABEL[cat] + ' (model)';
    $('status').className = 'status ' + cat;
  } catch (e) {
    // Never leave old values on a briefing screen after a failed update.
    dispatchEvent(new CustomEvent('wx', { detail: null }));
    ['threats', 'rose', 'components', 'readings'].forEach(id => $(id).replaceChildren());
    $('wind-main').textContent = 'No data';
    $('s-metar').textContent = $('s-taf').textContent = 'Model data unavailable. Press Refresh.';
    $('status').textContent = 'No data';
    $('status').className = 'status';
  }
}

// ---- Official reports ----
function parse(raw) {
  const main = raw.split(/ (TEMPO|BECMG|RMK)\b/)[0];
  const wind = main.match(/\b(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)\b/);
  const cavok = /\bCAVOK\b/.test(main);
  const v = main.match(/ (\d{4})(?:NDV)?(?= |$)/);
  const vis = cavok ? 10000 : v ? +v[1] : null;
  const clouds = [...main.matchAll(/\b(FEW|SCT|BKN|OVC|VV)(\d{3}|\/\/\/)/g)];
  const low = clouds.filter(x => /BKN|OVC|VV/.test(x[1])).map(x => x[2] === '///' ? 0 : x[2] * 100);
  const temps = main.match(/ (M?\d{2})\/(M?\d{2})\b/);
  const q = main.match(/\bQ(\d{4})\b/);
  const wx = main.match(/ [-+]?(VC)?(TS|SH|FZ|MI|BC|PR|DR|BL)?(DZ|RA|SN|SG|PL|GR|GS|BR|FG|FU|HZ|DU|SA|SQ|FC|TS)+(?= |$)/g);
  return { wind, vis, clouds, temps, q, wx, cat: category(vis, low.length ? Math.min(...low) : Infinity) };
}

function decoded(p) {
  const dl = el('dl');
  const n = s => s.replace('M', '-');
  dl.append(...rows([
    ['Wind', p.wind ? `${p.wind[1] === 'VRB' ? 'Variable' : p.wind[1] + '°'} at ${+p.wind[2]} ${p.wind[4]}${p.wind[3] ? ', gusting ' + +p.wind[3] : ''}` : 'See raw'],
    ['Visibility', p.vis == null ? 'See raw' : p.vis >= 9999 ? '10 km or more' : p.vis + ' m'],
    ['Weather', p.wx ? p.wx.join(' ').trim() : 'None reported'],
    ['Cloud', p.clouds.length ? p.clouds.map(x => `${x[1]} ${x[2] === '///' ? 'unknown' : x[2] * 100 + ' ft'}`).join(', ') : 'See raw'],
    ['Temp / dew point', p.temps ? `${n(p.temps[1])} / ${n(p.temps[2])} °C` : 'See raw'],
    ['QNH', p.q ? +p.q[1] + ' hPa' : 'See raw']
  ]));
  return dl;
}

function renderReports() {
  if (!reports) return;
  $('alternates').replaceChildren(...ALTERNATES.map(a => {
    const m = reports.metars.find(x => x.icaoId === a.id), f = reports.tafs.find(x => x.icaoId === a.id);
    const box = el('div', '', 'station'), head = el('header'), name = el('div');
    name.append(el('strong', a.id), el('small', ' ' + a.name));
    head.append(name);
    if (m) {
      const p = parse(m.rawOb), age = Math.round((Date.now() / 1000 - m.obsTime) / 60);
      head.append(el('span', age > 75 ? 'Out of date' : LABEL[p.cat], 'tag ' + (age > 75 ? 'below' : p.cat)));
      box.append(head, el('pre', m.rawOb));
      if ($('decode').checked) box.append(decoded(p));
      box.append(el('small', `Observed ${age} min ago`));
    } else box.append(head, el('pre', 'No METAR available'));
    box.append(el('pre', f ? f.rawTAF.replace(/ (?=(FM\d|BECMG|TEMPO|PROB))/g, '\n  ').replace(/(PROB\d\d)\n  TEMPO/g, '$1 TEMPO') : 'No TAF available'));
    return box;
  }));
}

async function loadReports() {
  try {
    const res = await fetch('/.netlify/functions/wx?ids=' + ALTERNATES.map(a => a.id).join(','));
    if (!res.ok) throw new Error(res.status);
    reports = await res.json();
    renderReports();
  } catch (e) {
    reports = null;
    $('alternates').textContent = `Official reports unavailable (error ${e.message}). Check AEMET AMA.`;
  }
}

async function loadCameras() {
  const figures = await Promise.all(CAMERAS.map(async cam => {
    const fig = el('figure');
    try {
      const res = await fetch(`/.netlify/functions/webcams?lat=${cam.lat}&lon=${cam.lon}`);
      if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 80)}`);
      const d = await res.json();
      const img = el('img'); img.src = d.image; img.alt = d.title;
      const link = el('a'); link.href = d.page; link.target = '_blank'; link.rel = 'noopener'; link.append(img);
      const when = d.updated ? new Date(d.updated).toLocaleString('en-GB', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'time unknown';
      fig.append(link, el('figcaption', `${d.title}. Image from ${when}`));
    } catch (e) { fig.append(el('figcaption', `${cam.name}: camera unavailable (error ${e.message})`)); }
    return fig;
  }));
  figures.forEach((f, i) => $('cam' + i).replaceChildren(f));
}

function refresh() {
  loadHome(); loadReports(); loadCameras();
  $('chart').onerror = () => $('chart-note').textContent = 'AEMET chart could not be loaded. Check the chart function in Netlify.';
  $('chart').src = '/.netlify/functions/chart?t=' + Math.floor(Date.now() / 1800000);
}
function tick() {
  const f = z => new Date().toLocaleTimeString('en-GB', { timeZone: z, hour: '2-digit', minute: '2-digit' });
  $('utc').textContent = f('UTC') + ' UTC';
  $('local').textContent = f('Europe/Madrid') + ' local';
}

$('home-id').textContent = HOME.id;
$('home-name').textContent = `${HOME.name} · Elev ${HOME.elev} ft`;
try { const saved = JSON.parse(localStorage.getItem('alternates')); if (saved?.length) ALTERNATES.splice(0, ALTERNATES.length, ...saved.map(id => ({ id, name: '' }))); } catch (e) {}
$('ids').value = ALTERNATES.map(a => a.id).join(' ');
$('pick').onsubmit = e => {
  e.preventDefault();
  const ids = ($('ids').value.toUpperCase().match(/\b[A-Z]{4}\b/g) || []).slice(0, 6);
  if (!ids.length) return;
  ALTERNATES.splice(0, ALTERNATES.length, ...ids.map(id => ({ id, name: '' })));
  try { localStorage.setItem('alternates', JSON.stringify(ids)); } catch (err) {}
  loadReports();
};
const windy = layer => `https://embed.windy.com/embed2.html?lat=${HOME.lat}&lon=${HOME.lon}&zoom=7&level=surface&overlay=${layer}&product=${layer}&marker=true`;
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
  const t = b.dataset.tab;
  document.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-pressed', x === b));
  const live = t === 'radar' || t === 'satellite';
  $('map').hidden = !live; $('charts').hidden = t !== 'charts';
  if (live) $('map').src = windy(t);
});
$('s-taf').onclick = () => $('s-taf').classList.toggle('open');
$('refresh').onclick = refresh;
$('fx').onclick = () => $('fx').setAttribute('aria-pressed', !document.body.classList.toggle('dry'));
$('decode').onchange = renderReports;
tick(); refresh();
setInterval(tick, 1000);
setInterval(refresh, 600000);

// The AEMET chart arrives sideways: turn it 90° clockwise, for viewing and download.
$('chart').onload = () => {
  const img = $('chart');
  if (img.src.startsWith('data:')) return;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = img.naturalHeight; c.height = img.naturalWidth;
  g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(img, 0, 0);
  img.src = $('chart-link').href = c.toDataURL('image/png');
  $('chart-link').download = 'aemet-surface-analysis.png';
};
