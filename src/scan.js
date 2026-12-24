import path from 'node:path';
import { CURRENCIES, PROVIDERS, ZERO_SOMEWHERE, decimals } from './rules.js';
import { around, lineOf, withoutComments } from './text.js';

const NAMES = {
  stripe: /stripe/i,
  adyen: /adyen/i,
  checkout: /checkout[._-]?com\b|checkout-sdk|\bcko[_-]/i,
  razorpay: /razorpay/i,
  paystack: /paystack/i,
  paypal: /paypal/i,
};
const LIST_NAME = /(zero|no|non|without|sans)[_\s-]?(decimal|cent|fraction|minor|subunit)|decimal[_-]?less|currenc\w*without/i;
const HANDLED = /(zero|no|non|without)[_\s-]?(decimal|cent|fraction|subunit)|decimal[_-]?less|minor[_\s-]?units?|exponent|(fraction|decimal)[_\s-]?(digits|places)|subunit[_-]?to[_-]?unit|smallest[_\s-]?unit\w*\(|\b(jpy|krw)\b/i;
const MONEY = /amount|price|total|cost|\bfee|fees\b|fare|balance|charge|refund|deposit|payout|donation|\btip|subtotal|salary|wage/i;
const NOT_MONEY = /percent|pct|ratio|\brate|progress|width|height|scale|score|opacity|quality|duration|\bms\b|timeout|discount/i;

// Providers whose rules we do not hold. Code about them must not be judged by another one's list.
const OTHER = /paddle|mollie|klarna|omise|square(up)?\b|braintree|redsys|authorize[._-]?net|hyperswitch|flutterwave|iyzi|mercado_?pago|xendit|midtrans|payu\b|worldpay|alipay|wechat|liqpay|lemon_?squeezy|cinetpay|paytabs|coinbase|revolut|sumup|wise\b|hitpay|recurly|chargebee|fastspring/i;

const providersIn = (text) => Object.keys(NAMES).filter((k) => NAMES[k].test(text));

/** The provider a piece of code is about: closest hint first, null when it is unclear. */
function providerAt(raw, code, at, file, project) {
  for (const text of [around(raw, at, 0), around(raw, at, 6), path.basename(file), file]) {
    const found = providersIn(text);
    const other = OTHER.test(text);
    if (found.length === 1 && !other) return found[0];
    if (found.length || other) return null;
  }
  // One passing mention in a file is not enough to say what the file is about.
  const all = providersIn(code);
  if (all.length > 1 || OTHER.test(code)) return null;
  if (all.length === 1) return code.match(new RegExp(NAMES[all[0]].source, 'gi')).length > 1 ? all[0] : null;
  return project.length === 1 ? project[0] : null;
}

/** Groups of currency codes written as a list: ['JPY', 'KRW'], {"jpy", "krw"}, "jpy krw".split(). */
function* lists(code) {
  const token = /(["'`])([A-Za-z]{3})\1|\b([A-Z]{3})\b|(["'])((?:[A-Za-z]{3}[\s,|]+){2,}[A-Za-z]{3}\s*)\4/g;
  let group = null;
  const done = () => { const g = group; group = null; return g && new Set(g.codes).size >= 2 ? g : null; };
  for (let m = token.exec(code); m; m = token.exec(code)) {
    if (m[5]) {
      const g = done(); if (g) yield g;
      const codes = m[5].trim().split(/[\s,|]+/).map((c) => c.toUpperCase());
      if (codes.every((c) => CURRENCIES.has(c))) yield { at: m.index, end: token.lastIndex, codes };
      continue;
    }
    const c = (m[2] ?? m[3]).toUpperCase();
    if (!CURRENCIES.has(c)) continue;
    // Between two codes of a list stand only separators, a retired code, "=> true", or a wrapper such as Currency.JPY.value.
    const gap = group ? code.slice(group.end, m.index).replace(/\b\w*currency\w*(\.|::)|\.\w*(value|code)\b|(=>|:)\s*true\b/gi, ' ').replace(/\b[A-Z]{3}\b/g, ' ') : '';
    if (group && /^[\s,|:"'`]+$/.test(gap)) {
      group.codes.push(c); group.end = token.lastIndex;
    } else {
      const g = done(); if (g) yield g;
      group = { at: m.index, end: token.lastIndex, codes: [c] };
    }
  }
  const g = done(); if (g) yield g;
}

/** The words that name a list: what stands on its line and just before it. */
function heading(code, at) {
  const from = Math.max(0, at - 160);
  const text = code.slice(from, at);
  const cut = Math.max(text.lastIndexOf(';'), text.lastIndexOf('}'), text.lastIndexOf(']'));
  return text.slice(cut + 1);
}

function checkList(codes, provider) {
  const wrong = [...codes].filter((c) => decimals(provider, c) > 0);
  const missing = PROVIDERS[provider].zero.filter((c) => !codes.has(c)).sort();
  return { wrong, missing };
}

/** True when the code treats this currency on its own elsewhere: TWO_DECIMALS = ['UGX'], or if (c === 'UGX'). */
const handledApart = (code, c) => new RegExp(`(two|hundred|special)\\w*[^;]{0,120}["'\\s]${c}\\b|[=!]=\\s*["']${c}["']`, 'i').test(code);

/** Findings of one file. `project` holds the providers seen in the whole project, `given` the one the person named. */
export function scanText(raw, file, project = providersIn(raw), given = null) {
  const ext = path.extname(file).toLowerCase();
  const code = withoutComments(raw, ext);
  const found = [];
  const ignored = (at) => /why100-ignore/.test(around(raw, at, 1, 0));
  const spans = [];

  for (const group of lists(code)) {
    const codes = new Set(group.codes);
    const share = [...codes].filter((c) => ZERO_SOMEWHERE.has(c)).length / codes.size;
    const name = heading(code, group.at);
    const named = LIST_NAME.test(name) && !/three|3/i.test(name);
    if (!(named && share >= 0.5) && !(share >= 0.8 && codes.has('JPY') && codes.size >= 3)) continue;
    if (!named && /support|allow|accept|available|enabled/i.test(name)) continue;
    spans.push(group);
    if (ignored(group.at)) continue;
    const provider = providerAt(raw, code, group.at, file, project) ?? given;
    if (provider === 'paystack') continue;
    if (!provider) { found.push({ kind: 'unclear', file, line: lineOf(raw, group.at), provider }); continue; }
    const { wrong: all, missing } = checkList(codes, provider);
    const wrong = all.filter((c) => !handledApart(code, c));
    if (wrong.length || missing.length) found.push({ kind: 'list', file, line: lineOf(raw, group.at), provider, wrong, missing });
  }

  const times = /([\w$.)\]>-]+)\s*\*\s*100(?![\d._])|(?<![\d._\w])100(?:\.0)?\s*\*\s*([\w$.(]+)/g;
  for (let m = times.exec(code); m; m = times.exec(code)) {
    if (spans.some((s) => m.index >= s.at && m.index <= s.end) || ignored(m.index)) continue;
    const line = around(code, m.index, 0);
    const after = code.slice(times.lastIndex, times.lastIndex + 40);
    if (/^\s*[)\]\s]*\/\s*\(?\s*\w/.test(after) || /\/\s*[\w.$]+\s*\)*\s*\*\s*100/.test(line)) continue; // rounding, or a percentage
    if (!MONEY.test(line) || NOT_MONEY.test(line)) continue;
    const near = around(code, m.index, 12);
    const provider = providerAt(raw, code, m.index, file, project) ?? given;
    if (!provider || provider === 'paystack' || provider === 'paypal') continue;
    const literal = [...near.matchAll(/currency["']?\s*(?::|=>?|,)\s*["']([A-Za-z]{3})["']/gi)].map((x) => x[1].toUpperCase()).filter((c) => CURRENCIES.has(c));
    const at = lineOf(raw, m.index);
    if (literal.length) {
      const zero = [...new Set(literal)].filter((c) => decimals(provider, c) === 0);
      if (zero.length && new Set(literal).size === zero.length) found.push({ kind: 'charge', file, line: at, provider, currencies: zero });
      continue;
    }
    if (HANDLED.test(near) || /\.(has|includes)\(|\bin_array\(/.test(line)) continue;
    if (/currency/i.test(near)) found.push({ kind: 'any', file, line: at, provider });
  }
  return found.sort((a, b) => a.line - b.line);
}

export { providersIn };
