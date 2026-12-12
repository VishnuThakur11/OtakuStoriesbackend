import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { ensureSampleData } from './seedHelpers.js';

async function run() {
  await connectDatabase();
  await ensureSampleData();
  console.log('Seeded sample novel & demo accounts.');
  await disconnectDatabase();
}

run().catch((err) => {
  console.error('Failed to seed sample data:', err);
  process.exit(1);
});
