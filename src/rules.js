// What each provider documents, read on the dates below. Decimals here means
// "how many digits the provider expects", which is not always the ISO 4217 number.
const list = (s) => s.split(' ');

export const PROVIDERS = {
  stripe: {
    name: 'Stripe',
    source: 'https://docs.stripe.com/currencies',
    read: '2026-12-24',
    zero: list('BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF'),
    three: [],
    // Not on the page any more: say nothing rather than guess.
    unknown: list('BHD IQD JOD KWD LYD OMR TND'),
    whole: list('ISK UGX'),
    notes: {
      UGX: 'Stripe lists UGX with the zero-decimal currencies, then says under "Special cases" that 5 UGX is sent as 500',
      ISK: 'Stripe says under "Special cases" that 5 ISK is sent as 500',
      HUF: 'charges take two decimals; for manual payouts the amount must be divisible by 100',
      TWD: 'charges take two decimals; for manual payouts the amount must be divisible by 100',
    },
  },
  adyen: {
    name: 'Adyen',
    source: 'https://docs.adyen.com/development-resources/currency-codes',
    read: '2026-12-24',
    zero: list('CVE DJF GNF IDR JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF'),
    three: list('BHD IQD JOD KWD LYD OMR TND'),
    unknown: list('BIF MGA'),
    whole: [],
    notes: {
      CLP: 'Adyen takes two decimals for CLP, unlike ISO 4217',
      ISK: 'Adyen takes two decimals for ISK, unlike ISO 4217',
      CVE: 'Adyen takes no decimals for CVE, unlike ISO 4217',
      IDR: 'Adyen takes no decimals for IDR, unlike ISO 4217',
    },
  },
  checkout: {
    name: 'Checkout.com',
    source: 'https://www.checkout.com/docs/payments/accept-payments/format-the-amount-value',
    read: '2026-12-24',
    zero: list('BIF DJF GNF ISK JPY KMF KRW PYG RWF UGX VUV VND XAF XOF XPF'),
    three: list('BHD IQD JOD KWD LYD OMR TND'),
    unknown: [],
    whole: ['CLP'],
    tens: true, // three-decimal amounts must end in 0
    notes: {
      CLP: 'Checkout.com takes CLP with two extra digits that must be 00',
      ...Object.fromEntries(list('BHD IQD JOD KWD LYD OMR TND').map((c) => [c, 'the last digit must be 0'])),
    },
  },
  razorpay: {
    name: 'Razorpay',
    source: 'https://razorpay.com/docs/payments/international-payments',
    read: '2026-12-24',
    zero: list('BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF'),
    three: list('BHD IQD JOD KWD OMR TND'),
    unknown: list('LYD MGA CVE'),
    whole: [],
    notes: {},
  },
  paystack: {
    name: 'Paystack',
    source: 'https://paystack.com/docs/v2/api/supported-currencies',
    read: '2026-12-24',
    zero: [],
    three: [],
    unknown: [],
    whole: ['XOF'],
    only: list('NGN USD GHS ZAR KES XOF'),
    notes: { XOF: 'XOF has no cents, and Paystack still wants the amount multiplied by 100' },
  },
  paypal: {
    name: 'PayPal',
    source: 'https://developer.paypal.com/api/rest/reference/currency-codes/',
    read: '2026-12-24',
    text: true, // "10.99", not 1099
    zero: list('HUF JPY TWD'),
    three: [],
    unknown: [],
    whole: [],
    only: list('AUD BRL CAD CNY CZK DKK EUR HKD HUF ILS JPY MYR MXN TWD NZD NOK PHP PLN GBP RUB SGD SEK CHF THB USD'),
    notes: {},
  },
};

/** Digits the provider expects for this currency: 0, 2, 3, or null when its page does not say. */
export function decimals(provider, currency) {
  const p = rulesOf(provider);
  const c = currency.toUpperCase();
  if (p.unknown.includes(c) || (p.only && !p.only.includes(c))) return null;
  if (p.zero.includes(c)) return 0;
  return p.three.includes(c) ? 3 : 2;
}

export function rulesOf(provider) {
  const p = Object.hasOwn(PROVIDERS, provider) ? PROVIDERS[provider] : null;
  if (!p) throw new Error(`unknown provider "${provider}". Known: ${Object.keys(PROVIDERS).join(', ')}`);
  return p;
}

/**
 * What to send to a provider for an amount a person reads, such as 500 XOF.
 * Works on the digits, not on floating point: 1.1 * 3 style errors cannot happen.
 */
export function toProvider(amount, currency, provider) {
  const p = rulesOf(provider);
  const c = String(currency).toUpperCase();
  const m = /^(\d+)(?:\.(\d+))?$/.exec(String(amount).trim());
  if (!m) throw new Error(`"${amount}" is not an amount like 500 or 10.99`);
  const n = decimals(provider, c);
  if (n === null) return null;
  const real = p.whole.includes(c) ? 0 : p.tens && n === 3 ? 2 : n;
  const part = (m[2] ?? '').replace(/0+$/, '');
  if (part.length > real) throw new Error(`${p.name} takes ${real || 'no'} decimals for ${c}, and ${amount} has ${part.length}`);
  const whole = m[1].replace(/^0+(?=\d)/, '');
  if (p.text) return n ? `${whole}.${part.padEnd(n, '0')}` : whole;
  return Number(`${whole}${part.padEnd(n, '0')}`);
}

/** Every currency some provider treats as having no decimals. */
export const ZERO_SOMEWHERE = new Set(Object.values(PROVIDERS).flatMap((p) => [...p.zero, ...p.whole]));

export const CURRENCIES = new Set(Intl.supportedValuesOf('currency'));
