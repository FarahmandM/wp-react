import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import axios from 'axios';

const REQUIRED_KEYS = [
  'REACT_APP_WP_REST_URL',
  'REACT_APP_WP_GRAPHQL_URL',
  'REACT_APP_JWT_AUTH_URL',
] as const;

export async function checkEnv(): Promise<void> {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) {
    console.error('❌ .env file not found. Run `wp-react-cli init` first.');
    process.exitCode = 1;
    return;
  }

  const env = dotenv.parse(fs.readFileSync(envPath));

  const missing = REQUIRED_KEYS.filter((k) => !env[k]);
  if (missing.length) {
    console.error('❌ Missing required keys in .env:', missing.join(', '));
    process.exitCode = 1;
    return;
  }

  console.log('🔍 Checking endpoints...\n');

  const results = await Promise.all(
    REQUIRED_KEYS.map(async (k): Promise<boolean> => {
      const url = env[k];
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error();
      } catch {
        console.error(`❌ ${k} is not a valid http(s) URL`);
        return false;
      }
      try {
        // The JWT token route only accepts POST: WordPress answers GET with 404 (`rest_no_route`)
        // even when the plugin is active. An empty POST (no credentials) gets 400/403 instead.
        const res =
          k === 'REACT_APP_JWT_AUTH_URL'
            ? await axios.post(url, {}, { timeout: 10000, maxRedirects: 0 })
            : await axios.get(url, { timeout: 10000, maxRedirects: 3 });
        console.log(`✅ ${k} reachable (Status: ${res.status})`);
        return true;
      } catch (error: any) {
        if (error.response) {
          const status = error.response.status;
          if (status === 404) {
            console.warn(`⚠️  ${k} reachable, but endpoint not found (404). Is the plugin active?`);
            return false;
          }
          // 400/401/403/405 still prove the endpoint exists (e.g. GraphQL without a query,
          // JWT endpoint that only accepts POST).
          console.log(`✅ ${k} reachable (Server responded with ${status})`);
          return true;
        }
        console.error(
          error.request
            ? `❌ ${k} is not reachable (No response from server)`
            : `❌ ${k} error: ${error.message}`
        );
        return false;
      }
    })
  );

  if (results.some((ok) => !ok)) process.exitCode = 1;
}
