// The Cloudflare Worker in front of the app: it serves the built app (static assets) and one small API,
// /api/read-meter, which reads the number off a photo of a meter with a free Cloudflare Workers AI vision model.
// The answer is only ever a suggestion: the person looking at the form confirms or corrects it.

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  AI: { run(model: string, input: unknown): Promise<{ response?: string }> };
  SUPABASE_URL: string;
  SUPABASE_KEY: string;
}

const MODEL = '@cf/meta/llama-3.2-11b-vision-instruct';
const MAX_IMAGE_CHARS = 2_500_000; // a compressed meter photo is about 150 KB; this is a generous ceiling

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// only signed-in users may spend the free AI allowance
async function signedIn(request: Request, env: Env): Promise<boolean> {
  const auth = request.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ') || !env.SUPABASE_URL) return false;
  const res = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey: env.SUPABASE_KEY } });
  return res.ok;
}

const prompt = (kind: string) =>
  kind === 'water'
    ? 'This is a photo of a water meter. Read the main counter. Reply with only the whole cubic-metre digits shown in black, as one number. Ignore the red digits and the small dials. If you cannot read it, reply NONE.'
    : 'This is a photo of an electricity meter. Read the main kWh counter. Reply with only the number shown, as one number (ignore any digit shown in red or after a decimal point). If you cannot read it, reply NONE.';

async function ask(env: Env, image: string, kind: string) {
  return env.AI.run(MODEL, {
    messages: [{ role: 'user', content: [{ type: 'text', text: prompt(kind) }, { type: 'image_url', image_url: { url: image } }] }],
    max_tokens: 20,
  });
}

async function readMeter(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  if (!(await signedIn(request, env))) return json({ error: 'auth' }, 401);
  let body: { image?: string; kind?: string };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'body' }, 400);
  }
  const image = body.image ?? '';
  if (!image.startsWith('data:image/') || image.length > MAX_IMAGE_CHARS) return json({ error: 'image' }, 400);
  try {
    let out: { response?: string };
    try {
      out = await ask(env, image, body.kind ?? 'electricity');
    } catch (e) {
      // the model asks for its licence to be accepted once per account; do that and try again
      if (!/5016|agree|licen/i.test(String(e))) throw e;
      await env.AI.run(MODEL, { prompt: 'agree', max_tokens: 5 });
      out = await ask(env, image, body.kind ?? 'electricity');
    }
    const raw = String(out.response ?? '').trim();
    const m = raw.replace(/[,\s](?=\d{3}\b)/g, '').match(/\d+(?:\.\d+)?/);
    const value = m && !/none/i.test(raw) ? Number(m[0]) : null;
    return json({ value: Number.isFinite(value) ? value : null, raw });
  } catch (e) {
    // the free allowance is used up, or the model is down: the app simply carries on without the suggestion
    return json({ value: null, error: 'ai', detail: String(e).slice(0, 200) });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/read-meter') return readMeter(request, env);
    if (pathname.startsWith('/api/')) return json({ error: 'not found' }, 404);
    return env.ASSETS.fetch(request);
  },
};
