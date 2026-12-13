#!/usr/bin/env node
import { runInit } from './init';
import { runLogin } from './login';
import { checkEnv } from './check';

const command = process.argv[2];
const args = process.argv.slice(3);

const usage = `🧰 wp-react CLI

Usage:
    wp-react-cli init         Bootstrap .env (or .env.dev, etc.)
    wp-react-cli login        Test login via JWT or OAuth
    wp-react-cli check        Validate REST, GraphQL, and Auth URLs

Flags:
    --dry-run                 Show .env preview only

Examples:
    npx -p wp-react wp-react-cli init --dry-run
    npx -p wp-react wp-react-cli login
    npx -p wp-react wp-react-cli check
`;

(async () => {
  switch (command) {
    case 'init':
      await runInit(args);
      break;
    case 'login':
      await runLogin();
      break;
    case 'check':
      await checkEnv();
      break;
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      console.log(usage);
      break;
    default:
      console.error(`Unknown command: ${command}\n`);
      console.log(usage);
      process.exitCode = 1;
  }
})().catch((err: unknown) => {
  // Ctrl+C inside a prompt
  if (err instanceof Error && err.name === 'ExitPromptError') {
    process.exitCode = 130;
    return;
  }
  console.error('❌', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
