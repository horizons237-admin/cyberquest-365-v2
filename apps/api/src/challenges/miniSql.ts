/**
 * Tiny, side-effect free interpreter for the WHERE clause of the SQL-injection sandbox.
 * It mimics MySQL semantics closely enough for classic injections (comments, OR tautologies,
 * chained comparisons) without touching any real database.
 */

type Value = string | number;
type Row = Record<string, Value>;

type Tok =
  | { t: 'str'; v: string }
  | { t: 'num'; v: number }
  | { t: 'id'; v: string }
  | { t: 'op'; v: string }
  | { t: 'kw'; v: 'AND' | 'OR' | 'NOT' };

export class SqlError extends Error {}

function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
    } else if (src.startsWith('--', i) || c === '#') {
      break; // comment until end of (single-line) query
    } else if (src.startsWith('/*', i)) {
      const end = src.indexOf('*/', i + 2);
      if (end === -1) break;
      i = end + 2;
    } else if (c === "'") {
      let s = '';
      i++;
      for (;;) {
        if (i >= src.length) throw new SqlError("You have an error in your SQL syntax: unterminated string");
        if (src[i] === "'" && src[i + 1] === "'") {
          s += "'";
          i += 2;
        } else if (src[i] === "'") {
          i++;
          break;
        } else s += src[i++];
      }
      toks.push({ t: 'str', v: s });
    } else if (/\d/.test(c)) {
      const m = /^\d+(\.\d+)?/.exec(src.slice(i))!;
      toks.push({ t: 'num', v: Number(m[0]) });
      i += m[0].length;
    } else if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))!;
      const up = m[0].toUpperCase();
      if (up === 'AND' || up === 'OR' || up === 'NOT') toks.push({ t: 'kw', v: up });
      else if (up === 'TRUE' || up === 'FALSE') toks.push({ t: 'num', v: up === 'TRUE' ? 1 : 0 });
      else toks.push({ t: 'id', v: m[0].toLowerCase() });
      i += m[0].length;
    } else {
      const two = src.slice(i, i + 2);
      if (two === '!=' || two === '<>' || two === '||' || two === '&&') {
        toks.push(two === '||' ? { t: 'kw', v: 'OR' } : two === '&&' ? { t: 'kw', v: 'AND' } : { t: 'op', v: '!=' });
        i += 2;
      } else if ('=()'.includes(c)) {
        toks.push({ t: 'op', v: c });
        i++;
      } else {
        throw new SqlError(`You have an error in your SQL syntax near '${src.slice(i, i + 12)}'`);
      }
    }
  }
  return toks;
}

const toNum = (v: Value) => (typeof v === 'number' ? v : parseFloat(v) || 0);
const truthy = (v: Value) => toNum(v) !== 0;

function equals(a: Value, b: Value): boolean {
  if (typeof a === 'string' && typeof b === 'string') return a.toLowerCase() === b.toLowerCase();
  return toNum(a) === toNum(b);
}

/** Recursive-descent parser producing a row predicate. */
function parse(toks: Tok[]): (row: Row) => Value {
  let p = 0;
  const peek = () => toks[p];
  const isKw = (k: string) => peek()?.t === 'kw' && peek()!.v === k;
  const isOp = (o: string) => peek()?.t === 'op' && peek()!.v === o;

  function primary(): (row: Row) => Value {
    const tok = toks[p++];
    if (!tok) throw new SqlError('You have an error in your SQL syntax: unexpected end of query');
    if (tok.t === 'str' || tok.t === 'num') return () => tok.v;
    if (tok.t === 'id') {
      return (row) => {
        if (!(tok.v in row)) throw new SqlError(`Unknown column '${tok.v}' in 'where clause'`);
        return row[tok.v];
      };
    }
    if (tok.t === 'op' && tok.v === '(') {
      const inner = or();
      if (!isOp(')')) throw new SqlError("You have an error in your SQL syntax: missing ')'");
      p++;
      return inner;
    }
    throw new SqlError(`You have an error in your SQL syntax near '${'v' in tok ? tok.v : ''}'`);
  }

  // MySQL comparisons are left-associative: a = b = c  ==  (a = b) = c
  function comparison(): (row: Row) => Value {
    let left = primary();
    while (isOp('=') || isOp('!=')) {
      const op = (toks[p++] as { v: string }).v;
      const l = left;
      const r = primary();
      left = (row) => (equals(l(row), r(row)) === (op === '=') ? 1 : 0);
    }
    return left;
  }

  function not(): (row: Row) => Value {
    if (isKw('NOT')) {
      p++;
      const inner = not();
      return (row) => (truthy(inner(row)) ? 0 : 1);
    }
    return comparison();
  }

  function and(): (row: Row) => Value {
    let left = not();
    while (isKw('AND')) {
      p++;
      const l = left;
      const r = not();
      left = (row) => (truthy(l(row)) && truthy(r(row)) ? 1 : 0);
    }
    return left;
  }

  function or(): (row: Row) => Value {
    let left = and();
    while (isKw('OR')) {
      p++;
      const l = left;
      const r = and();
      left = (row) => (truthy(l(row)) || truthy(r(row)) ? 1 : 0);
    }
    return left;
  }

  const expr = or();
  if (p < toks.length) throw new SqlError(`You have an error in your SQL syntax near '${'v' in toks[p] ? String(toks[p].v) : ''}'`);
  return expr;
}

/** Returns the rows matching the WHERE clause (in table order). Throws SqlError on bad syntax. */
export function selectWhere<R extends Row>(rows: R[], where: string): R[] {
  const pred = parse(tokenize(where));
  return rows.filter((r) => truthy(pred(r)));
}
