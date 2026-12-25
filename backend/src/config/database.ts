import mongoose from 'mongoose';
import { env } from './env';

// Every query made inside connection.transaction() joins that transaction automatically
mongoose.set('transactionAsyncLocalStorage', true);

const READY_STATES: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export const getDatabaseStatus = (): { status: string; isConnected: boolean } => {
  const readyState = mongoose.connection.readyState;
  return {
    status: READY_STATES[readyState] || 'unknown',
    isConnected: readyState === 1,
  };
};

/** Asks the database for a reply, which also counts as use of a free Atlas cluster. */
export const checkDatabase = async (): Promise<'ok' | 'unavailable'> => {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) return 'unavailable';
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<'unavailable'>((resolve) => {
    timer = setTimeout(() => resolve('unavailable'), 5000);
  });
  const ping = mongoose.connection.db.command({ ping: 1 }).then(
    () => 'ok' as const,
    () => 'unavailable' as const
  );
  try {
    // The driver's own timeoutMS option is avoided: it could mix up replies (GHSA-77w5-j825-v4qm)
    return await Promise.race([ping, deadline]);
  } finally {
    clearTimeout(timer);
  }
};

let transactionsSupported = true;

/** False only for a standalone MongoDB during development. Atlas always supports transactions. */
export const canUseTransactions = (): boolean => transactionsSupported;

async function detectTransactionSupport(): Promise<void> {
  if (env.NODE_ENV === 'production') return; // Never save money records without them
  const hello = await mongoose.connection.db!.command({ hello: 1 });
  transactionsSupported = Boolean(hello.setName) || hello.msg === 'isdbgrid';
  if (!transactionsSupported) {
    console.warn(
      '[Database Notice] This local MongoDB is not a replica set, so balance changes are not saved as one unit. Use a replica set or Atlas to test that.'
    );
  }
}

export const connectToDatabase = async (): Promise<typeof mongoose> => {
  if (mongoose.connection.listenerCount('error') === 0) {
    mongoose.connection.on('connected', () => {
      console.log(`[Database] MongoDB connection established successfully.`);
    });

    mongoose.connection.on('error', (err) => {
      if (mongoose.connection.readyState === 1) {
        console.error(`[Database] MongoDB connection error:`, err);
      }
    });

    mongoose.connection.on('disconnected', () => {
      console.warn(`[Database] MongoDB connection disconnected.`);
    });
  }

  try {
    const conn = await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 7000, // Atlas can take over 4 seconds. The app gives up after 8.
    });
    await detectTransactionSupport();
    return conn;
  } catch (error) {
    // Never switch to another database here: accounts and records would seem to disappear
    console.error(
      '[Database] Could not connect to MONGODB_URI. Check your internet connection and, for Atlas, that your IP address is allowed under Network Access.'
    );
    console.error(`[Database] ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
};

export const disconnectFromDatabase = async (): Promise<void> => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log(`[Database] MongoDB connection cleanly closed.`);
  }
};
