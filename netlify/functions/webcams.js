// Keeps the Windy key on the server. Set WINDY_API_KEY in Netlify.
exports.handler = async (event) => {
  const { lat, lon } = event.queryStringParameters || {};
  const key = (process.env.WINDY_API_KEY || '').trim();
  if (!key) return { statusCode: 500, body: 'WINDY_API_KEY is not reaching the function' };
  if (!isFinite(lat) || !isFinite(lon)) return { statusCode: 400, body: 'Bad position' };
  try {
    const res = await fetch(`https://api.windy.com/webcams/api/v3/webcams?nearby=${+lat},${+lon},25&include=images,urls`, { headers: { 'x-windy-api-key': key } });
    if (!res.ok) throw new Error(`Windy ${res.status}`);
    const cam = (await res.json()).webcams?.[0];
    if (!cam) return { statusCode: 404, body: 'No camera' };
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      body: JSON.stringify({ title: cam.title, image: cam.images?.current?.preview, updated: cam.lastUpdatedOn, page: cam.urls?.detail })
    };
  } catch (e) {
    return { statusCode: 502, body: e.message };
  }
};
