export function json(data: unknown, status = 200, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('Cache-Control', 'no-store');
  return Response.json(data, { status, headers: responseHeaders });
}

export function sameOrigin(request: Request) {
  return request.headers.get('Origin') === new URL(request.url).origin;
}

export async function readFields(request: Request, keys: readonly string[]): Promise<Record<string, unknown> | Response> {
  if (!sameOrigin(request)) return json({ error: 'Invalid origin' }, 403);
  if (request.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
    return json({ error: 'Expected JSON' }, 415);
  }
  try {
    const body = await request.text();
    if (body.length > 1024) return json({ error: 'Request too large' }, 413);
    const value = JSON.parse(body);
    if (value && typeof value === 'object' && !Array.isArray(value) &&
        Object.keys(value).every(key => keys.includes(key))) return value;
  } catch { /* Malformed input */ }
  return json({ error: 'Invalid request' }, 400);
}
