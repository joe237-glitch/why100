import { PROVIDERS, decimals, toProvider } from './rules.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function explain(f) {
  const { name } = PROVIDERS[f.provider];
  const lines = [];
  if (f.kind === 'charge') {
    lines.push(`${name} takes ${f.currencies.join(', ')} without cents: this * 100 charges 100 times too much`);
  } else if (f.kind === 'any') {
    lines.push(`* 100 for every currency: right for USD, 100 times too much for JPY or XOF with ${name}`);
  } else {
    for (const c of f.wrong) {
      lines.push(`${c} should not be in this list: ${PROVIDERS[f.provider].notes[c] ?? `${name} takes ${decimals(f.provider, c)} decimals for ${c}`}`);
    }
    if (f.missing.length) lines.push(`missing for ${name}: ${f.missing.join(', ')}`);
  }
  return lines;
}

export function report({ files, findings, unclear = [] }) {
  const out = [findings.length ? `${plural(findings.length, 'place')} to check in ${plural(files, 'file')}` : `Nothing found in ${plural(files, 'file')}.`];
  for (const f of findings) out.push('', `${f.file}:${f.line}`, ...explain(f).map((l) => `    ${l}`));
  const used = [...new Set(findings.map((f) => f.provider))];
  if (used.length) out.push('', 'Rules:', ...used.map((p) => `  ${PROVIDERS[p].name}: ${PROVIDERS[p].source} (read ${PROVIDERS[p].read})`));
  if (unclear.length) {
    out.push('', `${plural(unclear.length, 'list')} not checked, because the code does not say which provider it is for.`, 'Name it with --provider:', ...unclear.map((f) => `  ${f.file}:${f.line}`));
  }
  return out.join('\n');
}

export function amounts(amount, currency) {
  const c = currency.toUpperCase();
  const rows = Object.entries(PROVIDERS).map(([id, p]) => {
    let value; let note = p.notes[c] ?? '';
    try {
      const v = toProvider(amount, c, id);
      if (v === null) { value = '-'; note = p.only ? 'not supported' : 'its page does not say'; } else value = p.text ? `"${v}"` : String(v);
    } catch (e) { value = 'refused'; note = e.message; }
    return [p.name, value, note];
  });
  const w = [0, 1].map((k) => Math.max(...rows.map((r) => r[k].length)));
  return [`To charge ${amount} ${c}, send:`, '', ...rows.map(([n, v, t]) => `  ${n.padEnd(w[0])}  ${v.padStart(w[1])}  ${t}`.trimEnd())].join('\n');
}
