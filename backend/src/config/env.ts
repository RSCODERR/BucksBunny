import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from .env file
dotenv.config();

export interface EnvConfig {
  PORT: number;
  NODE_ENV: 'development' | 'production' | 'test';
  MONGODB_URI: string;
  CORS_ORIGIN: string;
  BREVO_API_KEY: string;
  BREVO_SENDER_EMAIL: string;
  BREVO_SENDER_NAME: string;
  AUTH_SECRET: string;
  /** Optional. Without it, saved AI answers and usage limits live in memory. */
  REDIS_URL: string;
  /** Number of proxies in front of this server. 0 when browsers connect directly. */
  TRUST_PROXY_HOPS: number;
  AI_USER_LIMIT_10_MIN: number;
  AI_USER_LIMIT_DAY: number;
  AI_APP_LIMIT_MINUTE: number;
  AI_APP_LIMIT_DAY: number;
}

function readWholeNumber(name: string, defaultValue: number): number {
  const raw = (process.env[name] || '').trim();
  if (!raw) return defaultValue;
  if (!/^\d+$/.test(raw)) {
    throw new Error(`[Configuration Error] ${name} must be a whole number of 0 or more.`);
  }
  return Number(raw);
}

function validateEnv(): EnvConfig {
  const missingVars: string[] = [];

  const rawMongoUri = process.env.MONGODB_URI;
  if (!rawMongoUri || rawMongoUri.trim() === '') {
    missingVars.push('MONGODB_URI');
  }

  const rawCorsOrigin = process.env.CORS_ORIGIN;
  if (!rawCorsOrigin || rawCorsOrigin.trim() === '') {
    missingVars.push('CORS_ORIGIN');
  }

  const rawAuthSecret = process.env.AUTH_SECRET;
  if (!rawAuthSecret || rawAuthSecret.trim() === '') {
    missingVars.push('AUTH_SECRET');
  }

  // Without it nobody can verify an account or reset a password
  if (process.env.NODE_ENV === 'production' && !(process.env.BREVO_API_KEY || '').trim()) {
    missingVars.push('BREVO_API_KEY');
  }

  if (missingVars.length > 0) {
    const errorDetails = missingVars.map((varName) => {
      switch (varName) {
        case 'MONGODB_URI':
          return '  - MONGODB_URI: MongoDB connection string (e.g. mongodb://localhost:27017/bucksbunny)';
        case 'CORS_ORIGIN':
          return '  - CORS_ORIGIN: Allowed frontend origin URL (e.g. http://localhost:5173)';
        case 'AUTH_SECRET':
          return '  - AUTH_SECRET: Strong random signing secret (generate with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))")';
        case 'BREVO_API_KEY':
          return '  - BREVO_API_KEY: Brevo API key for verification and password reset emails (required in production)';
        default:
          return `  - ${varName}`;
      }
    }).join('\n');

    throw new Error(
      `\n=======================================================\n` +
      `[Configuration Error] Missing required environment variable(s):\n` +
      `${errorDetails}\n\n` +
      `Please create or update your backend/.env file from backend/.env.example.\n` +
      `=======================================================\n`
    );
  }

  const rawPort = process.env.PORT || '5000';
  const parsedPort = parseInt(rawPort, 10);
  if (isNaN(parsedPort) || parsedPort <= 0 || parsedPort > 65535) {
    throw new Error(`[Configuration Error] Invalid PORT specified: "${rawPort}". Must be a valid port number between 1 and 65535.`);
  }

  const validEnvironments = ['development', 'production', 'test'] as const;
  const rawEnv = (process.env.NODE_ENV || 'development') as EnvConfig['NODE_ENV'];
  if (!validEnvironments.includes(rawEnv)) {
    throw new Error(
      `[Configuration Error] Invalid NODE_ENV "${rawEnv}". Expected one of: ${validEnvironments.join(', ')}.`
    );
  }

  const trimmedAuthSecret = rawAuthSecret!.trim();
  if (trimmedAuthSecret.length < 32) {
    throw new Error(
      '[Configuration Error] AUTH_SECRET must be at least 32 characters long. Generate a strong secret with crypto.randomBytes(32).toString("hex").'
    );
  }

  const redisUrl = (process.env.REDIS_URL || '').trim();
  if (redisUrl && !/^rediss?:\/\//.test(redisUrl)) {
    // The value holds a password, so it is never included in the message
    throw new Error('[Configuration Error] REDIS_URL must start with redis:// or rediss://.');
  }

  return {
    PORT: parsedPort,
    NODE_ENV: rawEnv,
    MONGODB_URI: rawMongoUri!.trim(),
    CORS_ORIGIN: rawCorsOrigin!.trim(),
    BREVO_API_KEY: (process.env.BREVO_API_KEY || '').trim(),
    BREVO_SENDER_EMAIL: (process.env.BREVO_SENDER_EMAIL || 'bucksbunnyft@gmail.com').trim(),
    BREVO_SENDER_NAME: (process.env.BREVO_SENDER_NAME || 'BucksBunny').trim(),
    AUTH_SECRET: trimmedAuthSecret,
    REDIS_URL: redisUrl,
    TRUST_PROXY_HOPS: readWholeNumber('TRUST_PROXY_HOPS', 0),
    AI_USER_LIMIT_10_MIN: readWholeNumber('AI_USER_LIMIT_10_MIN', 5),
    AI_USER_LIMIT_DAY: readWholeNumber('AI_USER_LIMIT_DAY', 12),
    AI_APP_LIMIT_MINUTE: readWholeNumber('AI_APP_LIMIT_MINUTE', 4),
    AI_APP_LIMIT_DAY: readWholeNumber('AI_APP_LIMIT_DAY', 100),
  };
}

export const env: EnvConfig = validateEnv();
