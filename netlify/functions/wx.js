// Official METAR and TAF from NOAA, fetched server-side.
exports.handler = async (event) => {
  const ids = (event.queryStringParameters || {}).ids || '';
  if (!/^[A-Z]{4}(,[A-Z]{4}){0,9}$/.test(ids)) return { statusCode: 400, body: 'Bad ids' };
  const get = async type => {
    const res = await fetch(`https://aviationweather.gov/api/data/${type}?ids=${ids}&format=json`, { headers: { 'User-Agent': 'AWS-aerodrome-weather' } });
    if (res.status === 204) return [];
    if (!res.ok) throw new Error(`${type} ${res.status}`);
    return res.json();
  };
  try {
    const [metars, tafs] = await Promise.all([get('metar'), get('taf')]);
    return { statusCode: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=120' }, body: JSON.stringify({ metars, tafs }) };
  } catch (e) {
    return { statusCode: 502, body: e.message };
  }
};
