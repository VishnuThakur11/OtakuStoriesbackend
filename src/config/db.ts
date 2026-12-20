import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { env } from './env.js';

mongoose.set('strictQuery', true);

type EmbeddedMongoServer = {
  getUri: () => string;
  stop: () => Promise<boolean>;
};

let embeddedServer: EmbeddedMongoServer | null = null;
let connectPromise: Promise<{ usedEmbedded: boolean }> | null = null;

/**
 * Connects Mongoose to MongoDB, falling back to a persistent embedded MongoDB
 * instance in development if no local MongoDB daemon is listening on localhost.
 */
export async function connectDatabase(uri: string = env.MONGODB_URI): Promise<{
  usedEmbedded: boolean;
}> {
  if (mongoose.connection.readyState === 1) {
    return { usedEmbedded: Boolean(embeddedServer) };
  }

  if (connectPromise) {
    return connectPromise;
  }

  const isLocalUri = uri.includes('127.0.0.1') || uri.includes('localhost');

  connectPromise = (async () => {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: isLocalUri ? 2500 : 10000,
      });
      return { usedEmbedded: false };
    } catch (err) {
      if (env.NODE_ENV !== 'development' || !isLocalUri) {
        throw err;
      }

      const dbPath = path.resolve(process.cwd(), '.mongodb-data');
      fs.mkdirSync(dbPath, { recursive: true });

      const mongoMemoryPkg = 'mongodb-memory-server';
      const { MongoMemoryServer } = (await import(mongoMemoryPkg)) as {
        MongoMemoryServer: {
          create: (opts: unknown) => Promise<EmbeddedMongoServer>;
        };
      };
      embeddedServer = await MongoMemoryServer.create({
        instance: {
          dbPath,
          storageEngine: 'wiredTiger',
        },
      });

      await mongoose.connect(embeddedServer.getUri());
      console.log(
        `No local MongoDB daemon on ${uri} — running persistent embedded MongoDB in ${dbPath}`
      );
      return { usedEmbedded: true };
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

/**
 * Gracefully disconnects Mongoose and stops any embedded MongoDB dev server.
 */
export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (embeddedServer) {
    await embeddedServer.stop();
    embeddedServer = null;
  }
}
