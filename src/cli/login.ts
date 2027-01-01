import axios from 'axios';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { startOAuthFlow } from './oauth';
import { toPlainText } from '@utils/formatters';
import { ask, maskToken, printable, validateHttpUrl, warnIfInsecure } from './shared';

export async function testJwtLogin(authUrl: string): Promise<void> {
  warnIfInsecure(authUrl);
  const { username, password } = await ask<{ username: string; password: string }>([
    { type: 'input', name: 'username', message: 'Username:' },
    { type: 'password', name: 'password', message: 'Password:', mask: '*' },
  ]);

  try {
    const res = await axios.post(authUrl, { username, password }, { timeout: 15000 });
    const data = res.data?.data?.token ? res.data.data : res.data;
    console.log('✅ JWT Login successful');
    console.log('Token:', printable(maskToken(data?.token)));
    if (data?.user_display_name) console.log('User:', printable(data.user_display_name));
  } catch (err: any) {
    const message = err.response?.data?.message;
    console.error(
      '❌ JWT Login failed:',
      printable(typeof message === 'string' ? toPlainText(message) : err.message)
    );
    process.exitCode = 1;
  }
}

export async function runLogin() {
  const envPath = path.resolve(process.cwd(), '.env');
  let existingJwtUrl = '';
  if (fs.existsSync(envPath)) {
    const env = dotenv.parse(fs.readFileSync(envPath));
    existingJwtUrl = env.REACT_APP_JWT_AUTH_URL || '';
  }

  const { method } = await ask<{ method: string }>([
    {
      type: 'select',
      name: 'method',
      message: 'Select login method:',
      choices: ['JWT', 'OAuth'],
    },
  ]);

  if (method === 'JWT') {
    const { authUrl } = await ask<{ authUrl: string }>([
      {
        type: 'input',
        name: 'authUrl',
        message: 'JWT Auth URL:',
        default: existingJwtUrl || 'http://localhost/wp-json/jwt-auth/v1/token',
        validate: validateHttpUrl,
      },
    ]);
    await testJwtLogin(authUrl);
  } else if (method === 'OAuth') {
    await startOAuthFlow();
  }
}
