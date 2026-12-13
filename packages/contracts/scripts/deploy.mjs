#!/usr/bin/env node
// Deploys QuickLend to a network defined in deployments/config/<network>.json.
//
//   pnpm contracts:deploy base-sepolia            # broadcast + verify
//   pnpm contracts:deploy base-sepolia --dry-run  # simulate only
//
// Signer: DEPLOYER_ACCOUNT (a Foundry keystore created with `cast wallet import <name> --interactive`)
// is preferred. PRIVATE_KEY is accepted as a fallback for CI. Values are read from
// packages/contracts/.env when present.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

// Public RPC fallbacks for foundry.toml's rpc_endpoints; set your own in .env for reliability.
const DEFAULT_RPC = {
  BASE_SEPOLIA_RPC_URL: 'https://sepolia.base.org',
  SEPOLIA_RPC_URL: 'https://ethereum-sepolia-rpc.publicnode.com',
  BSC_TESTNET_RPC_URL: 'https://bsc-testnet-rpc.publicnode.com',
};
for (const [key, url] of Object.entries(DEFAULT_RPC)) process.env[key] ||= url;

const RPC_ALIASES = {
  local: 'localhost',
  'base-sepolia': 'base_sepolia',
  sepolia: 'sepolia',
  'bsc-testnet': 'bsc_testnet',
};

const [network, ...flags] = process.argv.slice(2);
if (!network || !RPC_ALIASES[network]) {
  console.error(`Usage: deploy.mjs <${Object.keys(RPC_ALIASES).join('|')}> [--dry-run]`);
  process.exit(1);
}
const dryRun = flags.includes('--dry-run');

const args = ['script', 'script/Deploy.s.sol:DeployScript', '--rpc-url', RPC_ALIASES[network]];
if (!dryRun) args.push('--broadcast');

if (network === 'local') {
  // Anvil account #0, publicly known test key. Local chain only.
  args.push('--private-key', '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80');
} else if (process.env.DEPLOYER_ACCOUNT) {
  args.push('--account', process.env.DEPLOYER_ACCOUNT);
} else if (process.env.PRIVATE_KEY) {
  console.warn('Using PRIVATE_KEY from the environment; prefer a keystore via DEPLOYER_ACCOUNT.');
  args.push('--private-key', process.env.PRIVATE_KEY);
} else if (!dryRun) {
  console.error('Set DEPLOYER_ACCOUNT (Foundry keystore name) or PRIVATE_KEY in packages/contracts/.env');
  process.exit(1);
}

if (network !== 'local' && !dryRun) {
  if (process.env.ETHERSCAN_API_KEY) args.push('--verify');
  else console.warn('ETHERSCAN_API_KEY not set: contracts will not be verified.');
}

const run = (cmd, cmdArgs) => {
  const res = spawnSync(cmd, cmdArgs, { cwd: root, stdio: 'inherit', env: { ...process.env, NETWORK: network } });
  if (res.status !== 0) process.exit(res.status ?? 1);
};

run('forge', args);
if (!dryRun && network !== 'local') {
  run('node', ['scripts/export-deployments.mjs']);
  console.log(`\nDone. Commit packages/contracts/deployments/ and set NEXT_PUBLIC_CHAIN_ID / CHAIN_ID for ${network}.`);
}
