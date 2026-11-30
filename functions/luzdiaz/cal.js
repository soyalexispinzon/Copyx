// Cloudflare Pages Function: /luzdiaz/cal?d=<base64url>
// Devuelve el evento que arma la app como archivo .ics real, para que el iPhone
// muestre "Agregar al calendario". No guarda nada.
export async function onRequestGet({ request }) {
  const d = new URL(request.url).searchParams.get('d') || '';
  let text = '';
  try {
    const b64 = d.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    text = new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
  } catch (e) { text = ''; }
  if (!text.startsWith('BEGIN:VCALENDAR') || !text.trimEnd().endsWith('END:VCALENDAR') || text.length > 50000) {
    return new Response('Evento no válido', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  return new Response(text, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="cita-luz-diaz.ics"',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex'
    }
  });
}
