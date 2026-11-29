import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { createWisprHandler } from '../server/wispr.mjs';
import { createCloudHandler } from '../server/cloud.mjs';
import { createVercelHandler } from '../api/workecho.js';

const origin = 'https://boundary.workecho.test';
const cookieHeader = jar => [...jar].map(([name, value]) => name + '=' + value).join('; ');
function applyCookies(jar, response) {
  for (const raw of response.headers.getSetCookie()) {
    const pair = raw.split(';')[0], separator = pair.indexOf('=');
    const name = pair.slice(0, separator), value = pair.slice(separator + 1);
    if (!value || /Max-Age=0(?:;|$)/i.test(raw)) jar.delete(name);
    else jar.set(name, value);
  }
}
async function connectedWispr() {
  const secret = randomBytes(32).toString('base64url'), jar = new Map();
  const handler = createWisprHandler({ secret, origin, fetcher: async (url) => {
    if (url.includes('oauth-protected-resource')) return Response.json({ authorization_servers: ['https://mcp-auth.wisprflow.com'] });
    if (url.includes('oauth-authorization-server')) return Response.json({
      authorization_endpoint: 'https://mcp-auth.wisprflow.com/authorize',
      token_endpoint: 'https://mcp-auth.wisprflow.com/token',
      registration_endpoint: 'https://mcp-auth.wisprflow.com/register',
    });
    if (url.endsWith('/register')) return Response.json({ client_id: 'synthetic-boundary-client' });
    // Exercise all three encrypted cookie fragments, not only a short token's first one.
    if (url.endsWith('/token')) return Response.json({ access_token: 'synthetic-account-access-' + 'x'.repeat(5000), token_type: 'Bearer', expires_in: 3600 });
    throw new Error('Unexpected external request in boundary test');
  } });
  const start = await handler(new Request(origin + '/api/wispr/connect', { method: 'POST', headers: { origin } }));
  assert.equal(start.status, 200); applyCookies(jar, start);
  const authorization = new URL((await start.json()).url);
  const callback = await handler(new Request(origin + '/api/wispr/callback?code=synthetic-code&state=' + authorization.searchParams.get('state'), { headers: { cookie: cookieHeader(jar) } }));
  assert.equal(callback.status, 200); applyCookies(jar, callback);
  const status = () => handler(new Request(origin + '/api/wispr/status', { headers: { cookie: cookieHeader(jar) } })).then(r => r.json());
  assert.equal((await status()).connected, true);
  return { secret, jar, handler, status };
}

test('closing a real worker also disconnects the previous device Wispr account', async () => {
  const { jar, status } = await connectedWispr();
  jar.set('we_cloud_worker', 'synthetic-worker-session');
  jar.set('we_wispr_pending', 'synthetic-pending-authorization');
  for (const name of ['we_wispr_0', 'we_wispr_1', 'we_wispr_2']) assert.equal(jar.has(name), true, 'Fixture must span ' + name);
  const handler = createCloudHandler({ origin, rpc: async (action, credential) => {
    assert.equal(action, 'signout'); assert.equal(credential, 'synthetic-worker-session'); return {};
  } });
  const response = await handler(new Request(origin + '/api/session', { method: 'DELETE', headers: { origin, cookie: cookieHeader(jar) } }));
  assert.equal(response.status, 200); applyCookies(jar, response);
  assert.equal((await status()).connected, false, 'Worker handover must not expose the previous Wispr account');
  for (const name of ['we_cloud_worker', 'we_wispr_0', 'we_wispr_1', 'we_wispr_2', 'we_wispr_pending']) assert.equal(jar.has(name), false, name);
});

test('a foreign-origin sign-out cannot clear a device Wispr connection', async () => {
  const { jar, status } = await connectedWispr();
  const handler = createCloudHandler({ origin, rpc: async () => { throw new Error('RPC must not be called'); } });
  const response = await handler(new Request(origin + '/api/session', { method: 'DELETE', headers: { origin: 'https://untrusted.example', cookie: cookieHeader(jar) } }));
  assert.equal(response.status, 403); assert.equal(response.headers.getSetCookie().length, 0);
  applyCookies(jar, response); assert.equal((await status()).connected, true);
});

test('closing the fictional demo preserves genuine Wispr and production worker sessions', async t => {
  const { secret, jar, status } = await connectedWispr();
  const keys = ['DATABASE_URL', 'WORKECHO_BACKEND_URL', 'APP_ORIGIN', 'WORKECHO_DEMO_KEY', 'WORKECHO_AI_ENABLED'];
  const previous = new Map(keys.map(key => [key, process.env[key]]));
  t.after(() => { for (const [key, value] of previous) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  delete process.env.DATABASE_URL; delete process.env.WORKECHO_BACKEND_URL;
  process.env.APP_ORIGIN = origin; process.env.WORKECHO_DEMO_KEY = secret; process.env.WORKECHO_AI_ENABLED = '0';
  jar.set('we_cloud_worker', 'unrelated-production-worker');
  const demo = createVercelHandler();
  const intake = await demo.fetch(new Request(origin + '/api/demo/intakes', {
    method: 'POST', headers: { origin, cookie: cookieHeader(jar), 'content-type': 'application/json' },
    body: JSON.stringify({ language: 'en', save: true, voice: false, matching: false, outreach: false }),
  }));
  assert.equal(intake.status, 201); applyCookies(jar, intake);
  const response = await demo.fetch(new Request(origin + '/api/demo/session', { method: 'DELETE', headers: { origin, cookie: cookieHeader(jar) } }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.getSetCookie().some(value => value.startsWith('we_wispr_') || value.startsWith('we_cloud_worker=')), false);
  applyCookies(jar, response);
  assert.equal(jar.get('we_cloud_worker'), 'unrelated-production-worker');
  assert.equal((await status()).connected, true, 'A rehearsal must not disconnect the real account');
});
