import fs from 'node:fs';
import path from 'node:path';
import axios from 'axios';
import dotenv from 'dotenv';
import { testJwtLogin } from './login';
import {
  ask,
  validateEnvFileName,
  validateHttpUrl,
  validateTtl,
  warnIfInsecure,
  writeEnvFile,
} from './shared';

interface EnvAnswers {
  REACT_APP_WP_REST_URL: string;
  REACT_APP_WP_GRAPHQL_URL: string;
  REACT_APP_JWT_AUTH_URL: string;
  REACT_APP_CACHE_TTL: string;
  authType?: string;
  envTarget: string;
}

const askEnvConfig = async (): Promise<EnvAnswers> => {
  const envFilePath = path.resolve(process.cwd(), '.env');
  let existingEnv: Record<string, string> = {};
  if (fs.existsSync(envFilePath)) {
    existingEnv = dotenv.parse(fs.readFileSync(envFilePath));
  }

  return ask<EnvAnswers>([
    {
      type: 'input',
      name: 'REACT_APP_WP_REST_URL',
      message: 'WordPress REST API root URL:',
      default: existingEnv.REACT_APP_WP_REST_URL || 'http://localhost/wp-json',
      validate: validateHttpUrl,
    },
    {
      type: 'input',
      name: 'REACT_APP_WP_GRAPHQL_URL',
      message: 'WordPress GraphQL endpoint:',
      default: existingEnv.REACT_APP_WP_GRAPHQL_URL || 'http://localhost/graphql',
      validate: validateHttpUrl,
    },
    {
      type: 'input',
      name: 'REACT_APP_JWT_AUTH_URL',
      message: 'JWT Auth endpoint:',
      default: existingEnv.REACT_APP_JWT_AUTH_URL || 'http://localhost/wp-json/jwt-auth/v1/token',
      validate: validateHttpUrl,
    },
    {
      type: 'input',
      name: 'REACT_APP_CACHE_TTL',
      message: 'Cache TTL (ms):',
      default: existingEnv.REACT_APP_CACHE_TTL || '300000',
      validate: validateTtl,
    },
    {
      type: 'select',
      name: 'authType',
      message: 'Test authentication with:',
      choices: ['Skip', 'JWT Login', 'OAuth Login'],
    },
    {
      type: 'input',
      name: 'envTarget',
      message: 'Save to which env file? (e.g. .env, .env.development, .env.production)',
      default: '.env',
      validate: validateEnvFileName,
    },
  ]);
};

const checkReachable = async (url: string, label: string) => {
  warnIfInsecure(url);
  try {
    const res = await axios.get(url, { timeout: 10000, maxRedirects: 3 });
    console.log(`✅ ${label} reachable (${res.status})`);
  } catch (err: any) {
    if (err.response) {
      console.log(`✅ ${label} reachable (Server responded with ${err.response.status})`);
    } else {
      console.error(`❌ ${label} unreachable: ${err.message}`);
    }
  }
};

export async function runInit(args: string[]) {
  console.log('🔧 wp-react CLI Configurator\n');

  const vars = await askEnvConfig();
  const isDryRun = args.includes('--dry-run');
  const targetPath = path.resolve(process.cwd(), vars.envTarget || '.env');

  const envVars = {
    REACT_APP_WP_REST_URL: vars.REACT_APP_WP_REST_URL,
    REACT_APP_WP_GRAPHQL_URL: vars.REACT_APP_WP_GRAPHQL_URL,
    REACT_APP_JWT_AUTH_URL: vars.REACT_APP_JWT_AUTH_URL,
    REACT_APP_CACHE_TTL: vars.REACT_APP_CACHE_TTL,
  };

  await checkReachable(envVars.REACT_APP_WP_REST_URL, 'REST URL');
  await checkReachable(envVars.REACT_APP_WP_GRAPHQL_URL, 'GraphQL URL');

  if (vars.authType === 'JWT Login') {
    await testJwtLogin(envVars.REACT_APP_JWT_AUTH_URL);
  } else if (vars.authType === 'OAuth Login') {
    console.log('ℹ️  Run `wp-react-cli login` and choose OAuth to test an OAuth flow.');
  }

  writeEnvFile(targetPath, envVars, isDryRun);
}
