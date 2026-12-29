// Latest AEMET surface analysis chart. Uses AEMET_API_KEY.
exports.handler = async () => {
  const key = process.env.AEMET_API_KEY;
  if (!key) return { statusCode: 500, body: 'AEMET_API_KEY missing' };
  try {
    const meta = await (await fetch('https://opendata.aemet.es/opendata/api/mapasygraficos/analisis', { headers: { api_key: key } })).json();
    if (!meta.datos) throw new Error(meta.descripcion || 'AEMET error');
    const img = await fetch(meta.datos);
    if (!img.ok) throw new Error(`AEMET ${img.status}`);
    return {
      statusCode: 200,
      headers: { 'Content-Type': img.headers.get('content-type') || 'image/gif', 'Cache-Control': 'public, max-age=1800' },
      body: Buffer.from(await img.arrayBuffer()).toString('base64'),
      isBase64Encoded: true
    };
  } catch (e) {
    return { statusCode: 502, body: e.message };
  }
};
