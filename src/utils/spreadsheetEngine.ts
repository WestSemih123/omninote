import type { SpreadsheetCellStyle } from '../types';

export function colLetter(idx: number): string {
  let s = '';
  let n = idx;
  while (n >= 0) {
    s = String.fromCharCode((n % 26) + 65) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

export function parseCellRef(ref: string): { r: number; c: number } | null {
  const m = ref.trim().toUpperCase().match(/^\$?([A-Z]+)\$?(\d+)$/);
  if (!m) return null;
  let c = 0;
  for (let i = 0; i < m[1].length; i++) {
    c = c * 26 + (m[1].charCodeAt(i) - 64);
  }
  return { r: parseInt(m[2], 10) - 1, c: c - 1 };
}

type FormulaVal = number | string | boolean;

function toNum(v: FormulaVal): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const cleaned = String(v).trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function isNumericVal(v: FormulaVal): boolean {
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v === 'boolean') return false;
  const cleaned = String(v).trim().replace(',', '.');
  return cleaned !== '' && !Number.isNaN(Number(cleaned));
}

function toStr(v: FormulaVal): string {
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return '#DIV/0!';
    return String(Number(v.toFixed(6)));
  }
  return String(v);
}

function matchesCriterion(val: FormulaVal, critRaw: FormulaVal): boolean {
  const crit = String(critRaw).trim();
  const cmp = /^(>=|<=|<>|!=|>|<|=)(.*)$/.exec(crit);
  if (cmp) {
    const op = cmp[1];
    const rhsStr = cmp[2].trim();
    const bothNum = isNumericVal(val) && rhsStr !== '' && !Number.isNaN(Number(rhsStr.replace(',', '.')));
    if (bothNum) {
      const a = toNum(val);
      const b = Number(rhsStr.replace(',', '.'));
      if (op === '>') return a > b;
      if (op === '<') return a < b;
      if (op === '>=') return a >= b;
      if (op === '<=') return a <= b;
      if (op === '=') return a === b;
      return a !== b;
    }
    const a = String(val).toLowerCase();
    const b = rhsStr.toLowerCase();
    if (op === '=') return a === b;
    if (op === '<>' || op === '!=') return a !== b;
    if (op === '>') return a > b;
    if (op === '<') return a < b;
    if (op === '>=') return a >= b;
    return a <= b;
  }
  if (isNumericVal(val) && isNumericVal(crit)) {
    return toNum(val) === toNum(crit);
  }
  return String(val).toLowerCase() === crit.toLowerCase();
}

function splitTopLevelArgs(expr: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let inStr = false;
  let buf = '';
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '"') {
      inStr = !inStr;
      buf += ch;
      continue;
    }
    if (!inStr) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if ((ch === ',' || ch === ';') && depth === 0) {
        args.push(buf.trim());
        buf = '';
        continue;
      }
    }
    buf += ch;
  }
  if (buf.trim() !== '' || args.length > 0) args.push(buf.trim());
  return args;
}

function getRangeCells(
  rangeStr: string,
  rows: string[][],
  visited: Set<string>
): { values: FormulaVal[]; rawCells: string[]; grid: FormulaVal[][] } | null {
  const m = /^\$?([A-Z]+\$?\d+):\$?([A-Z]+\$?\d+)$/i.exec(rangeStr.trim());
  if (!m) return null;
  const start = parseCellRef(m[1]);
  const end = parseCellRef(m[2]);
  if (!start || !end) return null;
  const r0 = Math.min(start.r, end.r);
  const r1 = Math.max(start.r, end.r);
  const c0 = Math.min(start.c, end.c);
  const c1 = Math.max(start.c, end.c);
  const values: FormulaVal[] = [];
  const rawCells: string[] = [];
  const grid: FormulaVal[][] = [];
  for (let r = r0; r <= r1; r++) {
    const gRow: FormulaVal[] = [];
    for (let c = c0; c <= c1; c++) {
      const raw = rows[r]?.[c] ?? '';
      rawCells.push(raw);
      const ev = evalCellValue(raw, rows, new Set(visited), `${r}:${c}`);
      values.push(ev);
      gRow.push(ev);
    }
    grid.push(gRow);
  }
  return { values, rawCells, grid };
}

function evalExpr(exprRaw: string, rows: string[][], visited: Set<string>): FormulaVal {
  const expr = exprRaw.trim();
  if (!expr) return '';

  // String literal
  if (expr.startsWith('"') && expr.endsWith('"') && expr.length >= 2) {
    // Ensure quotes don't close early
    let closesEarly = false;
    for (let i = 1; i < expr.length - 1; i++) {
      if (expr[i] === '"') {
        closesEarly = true;
        break;
      }
    }
    if (!closesEarly) return expr.slice(1, -1);
  }

  // Booleans
  if (expr.toUpperCase() === 'TRUE' || expr.toUpperCase() === 'DOĞRU') return true;
  if (expr.toUpperCase() === 'FALSE' || expr.toUpperCase() === 'YANLIŞ') return false;

  // Plain number
  if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);

  // Strip outer matching parentheses
  if (expr.startsWith('(') && expr.endsWith(')')) {
    let depth = 0;
    let inStr = false;
    let wrapsWhole = true;
    for (let i = 0; i < expr.length - 1; i++) {
      const ch = expr[i];
      if (ch === '"') inStr = !inStr;
      if (!inStr) {
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
        if (depth === 0) {
          wrapsWhole = false;
          break;
        }
      }
    }
    if (wrapsWhole) return evalExpr(expr.slice(1, -1), rows, visited);
  }

  // Find lowest-precedence top-level operator
  const findTopLevelOp = (ops: string[]): { idx: number; op: string } | null => {
    let depth = 0;
    let inStr = false;
    for (let i = expr.length - 1; i >= 0; i--) {
      const ch = expr[i];
      if (ch === '"') inStr = !inStr;
      if (inStr) continue;
      if (ch === ')') depth++;
      else if (ch === '(') depth--;
      if (depth !== 0) continue;

      for (const op of ops) {
        const start = i - op.length + 1;
        if (start <= 0) continue;
        if (expr.slice(start, i + 1) === op) {
          // Guard against unary +/- after another operator
          if ((op === '+' || op === '-') && /[+\-*/^(,=<>!&]$/.test(expr.slice(0, start).trim())) {
            continue;
          }
          // Guard against matching '=' inside '>=', '<=', '<>', '!='
          if (op === '=' && /[<>!=]$/.test(expr.slice(0, start))) continue;
          if ((op === '>' || op === '<') && expr[i + 1] === '=') continue;
          if (op === '<' && expr[i + 1] === '>') continue;
          return { idx: start, op };
        }
      }
    }
    return null;
  };

  // 1. Comparison operators
  const cmpOp = findTopLevelOp(['>=', '<=', '<>', '!=', '=', '>', '<']);
  if (cmpOp) {
    const L = evalExpr(expr.slice(0, cmpOp.idx), rows, visited);
    const R = evalExpr(expr.slice(cmpOp.idx + cmpOp.op.length), rows, visited);
    const bothNum = isNumericVal(L) && isNumericVal(R);
    const a = bothNum ? toNum(L) : String(L).toLowerCase();
    const b = bothNum ? toNum(R) : String(R).toLowerCase();
    switch (cmpOp.op) {
      case '=': return a === b;
      case '<>':
      case '!=': return a !== b;
      case '>': return a > b;
      case '<': return a < b;
      case '>=': return a >= b;
      case '<=': return a <= b;
    }
  }

  // 2. String concat '&'
  const ampOp = findTopLevelOp(['&']);
  if (ampOp) {
    const L = evalExpr(expr.slice(0, ampOp.idx), rows, visited);
    const R = evalExpr(expr.slice(ampOp.idx + 1), rows, visited);
    return toStr(L) + toStr(R);
  }

  // 3. Add / Subtract
  const addOp = findTopLevelOp(['+', '-']);
  if (addOp) {
    const L = toNum(evalExpr(expr.slice(0, addOp.idx), rows, visited));
    const R = toNum(evalExpr(expr.slice(addOp.idx + 1), rows, visited));
    return addOp.op === '+' ? L + R : L - R;
  }

  // 4. Multiply / Divide
  const mulOp = findTopLevelOp(['*', '/']);
  if (mulOp) {
    const L = toNum(evalExpr(expr.slice(0, mulOp.idx), rows, visited));
    const R = toNum(evalExpr(expr.slice(mulOp.idx + 1), rows, visited));
    if (mulOp.op === '/') {
      if (R === 0) return '#DIV/0!';
      return L / R;
    }
    return L * R;
  }

  // 5. Power '^'
  const powOp = findTopLevelOp(['^']);
  if (powOp) {
    const L = toNum(evalExpr(expr.slice(0, powOp.idx), rows, visited));
    const R = toNum(evalExpr(expr.slice(powOp.idx + 1), rows, visited));
    return Math.pow(L, R);
  }

  // Unary minus
  if (expr.startsWith('-')) {
    return -toNum(evalExpr(expr.slice(1), rows, visited));
  }

  // 6. Function calls: NAME(arg1, arg2, ...)
  const fnMatch = /^([A-Z_][A-Z0-9_.]*)\(([\s\S]*)\)$/i.exec(expr);
  if (fnMatch) {
    const fn = fnMatch[1].toUpperCase();
    const rawArgs = splitTopLevelArgs(fnMatch[2]);

    const collectNumericArgs = (args: string[]): number[] => {
      const nums: number[] = [];
      for (const a of args) {
        const rng = getRangeCells(a, rows, visited);
        if (rng) {
          for (let i = 0; i < rng.values.length; i++) {
            if (rng.rawCells[i] !== '' && isNumericVal(rng.values[i])) {
              nums.push(toNum(rng.values[i]));
            }
          }
        } else {
          const v = evalExpr(a, rows, visited);
          if (v !== '' && isNumericVal(v)) nums.push(toNum(v));
        }
      }
      return nums;
    };

    const collectAllArgs = (args: string[]): { values: FormulaVal[]; rawCells: string[] } => {
      const values: FormulaVal[] = [];
      const rawCells: string[] = [];
      for (const a of args) {
        const rng = getRangeCells(a, rows, visited);
        if (rng) {
          values.push(...rng.values);
          rawCells.push(...rng.rawCells);
        } else {
          const v = evalExpr(a, rows, visited);
          values.push(v);
          rawCells.push(toStr(v));
        }
      }
      return { values, rawCells };
    };

    switch (fn) {
      case 'SUM':
      case 'TOPLA':
        return collectNumericArgs(rawArgs).reduce((a, b) => a + b, 0);
      case 'AVERAGE':
      case 'AVG':
      case 'ORTALAMA': {
        const nums = collectNumericArgs(rawArgs);
        return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
      }
      case 'MIN':
      case 'MİN': {
        const nums = collectNumericArgs(rawArgs);
        return nums.length ? Math.min(...nums) : 0;
      }
      case 'MAX':
      case 'MAK': {
        const nums = collectNumericArgs(rawArgs);
        return nums.length ? Math.max(...nums) : 0;
      }
      case 'MEDIAN':
      case 'ORTANCA': {
        const nums = collectNumericArgs(rawArgs).sort((a, b) => a - b);
        if (!nums.length) return 0;
        const mid = Math.floor(nums.length / 2);
        return nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
      }
      case 'PRODUCT':
      case 'ÇARPIM': {
        const nums = collectNumericArgs(rawArgs);
        return nums.length ? nums.reduce((a, b) => a * b, 1) : 0;
      }
      case 'COUNT':
      case 'SAY':
        return collectNumericArgs(rawArgs).length;
      case 'COUNTA':
      case 'BAĞ_DEĞ_DOLU_SAY':
        return collectAllArgs(rawArgs).rawCells.filter((s) => s.trim() !== '').length;
      case 'COUNTBLANK':
        return collectAllArgs(rawArgs).rawCells.filter((s) => s.trim() === '').length;
      case 'COUNTIF':
      case 'EĞERSAY': {
        if (rawArgs.length < 2) return '#ARG!';
        const rng = getRangeCells(rawArgs[0], rows, visited);
        if (!rng) return '#REF!';
        const crit = evalExpr(rawArgs[1], rows, visited);
        return rng.values.filter((v, idx) => rng.rawCells[idx] !== '' && matchesCriterion(v, crit)).length;
      }
      case 'SUMIF':
      case 'ETOPLA': {
        if (rawArgs.length < 2) return '#ARG!';
        const rng = getRangeCells(rawArgs[0], rows, visited);
        const sumRng = rawArgs[2] ? getRangeCells(rawArgs[2], rows, visited) : rng;
        if (!rng || !sumRng) return '#REF!';
        const crit = evalExpr(rawArgs[1], rows, visited);
        let total = 0;
        for (let i = 0; i < rng.values.length; i++) {
          if (rng.rawCells[i] !== '' && matchesCriterion(rng.values[i], crit)) {
            total += toNum(sumRng.values[i] ?? 0);
          }
        }
        return total;
      }
      case 'ROUND':
      case 'YUVARLA': {
        const val = toNum(evalExpr(rawArgs[0] ?? '0', rows, visited));
        const dec = Math.round(toNum(evalExpr(rawArgs[1] ?? '0', rows, visited)));
        const f = Math.pow(10, dec);
        return Math.round(val * f) / f;
      }
      case 'ROUNDUP': {
        const val = toNum(evalExpr(rawArgs[0] ?? '0', rows, visited));
        const dec = Math.round(toNum(evalExpr(rawArgs[1] ?? '0', rows, visited)));
        const f = Math.pow(10, dec);
        return Math.ceil(val * f) / f;
      }
      case 'ROUNDDOWN': {
        const val = toNum(evalExpr(rawArgs[0] ?? '0', rows, visited));
        const dec = Math.round(toNum(evalExpr(rawArgs[1] ?? '0', rows, visited)));
        const f = Math.pow(10, dec);
        return Math.floor(val * f) / f;
      }
      case 'ABS':
      case 'MUTLAK':
        return Math.abs(toNum(evalExpr(rawArgs[0] ?? '0', rows, visited)));
      case 'SQRT':
      case 'KAREKÖK':
        return Math.sqrt(Math.max(0, toNum(evalExpr(rawArgs[0] ?? '0', rows, visited))));
      case 'POWER':
      case 'KUVVET':
        return Math.pow(
          toNum(evalExpr(rawArgs[0] ?? '0', rows, visited)),
          toNum(evalExpr(rawArgs[1] ?? '1', rows, visited))
        );
      case 'MOD': {
        const a = toNum(evalExpr(rawArgs[0] ?? '0', rows, visited));
        const b = toNum(evalExpr(rawArgs[1] ?? '1', rows, visited));
        return b === 0 ? '#DIV/0!' : a % b;
      }
      case 'INT':
        return Math.floor(toNum(evalExpr(rawArgs[0] ?? '0', rows, visited)));
      case 'PI':
        return Math.PI;
      case 'RAND':
        return Number(Math.random().toFixed(4));
      case 'IF':
      case 'EĞER': {
        const cond = evalExpr(rawArgs[0] ?? 'FALSE', rows, visited);
        const truthy = typeof cond === 'boolean' ? cond : toNum(cond) !== 0;
        return truthy
          ? evalExpr(rawArgs[1] ?? 'TRUE', rows, visited)
          : evalExpr(rawArgs[2] ?? 'FALSE', rows, visited);
      }
      case 'IFERROR':
      case 'EĞERHATA': {
        const v = evalExpr(rawArgs[0] ?? '', rows, visited);
        if (typeof v === 'string' && v.startsWith('#')) {
          return evalExpr(rawArgs[1] ?? '', rows, visited);
        }
        return v;
      }
      case 'AND':
      case 'VE':
        return rawArgs.every((a) => {
          const v = evalExpr(a, rows, visited);
          return typeof v === 'boolean' ? v : toNum(v) !== 0;
        });
      case 'OR':
      case 'YADA':
        return rawArgs.some((a) => {
          const v = evalExpr(a, rows, visited);
          return typeof v === 'boolean' ? v : toNum(v) !== 0;
        });
      case 'NOT':
      case 'DEĞİL': {
        const v = evalExpr(rawArgs[0] ?? 'FALSE', rows, visited);
        return !(typeof v === 'boolean' ? v : toNum(v) !== 0);
      }
      case 'VLOOKUP':
      case 'DÜŞEYARA': {
        if (rawArgs.length < 3) return '#ARG!';
        const needle = evalExpr(rawArgs[0], rows, visited);
        const tbl = getRangeCells(rawArgs[1], rows, visited);
        const colIdx = Math.round(toNum(evalExpr(rawArgs[2], rows, visited))) - 1;
        if (!tbl || colIdx < 0) return '#REF!';
        for (const r of tbl.grid) {
          if (r.length > colIdx && matchesCriterion(r[0], needle)) {
            return r[colIdx];
          }
        }
        return '#N/A';
      }
      case 'HLOOKUP':
      case 'YATAYARA': {
        if (rawArgs.length < 3) return '#ARG!';
        const needle = evalExpr(rawArgs[0], rows, visited);
        const tbl = getRangeCells(rawArgs[1], rows, visited);
        const rowIdx = Math.round(toNum(evalExpr(rawArgs[2], rows, visited))) - 1;
        if (!tbl || rowIdx < 0 || rowIdx >= tbl.grid.length) return '#REF!';
        const header = tbl.grid[0] ?? [];
        for (let c = 0; c < header.length; c++) {
          if (matchesCriterion(header[c], needle)) return tbl.grid[rowIdx][c] ?? '';
        }
        return '#N/A';
      }
      case 'INDEX':
      case 'İNDİS': {
        if (rawArgs.length < 2) return '#ARG!';
        const tbl = getRangeCells(rawArgs[0], rows, visited);
        const rIdx = Math.round(toNum(evalExpr(rawArgs[1], rows, visited))) - 1;
        const cIdx = rawArgs[2] ? Math.round(toNum(evalExpr(rawArgs[2], rows, visited))) - 1 : 0;
        if (!tbl || rIdx < 0 || rIdx >= tbl.grid.length) return '#REF!';
        return tbl.grid[rIdx]?.[cIdx] ?? '#REF!';
      }
      case 'MATCH':
      case 'KAÇINCI': {
        if (rawArgs.length < 2) return '#ARG!';
        const needle = evalExpr(rawArgs[0], rows, visited);
        const rng = getRangeCells(rawArgs[1], rows, visited);
        if (!rng) return '#REF!';
        const idx = rng.values.findIndex((v) => matchesCriterion(v, needle));
        return idx >= 0 ? idx + 1 : '#N/A';
      }
      case 'CONCAT':
      case 'CONCATENATE':
      case 'BİRLEŞTİR':
        return collectAllArgs(rawArgs).values.map(toStr).join('');
      case 'UPPER':
      case 'BÜYÜKHARF':
        return toStr(evalExpr(rawArgs[0] ?? '', rows, visited)).toLocaleUpperCase('tr-TR');
      case 'LOWER':
      case 'KÜÇÜKHARF':
        return toStr(evalExpr(rawArgs[0] ?? '', rows, visited)).toLocaleLowerCase('tr-TR');
      case 'PROPER':
        return toStr(evalExpr(rawArgs[0] ?? '', rows, visited)).replace(/\b\w/g, (c) => c.toUpperCase());
      case 'LEN':
      case 'UZUNLUK':
        return toStr(evalExpr(rawArgs[0] ?? '', rows, visited)).length;
      case 'LEFT':
      case 'SOL': {
        const s = toStr(evalExpr(rawArgs[0] ?? '', rows, visited));
        const n = Math.max(0, Math.round(toNum(evalExpr(rawArgs[1] ?? '1', rows, visited))));
        return s.slice(0, n);
      }
      case 'RIGHT':
      case 'SAĞ': {
        const s = toStr(evalExpr(rawArgs[0] ?? '', rows, visited));
        const n = Math.max(0, Math.round(toNum(evalExpr(rawArgs[1] ?? '1', rows, visited))));
        return n === 0 ? '' : s.slice(-n);
      }
      case 'MID':
      case 'PARÇAAL': {
        const s = toStr(evalExpr(rawArgs[0] ?? '', rows, visited));
        const start = Math.max(1, Math.round(toNum(evalExpr(rawArgs[1] ?? '1', rows, visited)))) - 1;
        const n = Math.max(0, Math.round(toNum(evalExpr(rawArgs[2] ?? '1', rows, visited))));
        return s.slice(start, start + n);
      }
      case 'TRIM':
      case 'KIRP':
        return toStr(evalExpr(rawArgs[0] ?? '', rows, visited)).replace(/\s+/g, ' ').trim();
      case 'SUBSTITUTE':
      case 'YERİNEKOY': {
        const s = toStr(evalExpr(rawArgs[0] ?? '', rows, visited));
        const from = toStr(evalExpr(rawArgs[1] ?? '', rows, visited));
        const to = toStr(evalExpr(rawArgs[2] ?? '', rows, visited));
        return from ? s.split(from).join(to) : s;
      }
      case 'TODAY':
      case 'BUGÜN':
        return new Date().toISOString().slice(0, 10);
      case 'NOW':
      case 'ŞİMDİ':
        return new Date().toLocaleString('tr-TR');
      case 'YEAR':
      case 'YIL':
        return new Date(toStr(evalExpr(rawArgs[0] ?? '', rows, visited)) || Date.now()).getFullYear();
      case 'MONTH':
      case 'AY':
        return new Date(toStr(evalExpr(rawArgs[0] ?? '', rows, visited)) || Date.now()).getMonth() + 1;
      case 'DAY':
      case 'GÜN':
        return new Date(toStr(evalExpr(rawArgs[0] ?? '', rows, visited)) || Date.now()).getDate();
      default:
        return '#NAME?';
    }
  }

  // 7. Single cell reference
  const ref = parseCellRef(expr);
  if (ref) {
    const key = `${ref.r}:${ref.c}`;
    if (visited.has(key)) return '#CIRC!';
    const raw = rows[ref.r]?.[ref.c] ?? '';
    return evalCellValue(raw, rows, visited, key);
  }

  return expr;
}

function evalCellValue(
  raw: string,
  rows: string[][],
  visited: Set<string>,
  selfKey?: string
): FormulaVal {
  if (!raw) return '';
  if (!raw.startsWith('=')) {
    const trimmed = raw.trim();
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
    return raw;
  }
  if (selfKey) visited.add(selfKey);
  try {
    return evalExpr(raw.slice(1), rows, visited);
  } catch {
    return '#ERR!';
  }
}

export function evaluateCell(raw: string, rows: string[][], r?: number, c?: number): string {
  if (!raw || !raw.startsWith('=')) return raw;
  const visited = new Set<string>();
  if (r !== undefined && c !== undefined) visited.add(`${r}:${c}`);
  return toStr(evalCellValue(raw, rows, visited));
}

export function formatCellDisplay(evaluated: string, style?: SpreadsheetCellStyle): string {
  if (!evaluated || evaluated.startsWith('#') || !style?.numFmt || style.numFmt === 'general') {
    return evaluated;
  }
  const n = Number(evaluated.replace(',', '.'));
  if (Number.isNaN(n)) return evaluated;
  switch (style.numFmt) {
    case 'number':
      return n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    case 'currency_try':
      return `${n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;
    case 'currency_usd':
      return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    case 'percent':
      return `${(n * 100).toFixed(1)}%`;
    default:
      return evaluated;
  }
}
