import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { ensureSampleData } from './scripts/seedHelpers.js';

async function bootstrap() {
  const { usedEmbedded } = await connectDatabase();

  if (usedEmbedded) {
    await ensureSampleData();
  }

  const app = createApp();

  const server = app.listen(env.PORT, () => {
    console.log(`Otaku Story API listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrap().catch((err) => {
  console.error('Failed to start backend server:', err);
  process.exit(1);
});
