# why100

**Why was my customer charged 100 times too much?**

Yen and CFA francs have no cents. Code that always does `amount * 100` turns ¥500 into ¥50,000. The usual fix is a list of "zero-decimal" currencies, and that list is often wrong too. why100 reads your code and finds both.

```
$ npx github:joe237-glitch/why100

3 places to check in 3 files

src/checkout.js:4
    Stripe takes XOF without cents: this * 100 charges 100 times too much

src/razorpay.js:4
    * 100 for every currency: right for USD, 100 times too much for JPY or XOF with Razorpay

src/stripe.js:3
    UGX should not be in this list: Stripe lists UGX with the zero-decimal currencies, then says under "Special cases" that 5 UGX is sent as 500
    missing for Stripe: XOF
```

It needs Node 20 or newer, installs nothing else, and sends nothing: it only reads files on your computer.

## One currency, several answers

There is no single right list. Each provider has its own:

```
$ npx github:joe237-glitch/why100 500 XOF

To charge 500 XOF, send:

  Stripe          500
  Adyen           500
  Checkout.com    500
  Razorpay        500
  Paystack      50000  XOF has no cents, and Paystack still wants the amount multiplied by 100
  PayPal            -  not supported
```

Try `100 CLP`, `5 UGX` or `1000 HUF`. The rules come from each provider's own page, and every result names that page and the day it was read.

## How common is it?

On December 24, 2026 we ran why100 on 2,369 published packages about payments (npm, PyPI and RubyGems). 23 had a wrong or incomplete list, 16 of them because of UGX or ISK at Stripe. 23 had a `* 100` for every currency, which is only a problem if you accept a currency without cents.

## What it finds

| Finding | Example |
|---|---|
| A currency without cents, multiplied by 100 | `amount: price * 100, currency: 'jpy'` |
| `* 100` whatever the currency | `amount: price * 100, currency` |
| A list with a currency that should not be there | `UGX` for Stripe, `CLP` for Adyen |
| A list with currencies missing | `['JPY', 'KRW']` |

Providers: Stripe, Adyen, Checkout.com, Razorpay, Paystack and PayPal.
Languages: JavaScript, TypeScript, Python, PHP, Ruby, Go, Java, Kotlin, Swift, Dart, C#, Rust, Scala and Elixir.

## Options

| Option | What it does |
|---|---|
| `why100 <folder or file>` | check that code (default: this folder) |
| `--provider <name>` | name your provider when the code does not say |
| `--tests` | check test files too |
| `--json` | print JSON |

Put `why100-ignore` in a comment on a line, or just above it, to skip it. Exit codes: `0` nothing found, `1` something to check, `2` wrong option or file. That makes it usable in CI.

## Use the rules in your code

```js
import { toProvider } from 'why100';

toProvider('19.99', 'USD', 'stripe'); // 1999
toProvider(500, 'XOF', 'paystack');   // 50000
toProvider(1000, 'HUF', 'paypal');    // "1000"
toProvider('9.99', 'JPY', 'stripe');  // throws: Stripe takes no decimals for JPY
```

```bash
npm install github:joe237-glitch/why100
```

## Good to know

- **It reads text, it does not run your code.** It can miss a mistake, and it can point at a line that is fine. Read each finding before you change anything.
- **It stays silent when it does not know.** A list for a provider it has no rules for is shown as "not checked", never judged by another provider's rules.
- **Three-decimal currencies at Stripe** (KWD, BHD and others) are no longer on Stripe's page, so why100 gives no answer for them.
- **Rules change.** Check the page it names before you go live, and open an issue if one has moved.
- **Alternative.** [Currency Minor Unit Lint](https://getreadystack.com/tools/currency-minor-unit-lint) has more kinds of rules, such as floats and retired codes. It is free for the open file and paid for a whole repository.

## Contribute

Run the tests with `node --test`. To add a provider, add its page and its lists to `src/rules.js`.

See also [whyperm](https://github.com/joe237-glitch/whyperm) (which library added that permission?) and [whyso](https://github.com/joe237-glitch/whyso) (which library breaks 16 KB pages?).

[MIT license](LICENSE). [Lire en français](README.fr.md).
