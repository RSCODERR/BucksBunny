/**
 * Keeps BucksBunny awake. Run by Cloudflare on the schedule in wrangler.toml.
 *
 * Render stops a free server after 15 minutes without requests, and free MongoDB Atlas and
 * Upstash Redis databases are shut down after weeks without use. Each request to
 * /health/ready keeps the server running and makes it use both databases.
 * It cannot restart an Atlas cluster that is already paused: press Resume in Atlas for that.
 */

const ATTEMPTS = 5; // At most 8.5 minutes in total, so a run ends before the next one starts
const ATTEMPT_TIMEOUT_MS = 90_000; // Render needs about a minute to start a sleeping server
const PAUSE_MS = 15_000;

export async function wakeUp(apiBaseUrl, { attempts = ATTEMPTS, pauseMs = PAUSE_MS } = {}) {
  if (!apiBaseUrl) throw new Error('API_BASE_URL is not set');
  const url = `${apiBaseUrl.replace(/\/+$/, '')}/health/ready`;

  let lastProblem = '';
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS) });
      const body = await response.json().catch(() => null);
      const { database, redis } = body?.data ?? {};

      if (response.ok && database === 'ok' && redis !== 'unavailable') {
        console.log(`Awake after ${attempt} attempt(s). Database: ${database}, Redis: ${redis}`);
        return;
      }
      lastProblem = `HTTP ${response.status}, database: ${database}, Redis: ${redis}`;
    } catch (error) {
      lastProblem = error.message;
    }
    console.warn(`Attempt ${attempt} of ${attempts} failed: ${lastProblem}`);
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, pauseMs));
  }

  // Throwing marks the run as failed in the Cloudflare dashboard
  throw new Error(`BucksBunny did not wake up: ${lastProblem}`);
}

export default {
  async scheduled(_event, env) {
    await wakeUp(env.API_BASE_URL);
  },
};
