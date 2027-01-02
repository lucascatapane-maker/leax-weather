// Runway sun times and a model-generated low-level significant weather chart.
(() => {
const q = s => document.querySelector(s), p2 = n => String(n).padStart(2, '0');

function sunTimes() {
  const start = new Date().setUTCHours(0, 0, 0, 0), found = {};
  for (let m = 1; m <= 1440; m++) {
    const t = start + m * 6e4, a = sunAt(HOME.lat, HOME.lon, t - 6e4).alt, b = sunAt(HOME.lat, HOME.lon, t).alt;
    for (const [limit, up, down] of [[-6, 'Morning civil twilight', 'Evening civil twilight ends'], [-.833, 'Sunrise', 'Sunset']]) {
      if (a < limit && b >= limit) found[up] = t;
      if (a >= limit && b < limit) found[down] = t;
    }
  }
  const f = (t, z) => new Date(t).toLocaleTimeString('en-GB', { timeZone: z, hour: '2-digit', minute: '2-digit' });
  q('#sun').innerHTML = ['Morning civil twilight', 'Sunrise', 'Sunset', 'Evening civil twilight ends'].map(k => `<div><dt>${k}</dt><dd>${found[k] ? f(found[k], 'Europe/Madrid') + ' (' + f(found[k], 'UTC') + 'Z)' : '--'}</dd></div>`).join('');
}

const LONS = [-6, -5.2, -4.4, -3.6, -2.8, -2], LATS = [37.9, 37.4, 36.9, 36.4, 35.9];
const PTS = LATS.flatMap(lat => LONS.map(lon => ({ lat, lon })));
const MODELS = ['gfs_seamless', 'icon_seamless', 'ecmwf_ifs025'];
const VARS = 'weather_code,visibility,cloud_cover_low,temperature_2m,dew_point_2m,wind_speed_10m,wind_direction_10m,freezing_level_height,pressure_msl';
const COAST = [[-6.4,36.9],[-6.35,36.6],[-6.05,36.2],[-5.6,36.02],[-5.35,36.16],[-5,36.48],[-4.42,36.72],[-3.5,36.73],[-2.9,36.75],[-2.35,36.84],[-2.1,36.74],[-1.9,36.95],[-1.6,37.4]];
const X = lon => (lon + 6.4) / 4.8 * 760, Y = lat => (38.15 - lat) / 2.5 * 600;
const text = (x, y, s, size = 12, fill = '#0E1E38', extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${s}</text>`;
const stamp = t => { const d = new Date(t * 1000); return p2(d.getUTCDate()) + p2(d.getUTCHours()) + p2(d.getUTCMinutes()) + 'Z'; };

function analyse(data, valid) {
  let doubtful = 0;
  const cells = data.map((loc, n) => {
    const i = loc.hourly.time.indexOf(valid);
    const all = v => MODELS.map(m => loc.hourly[`${v}_${m}`]?.[i]).filter(x => x != null).sort((a, b) => a - b);
    const mid = v => { const a = all(v); return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : null; };
    const spread = v => { const a = all(v); return a.length < 2 ? Infinity : a.at(-1) - a[0]; };
    const codes = all('weather_code'), code = codes[codes.length >> 1];
    const vis = mid('visibility'), cover = mid('cloud_cover_low'), t = mid('temperature_2m'), td = mid('dew_point_2m'), spd = mid('wind_speed_10m'), fz = mid('freezing_level_height');
    if (spread('wind_speed_10m') > 15 || spread('cloud_cover_low') > 60 || codes.length < 2 || (codes.at(-1) >= 95 && codes[0] < 51) || vis == null || t == null || td == null) doubtful++;
    const agl = Math.max(0, (t - td) * 400), amsl = agl + (loc.elevation || 0) * 3.281;
    const amount = cover >= 88 ? 'OVC' : cover >= 51 ? 'BKN' : cover >= 26 ? 'SCT' : cover >= 6 ? 'FEW' : '';
    const cloud = amount ? `${amount}${String(Math.round(amsl / 100)).padStart(3, '0')}/XXX` : 'NSC';
    const hz = [];
    if (code >= 95) hz.push(['TS', 'TS / CB']);
    if (vis < 5000) hz.push(['VIS', `VIS ${Math.round(vis / 100) * 100}M ${code === 45 || code === 48 ? 'FG' : code >= 71 && code <= 77 ? 'SN' : code >= 51 ? 'RA' : ''}`]);
    if (cover >= 51 && agl < 1000) hz.push(['CLD', cloud]);
    if (cover >= 51 && agl < 1000 && loc.elevation > 300) hz.push(['MT', 'MT OBSC']);
    if (spd >= 30) hz.push(['WIND', `SFC WIND ${Math.round(spd)}KT`]);
    if (cover >= 51 && code >= 51 && fz != null && fz <= 4572) hz.push(['ICE', 'ICE MOD PSBL']);
    return { ...PTS[n], hz, cloud, spd, dir: mid('wind_direction_10m'), fz, p: mid('pressure_msl') };
  });
  return { cells, doubtful };
}

function frame(valid, body, note) {
  return `<svg viewBox="0 0 1000 600" role="img" aria-label="Model-generated low-level chart" font-family="IBM Plex Mono,monospace"><rect width="1000" height="600" fill="#fff"/>${body}
<path d="M760 0V600" stroke="#0E1E38"/>${text(772, 28, 'LLSIGWX SFC-FL100', 17)}${text(772, 52, 'VALID ' + stamp(valid), 15)}${text(772, 74, note, 12)}
${['Heights in ft AMSL', 'XXX: tops not analysed', 'Scalloped: AIRMET-type hazard', 'Not analysed: fronts, turbulence,', 'mountain waves, volcanic ash'].map((s, i) => text(772, 110 + i * 18, s, 11)).join('')}
${['GENERATED FROM', 'MODEL DATA.', 'NOT AN OFFICIAL', 'WEATHER CHART.'].map((s, i) => text(772, 420 + i * 30, s, 22, '#C4161C', 'font-weight="700"')).join('')}</svg>`;
}
const blank = (valid, why) => frame(valid, why.match(/.{1,48}(\s|$)/g).map((s, i) => text(380, 290 + i * 24, s, 17, '#C4161C', 'text-anchor="middle"')).join(''), 'NOT ISSUED');

function plot(cells) {
  let s = `<polyline points="${COAST.map(([a, b]) => X(a) + ',' + Y(b))}" fill="none" stroke="#8a8a8a" stroke-width="2"/>`;
  const w = X(-5.2) - X(-6), h = Y(36.4) - Y(36.9);
  cells.forEach((c, n) => {
    const x = X(c.lon), y = Y(c.lat), col = n % 6, row = Math.floor(n / 6);
    s += text(x - 36, y - 6, `${String(Math.round(c.dir / 10) * 10 || 360).padStart(3, '0')}/${p2(Math.round(c.spd))}KT`, 11) + text(x - 36, y + 8, c.cloud, 11);
    if (c.fz != null) s += text(x - 36, y + 22, '0C ' + String(Math.round(c.fz * 3.281 / 100)).padStart(3, '0'), 10, '#12677F');
    const around = [row && cells[n - 6], col < 5 && cells[n + 1], row < 4 && cells[n + 6], col && cells[n - 1]];
    if (c.hz.length) {
      const corners = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
      around.forEach((o, e) => {
        if (o && o.hz.length) return;
        const [ax, ay] = corners[e], [bx, by] = corners[(e + 1) % 4];
        let d = `M${x + ax} ${y + ay}`;
        for (let k = 1; k <= 5; k++) d += `A13 13 0 0 1 ${x + ax + (bx - ax) * k / 5} ${y + ay + (by - ay) * k / 5}`;
        s += `<path d="${d}" fill="none" stroke="#8F4E0C" stroke-width="2"/>`;
      });
      c.hz.forEach((z, i) => s += text(x - 50, y - 46 + i * 12, z[1], 10, '#8F4E0C', 'font-weight="700"'));
    }
    if (col && col < 5 && row && row < 4) {
      const near = [-7, -6, -5, -1, 1, 5, 6, 7].map(k => cells[n + k].p);
      const mark = near.every(v => c.p > v + .3) ? 'H' : near.every(v => c.p < v - .3) ? 'L' : '';
      if (mark) s += text(x + 20, y + 10, mark, 30, mark === 'H' ? '#12677F' : '#C4161C', 'font-weight="700"') + text(x + 20, y + 24, Math.round(c.p), 11);
    }
  });
  return s + [['LEAX', -4.134, 36.801], ['LEMG', -4.499, 36.675], ['LEGR', -3.777, 37.189], ['LEZL', -5.893, 37.418], ['LEAM', -2.37, 36.844]].map(([id, a, b]) => `<circle cx="${X(a)}" cy="${Y(b)}" r="3"/>` + text(X(a) + 5, Y(b) + 13, id, 10)).join('');
}

const read = v => { try { return JSON.parse(localStorage.getItem('llswc' + v)); } catch (e) { return null; } };
function issue(data, valid) {
  const old = read(valid);
  const { cells, doubtful } = analyse(data, valid);
  if (doubtful > PTS.length / 4) return old ? old.svg : blank(valid, `Models are missing data or disagree at ${doubtful} of ${PTS.length} points.`);
  const key = cells.flatMap((c, n) => c.hz.map(z => n + z[0])).join();
  if (old && old.key === key) return old.svg;
  const now = Date.now() / 1000, amd = old ? old.amd + 1 : 0;
  const svg = frame(valid, plot(cells), `${amd ? 'AMD ' + amd : 'ISSUED'} ${stamp(now)}`);
  try { localStorage.setItem('llswc' + valid, JSON.stringify({ key, amd, svg })); } catch (e) {}
  return svg;
}

let showPrevious = false;
async function build() {
  const cur = Math.floor(Date.now() / 216e5) * 21600, prev = cur - 21600;
  let shots;
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${PTS.map(p => p.lat)}&longitude=${PTS.map(p => p.lon)}&hourly=${VARS}&models=${MODELS}&wind_speed_unit=kn&timeformat=unixtime&past_days=1&forecast_days=2`);
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    shots = [issue(data, cur), issue(data, cur + 21600)];
  } catch (e) {
    shots = [cur, cur + 21600].map(v => read(v)?.svg || blank(v, `Model data could not be loaded (${e.message}).`));
  }
  if (showPrevious) shots.unshift(read(prev)?.svg || blank(prev, 'No chart was issued on this device for this time.'));
  q('#llc').innerHTML = shots.join('');
}
q('#previous').onclick = () => { showPrevious = !showPrevious; q('#previous').textContent = showPrevious ? 'Hide previous chart' : 'Show previous chart'; build(); };
sunTimes(); build();
setInterval(() => { sunTimes(); build(); }, 18e5);
})();
