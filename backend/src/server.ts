import { Server } from 'http';
import app from './app';
import { env } from './config/env';
import { connectToDatabase, disconnectFromDatabase } from './config/database';
import { connectToRedis, disconnectFromRedis } from './config/redis';
import { purgeExpiredResetCodes, purgeExpiredUnverifiedUsers } from './controllers/auth.controller';

let server: Server | null = null;
let resetCodeCleanupInterval: NodeJS.Timeout | null = null;
let unverifiedUserCleanupInterval: NodeJS.Timeout | null = null;

let databaseRetryTimeout: NodeJS.Timeout | null = null;
const DATABASE_RETRY_MS = 10 * 1000;

/** Connects to MongoDB and starts the cleanup timers, retrying until it succeeds. */
async function connectDatabaseWithRetry(): Promise<void> {
  try {
    await connectToDatabase();
  } catch {
    console.error(`[Server Warning] Could not connect to MongoDB. Trying again in ${DATABASE_RETRY_MS / 1000} seconds.`);
    databaseRetryTimeout = setTimeout(connectDatabaseWithRetry, DATABASE_RETRY_MS);
    return;
  }

  // Purge expired password reset codes and unverified users (> 20 min), now and every 60 seconds
  await purgeExpiredResetCodes();
  await purgeExpiredUnverifiedUsers();
  resetCodeCleanupInterval = setInterval(purgeExpiredResetCodes, 60 * 1000);
  unverifiedUserCleanupInterval = setInterval(purgeExpiredUnverifiedUsers, 60 * 1000);
}

async function startServer(): Promise<void> {
  console.log(`[Server] Starting BucksBunny API in ${env.NODE_ENV} mode...`);

  // Runs in the background: the API works without Redis
  connectToRedis();

  // Wait for the first attempt only. If it fails, keep trying while health checks report it.
  await connectDatabaseWithRetry();

  // Start HTTP Server
  server = app.listen(env.PORT, () => {
    console.log(`[Server] Server is running and listening on port ${env.PORT}`);
    console.log(`[Server] Health check available at: http://localhost:${env.PORT}/api/v1/health`);
    console.log(`[Server] Configured CORS origin: ${env.CORS_ORIGIN}`);
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `\n[Server Error] Port ${env.PORT} is already in use by another process.\n` +
        `If another dev server is running, terminate it before starting a new one.\n`
      );
      process.exit(1);
    } else {
      console.error(`[Server Error]`, err);
      process.exit(1);
    }
  });
}

// Graceful shutdown
async function gracefulShutdown(signal: string): Promise<void> {
  console.log(`\n[Server] Received ${signal}. Initiating graceful shutdown...`);

  if (databaseRetryTimeout) {
    clearTimeout(databaseRetryTimeout);
    databaseRetryTimeout = null;
  }

  if (resetCodeCleanupInterval) {
    clearInterval(resetCodeCleanupInterval);
    resetCodeCleanupInterval = null;
  }

  if (unverifiedUserCleanupInterval) {
    clearInterval(unverifiedUserCleanupInterval);
    unverifiedUserCleanupInterval = null;
  }

  if (server) {
    server.close(async () => {
      console.log(`[Server] HTTP server closed.`);
      try {
        disconnectFromRedis();
        await disconnectFromDatabase();
      } catch (err) {
        console.error(`[Server] Error while disconnecting from database:`, err);
      }
      process.exit(0);
    });
  } else {
    process.exit(0);
  }

  // Force exit after 10 seconds if graceful shutdown takes too long
  setTimeout(() => {
    console.error(`[Server] Forceful shutdown initiated after timeout.`);
    process.exit(1);
  }, 10000);
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  console.error(`[Process] Unhandled Promise Rejection:`, reason);
});

process.on('uncaughtException', (err) => {
  console.error(`[Process] Uncaught Exception:`, err);
  process.exit(1);
});

startServer();
