// Waits until the local stack answers, then prints where everything is. Used by `pnpm local`.
const targets = [
  ['API', 'http://localhost:3001/health'],
  ['Web app', 'http://localhost:3000'],
  ['Landing', 'http://localhost:3002'],
  ['Explorer', 'http://localhost:3003'],
];
const deadline = Date.now() + 10 * 60_000;

for (const [name, url] of targets) {
  process.stdout.write(`Waiting for ${name} (${url}) `);
  for (;;) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (res.status < 500) break;
    } catch {
      // not up yet
    }
    if (Date.now() > deadline) {
      console.error(`\n${name} did not come up. Check: docker compose logs ${{ API: 'api', Landing: 'landing', Explorer: 'explorer' }[name] ?? 'web'}`);
      process.exit(1);
    }
    process.stdout.write('.');
    await new Promise((r) => setTimeout(r, 3000));
  }
  console.log(' up');
}

console.log(`
QuickLend local stack is running:
  Web app   http://localhost:3000
  API docs  http://localhost:3001/docs
  Landing   http://localhost:3002
  Explorer  http://localhost:3003
  Anvil RPC http://localhost:8545 (chain id 31337)

Wallet: import Anvil account #0 (0xf39F...2266) into your wallet and add the network above.
Stop with: pnpm local:down`);
