/**
 * Import this before anything from src/. Values set here win over backend/.env, so tests
 * never use the real database, Redis, email or AI accounts.
 */
Object.assign(process.env, {
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://127.0.0.1:1/unused', // testApp.ts replaces this with a private database
  CORS_ORIGIN: 'http://localhost:5173',
  AUTH_SECRET: 'only-for-automated-tests-'.repeat(2),
  REDIS_URL: '',
  BREVO_API_KEY: '',
  GROQ_API: '',
  GROQ_API_KEY: '',
  TRUST_PROXY_HOPS: '0',
});
