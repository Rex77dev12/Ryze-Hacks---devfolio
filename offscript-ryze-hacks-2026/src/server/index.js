// Entry point: `npm start`. Reads configuration from environment variables
// only (see .env.example). No secret is ever written to the repository.
import { createApp } from './app.js';
import { createRemoteProvider } from '../tutor/remote.js';

const env = process.env;
const provider = await createRemoteProvider(env);
if (!env.OFFSCRIPT_SECRET) console.warn('OFFSCRIPT_SECRET is not set: using a random secret, so sessions end when the server restarts.');
console.log(provider ? 'Coach: AI provider configured (built-in hints as fallback).' : 'Coach: built-in hints (no AI provider configured).');

const { server } = createApp({ env, provider });
const port = Number(env.PORT || 3000);
const host = env.HOST || '127.0.0.1';
server.listen(port, host, () => console.log(`OFFSCRIPT running at http://${host}:${port}`));
