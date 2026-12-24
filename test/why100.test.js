import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decimals, scanPath, scanText, toProvider } from '../src/index.js';
import { withoutComments } from '../src/text.js';

const BIN = fileURLToPath(new URL('../bin/why100.js', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8' });
const STRIPE_LIST = "['BIF','CLP','DJF','GNF','JPY','KMF','KRW','MGA','PYG','RWF','VND','VUV','XAF','XOF','XPF']";

test('amounts: the examples each provider gives on its own page', () => {
  assert.equal(toProvider(10, 'USD', 'stripe'), 1000);
  assert.equal(toProvider(500, 'JPY', 'stripe'), 500);
  assert.equal(toProvider(5, 'ISK', 'stripe'), 500);
  assert.equal(toProvider(5, 'UGX', 'stripe'), 500);
  assert.equal(toProvider(99, 'JPY', 'razorpay'), 99);
  assert.equal(toProvider('99.999', 'KWD', 'razorpay'), 99999);
});

test('amounts: the same currency differs between providers', () => {
  assert.equal(toProvider(500, 'XOF', 'stripe'), 500);
  assert.equal(toProvider(500, 'XOF', 'paystack'), 50000);
  assert.equal(toProvider(100, 'CLP', 'stripe'), 100);
  assert.equal(toProvider(100, 'CLP', 'adyen'), 10000);
  assert.equal(toProvider(5, 'UGX', 'adyen'), 5);
  assert.equal(toProvider(100, 'IDR', 'adyen'), 100);
  assert.equal(toProvider(100, 'IDR', 'stripe'), 10000);
});

test('amounts: PayPal takes text with decimals, except for three currencies', () => {
  assert.equal(toProvider(10, 'USD', 'paypal'), '10.00');
  assert.equal(toProvider('10.5', 'eur', 'paypal'), '10.50');
  for (const c of ['HUF', 'JPY', 'TWD']) assert.equal(toProvider(1000, c, 'paypal'), '1000');
});

test('amounts: no floating point error', () => {
  for (const [a, b] of [['19.99', 1999], ['1.10', 110], ['8.2', 820], ['1.005', null], ['0.29', 29], ['4.35', 435], ['007', 700]]) {
    if (b === null) assert.throws(() => toProvider(a, 'USD', 'stripe'), /2 decimals/);
    else assert.equal(toProvider(a, 'USD', 'stripe'), b);
  }
});

test('amounts: refuses what cannot be charged, and says when it does not know', () => {
  assert.throws(() => toProvider('9.99', 'JPY', 'stripe'), /no decimals/);
  assert.throws(() => toProvider('5.50', 'UGX', 'stripe'), /no decimals/);
  assert.throws(() => toProvider('1.234', 'KWD', 'checkout'), /2 decimals/);
  assert.equal(toProvider('1.23', 'KWD', 'checkout'), 1230);
  assert.throws(() => toProvider('-5', 'USD', 'stripe'), /not an amount/);
  assert.throws(() => toProvider(5, 'USD', 'constructor'), /unknown provider/);
  assert.equal(decimals('stripe', 'KWD'), null);
  assert.equal(toProvider(5, 'XOF', 'paypal'), null);
});

test('list: the right Stripe list is silent', () => {
  assert.deepEqual(scanText(`import Stripe from 'stripe';\nconst ZERO_DECIMAL = new Set(${STRIPE_LIST});`, 'a.js'), []);
});

test('list: UGX and ISK are wrong for Stripe', () => {
  const [f] = scanText(`// Stripe\nconst zeroDecimalCurrencies = ${STRIPE_LIST.replace("'VND'", "'UGX','ISK','VND'")};`, 'a.ts');
  assert.deepEqual([f.kind, f.provider, f.line, f.wrong, f.missing], ['list', 'stripe', 2, ['UGX', 'ISK'], []]);
});

test('list: silent when the code treats the special case on its own', () => {
  const list = STRIPE_LIST.replace("'VND'", "'UGX','VND'");
  assert.deepEqual(scanText(`// stripe\nconst ZERO_DECIMAL = ${list};\nconst TWO_DECIMAL = new Set(['ISK', 'UGX']);`, 'a.js'), []);
  assert.deepEqual(scanText(`// stripe\nif (c === 'UGX') return n * 100;\nconst ZERO_DECIMAL = ${list};`, 'a.js'), []);
  assert.equal(scanText(`// stripe\nconst ZERO_DECIMAL = ${list};\nconst DIVISIBLE_BY_100 = ['HUF', 'UGX'];`, 'a.js').length, 1);
});

test('list: the same list is judged by the rules of its own provider', () => {
  const codes = "['BIF','DJF','GNF','ISK','JPY','KMF','KRW','PYG','RWF','UGX','VUV','VND','XAF','XOF','XPF']";
  assert.deepEqual(scanText(`const checkoutCom = 1; const NO_DECIMALS = ${codes}`, 'checkout.com/a.js'), []);
  assert.deepEqual(scanText(`const NO_DECIMALS = ${codes} // razorpay`, 'a.js')[0].missing, ['CLP']);
  assert.deepEqual(scanText(`const NO_DECIMALS = ${codes} // adyen`, 'a.js')[0].wrong, ['ISK']);
});

test('list: other languages', () => {
  const sources = {
    'a.py': '# stripe\nZERO_DECIMAL_CURRENCIES = {\n    "JPY",  # yen\n    "KRW",\n    "UGX",\n}',
    'b.py': 'STRIPE_ZERO_DECIMAL = frozenset("jpy krw ugx".split())',
    'c.rb': '# stripe\nZERO_DECIMAL = %w[\n  JPY\n  KRW\n  UGX\n].freeze',
    'd.php': "<?php // stripe\n$zero_decimal_currencies = array( 'JPY', 'KRW', 'UGX' );",
    'e.go': '// stripe\nvar zeroDecimal = map[string]bool{"JPY": true, "KRW": true, "UGX": true}',
    'f.kt': '// stripe\nval zeroDecimal = setOf("JPY", "KRW", "UGX")',
    'g.ts': '// stripe\nconst zeroDecimal = [Currency.JPY, Currency.KRW, Currency.UGX]',
    'h.py': '# stripe\nZERO_DECIMAL = [\n  CurrencyCode.JPY.value,\n  CurrencyCode.KRW.value,\n  CurrencyCode.UGX.value]',
  };
  for (const [name, text] of Object.entries(sources)) {
    const f = scanText(text, name);
    assert.equal(f.length, 1, name);
    assert.deepEqual(f[0].wrong, ['UGX'], name);
    assert.ok(f[0].missing.includes('XOF'), name);
  }
});

test('list: two lists side by side stay apart, and retired codes do not cut one', () => {
  const text = `// stripe\nZERO_DECIMAL = %w[${STRIPE_LIST.replace(/[^A-Z,]/g, '').replaceAll(',', ' ')} CLF].freeze\nTWO = %w[ISK UGX].freeze`;
  assert.deepEqual(scanText(text, 'a.rb'), []);
});

test('list: silent on supported currencies, exponent tables and prose', () => {
  for (const text of [
    "const stripeSupported = ['USD','EUR','GBP','JPY','AUD']",
    "const supportedCurrencies = ['JPY','KRW','XOF'] // stripe",
    'const stripeZeroDecimal = { JPY: 0, KRW: 0, KWD: 3 }',
    '"""Stripe zero-decimal: enter 1000 to charge 10 USD, or 10 to charge 10 JPY."""',
  ]) assert.deepEqual(scanText(text, 'a.py'), [], text);
});

test('list: unknown providers are not judged by the rules of another one', () => {
  const kinds = (t) => scanText(t, 'a.js').map((f) => f.kind);
  assert.deepEqual(kinds("const ZERO_DECIMAL = ['CLP','JPY','KRW'] // Paddle"), ['unclear']);
  assert.deepEqual(kinds("const ZERO_DECIMAL = ['CLP','JPY','KRW']"), ['unclear']);
  assert.deepEqual(kinds("const ZERO_DECIMAL = ['CLP','JPY','KRW'] // stripe or adyen"), ['unclear']);
});

test('x100: a currency without cents is an error, a two-decimal one is fine', () => {
  const code = (c) => `await stripe.paymentIntents.create({\n  amount: Math.round(price * 100),\n  currency: '${c}',\n});`;
  assert.deepEqual(scanText(code('usd'), 'a.js'), []);
  assert.deepEqual(scanText(code('ugx'), 'a.js'), []);
  const [f] = scanText(code('xof'), 'a.js');
  assert.deepEqual([f.kind, f.line, f.currencies], ['charge', 2, ['XOF']]);
});

test('x100: right for Paystack, even in XOF', () => {
  assert.deepEqual(scanText("paystack.init({ amount: total * 100, currency: 'XOF' })", 'a.js'), []);
});

test('x100: a currency that varies is a place to check, unless the code handles it', () => {
  const code = (before) => `${before}\nstripe.charges.create({ amount: total * 100, currency });`;
  assert.equal(scanText(code(''), 'a.js')[0].kind, 'any');
  assert.deepEqual(scanText(code('if (zeroDecimal.has(currency)) return total;'), 'a.js'), []);
  assert.deepEqual(scanText("const cents = CENTS.has(currency) ? amount * 100 : amount; // stripe", 'a.js'), []);
});

test('x100: silent on percentages, rounding and code that is not about payments', () => {
  for (const line of [
    'const share = (amount / total) * 100;',
    'const r = Math.round(amount * 100) / 100;',
    'const percent = price * 100;',
    'const px = width * 100;',
    'const x = amount * 1000;',
  ]) assert.deepEqual(scanText(`stripe; currency;\n${line}`, 'a.js'), [], line);
  assert.deepEqual(scanText('const a = amount * 100; const currency = c;', 'a.js'), []);
});

test('comments are blanked without moving anything', () => {
  const text = "a = 'http://x' // b\n/* c\n */ d # e\n";
  const out = withoutComments(text, '.js');
  assert.equal(out.length, text.length);
  assert.ok(out.includes("'http://x'") && !out.includes('b') && !out.includes('c') && out.includes('# e'));
  assert.ok(!withoutComments('x = 1 # yen', '.py').includes('yen'));
});

test('why100-ignore skips a line', () => {
  assert.deepEqual(scanText("// stripe why100-ignore\nconst zeroDecimal = ['JPY','KRW'];", 'a.js'), []);
});

test('folder: skips tests and packages, takes the provider from the manifest', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'why100-'));
  const put = (p, t) => { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), t); };
  const bad = "export const ZERO_DECIMAL = ['JPY', 'KRW'];";
  put('package.json', '{"dependencies":{"stripe":"17.0.0"}}');
  put('src/money.js', bad); put('test/money.js', bad); put('src/money.test.js', bad); put('node_modules/x/i.js', bad);
  const r = scanPath(dir);
  assert.deepEqual(r.findings.map((f) => [f.file, f.provider]), [['src/money.js', 'stripe']]);
  assert.equal(scanPath(dir, { tests: true }).findings.length, 3);

  const cli = run(dir);
  assert.equal(cli.status, 1);
  assert.match(cli.stdout, /src\/money\.js:1/);
  assert.match(cli.stdout, /docs\.stripe\.com\/currencies/);
  assert.equal(JSON.parse(run(dir, '--json').stdout).findings.length, 1);
  put('package.json', '{}');
  const unclear = run(dir);
  assert.equal(unclear.status, 0);
  assert.match(unclear.stdout, /--provider/);
  assert.equal(run(dir, '--provider', 'razorpay').status, 1);
  fs.rmSync(dir, { recursive: true });
});

test('command: amounts, help and errors', () => {
  assert.match(run('500', 'XOF').stdout, /Paystack\s+50000/);
  assert.equal(JSON.parse(run('xof', '500', '--json').stdout).stripe, 500);
  assert.equal(run('--help').status, 0);
  for (const args of [['500', 'ZZZ'], ['5x', 'USD'], ['nope'], ['.', '--provider', 'nope'], ['--nope'], ['1', '2', '3']]) {
    const r = run(...args);
    assert.equal(r.status, 2, args.join(' '));
    assert.match(r.stderr, /^why100: /);
  }
});
