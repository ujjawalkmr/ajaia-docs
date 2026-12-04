import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openDatabase } from './db.js';
import { seedWelcomeDocument } from './seed.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const db = openDatabase(process.env.DATABASE_PATH || `${root}data/app.db`);
seedWelcomeDocument(db);
const port = Number(process.env.PORT) || 3000;

createApp({ db, publicDir: `${root}public` }).listen(port, () => {
  console.log(`Ajaia Docs running on http://localhost:${port}`);
});
