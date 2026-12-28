import { ChildProcess, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';

export interface TestDatabase {
  uri: string;
  stop: () => Promise<void>;
}

function findMongod(): string {
  const configured = process.env.MONGOD_PATH;
  if (configured) {
    if (existsSync(configured)) return configured;
    throw new Error(`MONGOD_PATH points to a file that does not exist: ${configured}`);
  }
  if (spawnSync('mongod', ['--version']).status === 0) return 'mongod';

  const windowsFolder = 'C:/Program Files/MongoDB/Server';
  if (existsSync(windowsFolder)) {
    for (const version of readdirSync(windowsFolder).sort().reverse()) {
      const file = path.join(windowsFolder, version, 'bin', 'mongod.exe');
      if (existsSync(file)) return file;
    }
  }
  throw new Error(
    'The balance tests need MongoDB Community Server installed on this computer. ' +
      'If it is installed somewhere unusual, set MONGOD_PATH to the mongod program.'
  );
}

function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() => resolve((address as { port: number }).port));
    });
  });
}

/** Starts an empty MongoDB in a temporary folder. It is a replica set, because balance changes need transactions. */
export async function startTestDatabase(): Promise<TestDatabase> {
  const port = await findFreePort();
  const folder = mkdtempSync(path.join(tmpdir(), 'bucksbunny-test-'));
  let output = '';

  const server: ChildProcess = spawn(findMongod(), [
    '--dbpath', folder,
    '--port', String(port),
    '--bind_ip', '127.0.0.1',
    '--replSet', 'tests',
    '--oplogSize', '50',
    '--wiredTigerCacheSizeGB', '0.25',
    '--setParameter', 'enableTestCommands=1', // Lets a test make one database write fail
  ]);
  server.stdout?.on('data', (chunk) => { output = (output + chunk).slice(-3000); });
  server.stderr?.on('data', (chunk) => { output = (output + chunk).slice(-3000); });
  const exited = new Promise<void>((resolve) => server.once('close', () => resolve()));
  const killServer = () => server.kill();
  process.once('exit', killServer);

  const stop = async (): Promise<void> => {
    process.off('exit', killServer);
    server.kill();
    await exited;
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };

  const client = new mongoose.mongo.MongoClient(`mongodb://127.0.0.1:${port}/?directConnection=true`, {
    serverSelectionTimeoutMS: 20000,
  });
  try {
    await client.connect();
    const admin = client.db('admin');
    await admin.command({
      replSetInitiate: { _id: 'tests', members: [{ _id: 0, host: `127.0.0.1:${port}` }] },
    });
    const giveUpAt = Date.now() + 20000;
    while (!(await admin.command({ hello: 1 })).isWritablePrimary) {
      if (Date.now() > giveUpAt) throw new Error('The test database did not become ready.');
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  } catch (error) {
    await stop();
    throw new Error(`Could not start the test database.\n${output}`, { cause: error });
  } finally {
    await client.close();
  }

  return { uri: `mongodb://127.0.0.1:${port}/bucksbunny_tests?replicaSet=tests`, stop };
}
