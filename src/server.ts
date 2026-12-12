import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { ensureSampleData } from './scripts/seedHelpers.js';

const app = createApp();

async function bootstrap() {
  const { usedEmbedded } = await connectDatabase();

  if (usedEmbedded) {
    await ensureSampleData();
  }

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

if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
  bootstrap().catch((err) => {
    console.error('Failed to start backend server:', err);
    process.exit(1);
  });
}

export default app;
