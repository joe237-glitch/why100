const HASH = new Set(['.py', '.rb', '.php', '.ex', '.exs']);

/** Blanks out comments and keeps every offset, so line numbers stay right. */
export function withoutComments(text, ext) {
  const hash = HASH.has(ext);
  const slash = ext !== '.py' && ext !== '.rb' && ext !== '.ex' && ext !== '.exs';
  const ticks = !['.php', '.py', '.rb', '.java', '.kt', '.swift', '.cs', '.dart', '.rs'].includes(ext);
  const out = text.split('');
  const blank = (from, to) => { for (let k = from; k < to; k++) if (out[k] !== '\n') out[k] = ' '; };
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '"' || c === "'" || (c === '`' && ticks)) {
      const triple = text.startsWith(c.repeat(3), i) && c !== '`';
      const end = triple ? c.repeat(3) : c;
      let k = i + end.length;
      while (k < text.length && !text.startsWith(end, k)) {
        if (text[k] === '\\') k++;
        else if (text[k] === '\n' && !triple && c !== '`') break; // an apostrophe in plain text
        k++;
      }
      i = k + end.length;
    } else if (slash && text.startsWith('//', i)) {
      const k = lineEnd(text, i); blank(i, k); i = k;
    } else if (slash && text.startsWith('/*', i)) {
      const e = text.indexOf('*/', i + 2); const k = e < 0 ? text.length : e + 2; blank(i, k); i = k;
    } else if (hash && c === '#' && text[i + 1] !== '[') {
      const k = lineEnd(text, i); blank(i, k); i = k;
    } else i++;
  }
  return out.join('');
}

const lineEnd = (text, i) => { const e = text.indexOf('\n', i); return e < 0 ? text.length : e; };

export const lineOf = (text, at) => { let n = 1; for (let i = text.indexOf('\n'); i >= 0 && i < at; i = text.indexOf('\n', i + 1)) n++; return n; };

/** Text of the lines around an offset. */
export function around(text, at, before, after = before) {
  let from = at; let to = at;
  for (let k = 0; k <= before && from > 0; k++) from = text.lastIndexOf('\n', from - 1);
  for (let k = 0; k <= after && to >= 0 && to < text.length; k++) to = text.indexOf('\n', to + 1);
  return text.slice(Math.max(0, from), to < 0 ? text.length : to);
}
