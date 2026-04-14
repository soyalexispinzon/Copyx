const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY;
const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY;

async function supabase(method, table, data, filter) {
  let url = `${SUPABASE_URL}/rest/v1/${table}`;
  if (filter) url += `?${filter}`;
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Prefer': method === 'POST' ? 'return=representation' : 'return=representation'
    },
    body: data ? JSON.stringify(data) : undefined
  });
  return res.json();
}

exports.handler = async function(event) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  try {
    const body = JSON.parse(event.body);
    const { action, prompt, correo, ip, negocio, guion_data } = body;

    if (action === 'check_user') {
      const usuarios = await supabase('GET', 'usuarios', null, `correo=eq.${encodeURIComponent(correo)}&select=*`);
      const ips = await supabase('GET', 'ips', null, `ip=eq.${encodeURIComponent(ip)}&select=*`);
      const negocioData = await supabase('GET', 'negocios', null, `correo=eq.${encodeURIComponent(correo)}&select=*`);
      const creenciasData = await supabase('GET', 'creencias', null, `correo=eq.${encodeURIComponent(correo)}&select=*`);
      const guionesData = await supabase('GET', 'guiones', null, `correo=eq.${encodeURIComponent(correo)}&select=*&order=created_at.desc&limit=20`);
      return { statusCode: 200, headers, body: JSON.stringify({ usuario: usuarios[0]||null, ip_data: ips[0]||null, negocio: negocioData[0]||null, creencias: creenciasData[0]||null, guiones: guionesData||[] }) };
    }

    if (action === 'register_user') {
      const existing = await supabase('GET', 'usuarios', null, `correo=eq.${encodeURIComponent(correo)}&select=*`);
      if (existing && existing.length > 0) return { statusCode: 200, headers, body: JSON.stringify({ ok: true, existing: true }) };
      const ipData = await supabase('GET', 'ips', null, `ip=eq.${encodeURIComponent(ip)}&select=*`);
      if (ipData && ipData.length > 0) {
        if (ipData[0].correos_registrados >= 3) return { statusCode: 200, headers, body: JSON.stringify({ ok: false, reason: 'ip_limit' }) };
        await supabase('PATCH', 'ips', { correos_registrados: ipData[0].correos_registrados + 1 }, `ip=eq.${encodeURIComponent(ip)}`);
      } else {
        await supabase('POST', 'ips', { ip, correos_registrados: 1 });
      }
      await supabase('POST', 'usuarios', { correo, ip, plan: 'gratis', guiones_usados: 0 });
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true, existing: false }) };
    }

    if (action === 'save_negocio') {
      const existing = await supabase('GET', 'negocios', null, `correo=eq.${encodeURIComponent(correo)}&select=id`);
      if (existing && existing.length > 0) { await supabase('PATCH', 'negocios', negocio, `correo=eq.${encodeURIComponent(correo)}`); }
      else { await supabase('POST', 'negocios', { ...negocio, correo }); }
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
    }

    if (action === 'save_creencias') {
      const existing = await supabase('GET', 'creencias', null, `correo=eq.${encodeURIComponent(correo)}&select=id`);
      if (existing && existing.length > 0) { await supabase('PATCH', 'creencias', { creencias_json: body.creencias_json }, `correo=eq.${encodeURIComponent(correo)}`); }
      else { await supabase('POST', 'creencias', { correo, creencias_json: body.creencias_json }); }
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
    }

    if (action === 'save_guion') {
      await supabase('POST', 'guiones', { ...guion_data, correo });
      await supabase('PATCH', 'usuarios', { guiones_usados: body.guiones_usados }, `correo=eq.${encodeURIComponent(correo)}`);
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
    }

    if (action === 'update_feedback') {
      await supabase('PATCH', 'guiones', { funciono: body.funciono }, `id=eq.${body.guion_id}`);
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
    }

    if (action === 'generate') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': ANTHROPIC_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: 'claude-sonnet-4-20250514', max_tokens: 2000, messages: [{ role: 'user', content: prompt }] })
      });
      const data = await res.json();
      return { statusCode: 200, headers, body: JSON.stringify(data) };
    }

    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Acción no válida' }) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: e.message }) };
  }
};
