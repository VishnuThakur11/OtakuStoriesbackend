import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { ensureAdminUser } from './seedHelpers.js';

async function run() {
  await connectDatabase();
  const admin = await ensureAdminUser();
  console.log(`Admin ready: ${admin.email}`);
  await disconnectDatabase();
}

run().catch((err) => {
  console.error('Failed to seed admin:', err);
  process.exit(1);
});
