import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

let vite;
let routes;

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  });
  routes = await vite.ssrLoadModule('/src/utils/routes.ts');
});

after(() => vite?.close());

const dashboardPaths = ['/dashboard', '/transactions', '/debts', '/friends', '/budgets', '/insights', '/settings'];
const accountPaths = ['/signin', '/signup', '/verify-email', '/forgot-password', '/reset-password'];

describe('page addresses', () => {
  test('every address opens its own page', () => {
    for (const path of dashboardPaths) assert.equal(routes.pathFor(routes.viewFromPath(path, true)), path);
    for (const path of ['/', ...accountPaths]) assert.equal(routes.pathFor(routes.viewFromPath(path, false)), path);
    for (const path of ['/privacy', '/terms']) {
      assert.equal(routes.pathFor(routes.viewFromPath(path, true)), path);
      assert.equal(routes.pathFor(routes.viewFromPath(path, false)), path);
    }
  });

  test('signed-out visitors are sent to sign in instead of a dashboard page', () => {
    for (const path of dashboardPaths) assert.equal(routes.viewFromPath(path, false).page, 'signin', path);
  });

  test('signed-in users go to the dashboard instead of the landing and account pages', () => {
    for (const path of ['/', ...accountPaths]) {
      assert.deepEqual(routes.viewFromPath(path, true), { page: 'dashboard', tab: 'overview' }, path);
    }
  });

  test('unknown addresses open the home page, and a slash at the end is ignored', () => {
    assert.equal(routes.viewFromPath('/nothing-here', false).page, 'landing');
    assert.equal(routes.viewFromPath('/nothing-here', true).page, 'dashboard');
    assert.equal(routes.viewFromPath('/budgets/', true).tab, 'budgets');
  });

  test('refreshing a code page goes back a step, because the email is no longer known', () => {
    assert.equal(routes.viewOnLoad('/verify-email', false).page, 'signin');
    assert.equal(routes.viewOnLoad('/reset-password', false).page, 'forgot-password');
  });
});
