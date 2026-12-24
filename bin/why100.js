#!/usr/bin/env node
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { CURRENCIES, PROVIDERS, toProvider } from '../src/rules.js';
import { scanPath } from '../src/files.js';
import { amounts, explain, report } from '../src/render.js';

const HELP = `why100: find the code that charges 100 times too much, or too little

Usage
  why100 [folder or file]      check your code (default: this folder)
  why100 500 XOF               what to send to each provider to charge 500 XOF

Options
  --provider <name>   your payment provider, when the code does not say: ${Object.keys(PROVIDERS).join(', ')}
  --tests             check test files too
  --json              print JSON
  -h, --help          this text

To skip a line, put why100-ignore in a comment on it or just above.
Exit code: 0 nothing found, 1 something to check, 2 wrong option or file.
why100 only reads files on your computer. It sends nothing.`;

function main(argv) {
  const { values: o, positionals: a } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { provider: { type: 'string' }, tests: { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
  });
  if (o.help) { console.log(HELP); return 0; }
  if (o.provider && !Object.hasOwn(PROVIDERS, o.provider)) throw new Error(`unknown provider "${o.provider}". Known: ${Object.keys(PROVIDERS).join(', ')}`);

  if (a.length === 2) {
    const [amount, currency] = /^\d/.test(a[0]) ? a : [a[1], a[0]];
    if (!CURRENCIES.has(currency.toUpperCase())) throw new Error(`"${currency}" is not a currency code like XOF or JPY`);
    if (!/^\d+(\.\d+)?$/.test(amount)) throw new Error(`"${amount}" is not an amount like 500 or 10.99`);
    if (o.json) {
      const each = Object.keys(PROVIDERS).map((p) => { try { return [p, toProvider(amount, currency, p)]; } catch { return [p, null]; } });
      console.log(JSON.stringify(Object.fromEntries(each), null, 2));
    } else console.log(`\n${amounts(amount, currency)}\n`);
    return 0;
  }
  if (a.length > 2) throw new Error('give one folder, or an amount and a currency');
  const target = a[0] ?? '.';
  if (!fs.existsSync(target)) throw new Error(`"${target}" does not exist`);
  const result = scanPath(target, { tests: o.tests, provider: o.provider });
  if (o.json) console.log(JSON.stringify({ ...result, findings: result.findings.map((f) => ({ ...f, message: explain(f) })) }, null, 2));
  else console.log(`\n${report(result)}\n`);
  return result.findings.length ? 1 : 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (e) {
  console.error(`why100: ${e.message}`);
  process.exitCode = 2;
}
