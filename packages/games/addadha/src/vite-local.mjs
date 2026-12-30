import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {gameBase} from '../public/paths.js';
import {createRuntime} from './server.mjs';
import {openLocalStore} from './local-store.mjs';

const localProject = 'demo-laboon-local';
const oneHour = 60 * 60 * 1000;
const scopeCookie = {play: 'laboon_addadha_play', admin: 'laboon_addadha_admin'};
const loopback = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/;

function cookieValue(request, name) {
  return request.headers.cookie?.split(';').map(value => value.trim())
    .find(value => value.startsWith(name + '='))?.slice(name.length + 1);
}

function json(response, status, value) {
  response.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
  response.end(JSON.stringify(value));
}

async function call(endpoint, credentials, callable, data) {
  const result = await fetch(endpoint + '/' + callable, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Authorization: credentials.authorization},
    body: JSON.stringify({data: {...data, sessionSecret: credentials.sessionSecret}}),
    signal: AbortSignal.timeout(8000),
  });
  const body = await result.json();
  return result.ok ? body : {error:body.error};
}

export function addadhaLocalPlugin(config, {
  directory = fileURLToPath(new URL('../../../../.local/addadha/', import.meta.url)),
} = {}) {
  if (!config.emulators || config.projectId !== localProject) throw Error('Addadha requires local Laboon emulators.');
  const endpoint = `http://127.0.0.1:${config.localFunctionsPort ?? 5001}/${localProject}/${config.functionsRegion}`;
  let runtime;
  let opening;
  const sessions = new Map();
  const matches = new Map();
  function credentialsFor(request, scope) {
    const id = cookieValue(request, scopeCookie[scope]);
    const session = sessions.get(id);
    return session?.expiresAt > Date.now() ? session : null;
  }
  async function authorize(credentials, scope, allowMatch) {
    let claims;
    try { claims = JSON.parse(Buffer.from(credentials.authorization.split('.')[1], 'base64url')); }
    catch { return null; }
    const {sub,exp} = claims ?? {};
    if (typeof sub !== 'string' || !sub || !Number.isFinite(exp)) return null;
    if (scope === 'admin') {
      const {result} = await call(endpoint,credentials,'getAdminGame',{gameId:'addadha'});
      return result?.id === 'addadha' && result.canEdit === true ? {owner:sub,role:'admin',expiresAt:exp*1000} : null;
    }
    const sessionId = allowMatch ? matches.get(sub)?.sessionId : undefined;
    if (sessionId) {
      const {result} = await call(endpoint,credentials,'getGameSession',{sessionId});
      if (result?.gameId === 'addadha' && result.owner && result.status === 'active') {
        return {owner:sub,role:'owner',expiresAt:exp*1000,activeMatch:sessionId};
      }
    }
    // The callable must validate the token and platform session before its subject is used.
    const {result} = await call(endpoint,credentials,'getPlayableGame',{gameId:'addadha'});
    return result?.id === 'addadha' ? {owner:sub,role:'owner',expiresAt:exp*1000} : null;
  }
  async function resolvePrincipal(request, scope, path) {
    const session = credentialsFor(request, scope);
    if (!session) return null;
    const allowMatch = /^\/api\/(?:me|rooms|individual|catalog)(?:\/|$)/.test(path);
    return authorize(session, scope, allowMatch);
  }
  const lifecycle = {
    async start(request, owner, operationId) {
      const credentials = credentialsFor(request,'play');
      const {result,error} = await call(endpoint,credentials,'createGameSession',{gameId:'addadha',operationId});
      if (result?.status !== 'active' || !result.owner || result.gameId !== 'addadha') {
        throw Error(error?.message || 'تعذّر بدء محاولة عدّدها.');
      }
      matches.set(owner,{sessionId:result.sessionId,expiresAt:result.expiresAt});
      return {sessionId:result.sessionId,expiresAt:result.expiresAt};
    },
    async finish(request, owner, sessionId, action) {
      if (!sessionId) return;
      const credentials = credentialsFor(request,'play');
      const {result} = await call(endpoint,credentials,'getGameSession',{sessionId});
      if (result?.gameId !== 'addadha' || !result.owner) throw Error('تعذّر التحقق من مباراة عدّدها.');
      if (result.status === 'active') {
        const {error} = await call(endpoint,credentials,'finishGameSession',{sessionId,action});
        if (error) throw Error(error.message || 'تعذّر إغلاق مباراة عدّدها.');
      }
      matches.delete(owner);
    },
  };

  return {
    name: 'laboon-addadha-local',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(gameBase, async (request, response) => {
        try {
          if (!loopback.test(request.headers.host ?? '') ||
              !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress)) {
            return json(response, 403, {error: 'عدّدها متاحة محليًا فقط.'});
          }
          const origin = 'http://' + request.headers.host;
          const url = new URL(origin + (request.url || '/'));
          if(!/^\/[a-zA-Z0-9._/-]*$/.test(url.pathname))return json(response,404,{error:'المسار غير موجود.'});
          const scope = url.pathname === '/admin' || url.pathname.startsWith('/admin/api/') ||
            url.pathname === '/admin/session' ? 'admin' : 'play';
          if (url.pathname === '/session' || url.pathname === '/admin/session') {
            if (request.method !== 'POST' || request.headers.origin !== origin) {
              return json(response, 403, {error: 'مصدر الطلب غير مسموح.'});
            }
            const authorization = request.headers.authorization;
            const sessionSecret = request.headers['x-laboon-session'];
            if (!/^Bearer [\w.-]{20,4096}$/.test(authorization ?? '') ||
                !/^[a-f0-9]{64}$/.test(sessionSecret ?? '')) {
              return json(response, 401, {error: 'سجّل الدخول إلى لعبون أولًا.'});
            }
            const credentials = {authorization, sessionSecret};
            const principal = await authorize(credentials, scope, true);
            if (!principal) return json(response, 403, {error: 'لا توجد صلاحية لهذا المسار في عدّدها.'});
            const now = Date.now();
            for (const [id, session] of sessions) if (session.expiresAt <= now) sessions.delete(id);
            for (const [owner, match] of matches) if (match.expiresAt <= now) matches.delete(owner);
            if (sessions.size >= 1000) return json(response, 503, {error: 'تعذر فتح جلسة محلية إضافية.'});
            const id = randomBytes(32).toString('base64url');
            sessions.set(id, {...credentials, expiresAt: Math.min(now + oneHour, principal.expiresAt)});
            response.setHeader('Set-Cookie',
              `${scopeCookie[scope]}=${id}; HttpOnly; SameSite=Strict; Path=${gameBase}; Max-Age=3600`);
            return json(response, 200, {ok: true});
          }
          if (scope === 'admin' && url.pathname.startsWith('/admin/api/')) {
            url.pathname = url.pathname.slice('/admin'.length);
            // An admin-only bridge cannot host or control a match.
            if (/^\/api\/(?:rooms|individual)(?:\/|$)/.test(url.pathname)) {
              return json(response, 403, {error: 'افتح اللعبة من ألعابي لإدارة المباراة.'});
            }
          }
          opening ??= openLocalStore(directory).then(store => (runtime = createRuntime({store, resolvePrincipal, lifecycle})))
            .catch(error => { opening = undefined; throw error; });
          (await opening).handle(request, response, url, origin, scope);
        } catch {
          if (!response.headersSent) json(response, 503, {error: 'تعذر الاتصال بخدمات لعبون المحلية.'});
          else response.end();
        }
      });
      server.httpServer?.once('close', () => runtime?.close());
    },
    closeBundle() {
      runtime?.close();
    },
  };
}
