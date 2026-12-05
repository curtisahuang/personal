// A tiny, safe expression language for story files (no eval).
//
//   day <= 0                         comparisons: == != < <= > >=
//   hard && winner                   logic: && || !   (|| and && return values, like JS)
//   15 - day                         math: + - * / %  (+ also joins strings)
//   day == 1 ? 'day' : 'days'        ternary
//   love[boy]  quiz.answer           member access
//   ['kaito']                        array literals
//   max(a, b)  pick(list)            function calls (see FUNCTIONS in runner.js)
//
// Unknown names evaluate to undefined instead of throwing, so `winner` is simply falsy when unset.

const OPS = ["===", "!==", "==", "!=", "<=", ">=", "&&", "||", "<", ">", "+", "-", "*", "/", "%", "!", "?", ":", "(", ")", "[", "]", ",", "."];

function tokenize(src) {
  const toks = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1]))) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      toks.push({ t: "num", v: parseFloat(src.slice(i, j)) });
      i = j;
      continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1, s = "";
      while (j < src.length && src[j] !== c) {
        if (src[j] === "\\" && j + 1 < src.length) { s += src[j + 1]; j += 2; continue; }
        s += src[j++];
      }
      if (j >= src.length) throw new Error(`Unclosed string in: ${src}`);
      toks.push({ t: "str", v: s });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_$]/.test(src[j])) j++;
      toks.push({ t: "id", v: src.slice(i, j) });
      i = j;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new Error(`Unexpected "${c}" in: ${src}`);
    toks.push({ t: "op", v: op });
    i += op.length;
  }
  return toks;
}

function parse(src) {
  const toks = tokenize(src);
  let p = 0;
  const peek = (v) => toks[p] && toks[p].t === "op" && toks[p].v === v;
  const eat = (v) => {
    if (!peek(v)) throw new Error(`Expected "${v}" in: ${src}`);
    p++;
  };

  const binary = (next, ops) => () => {
    let left = next();
    while (toks[p] && toks[p].t === "op" && ops.includes(toks[p].v)) {
      const op = toks[p++].v;
      left = { k: "bin", op, a: left, b: next() };
    }
    return left;
  };

  function primary() {
    const tok = toks[p++];
    if (!tok) throw new Error(`Unexpected end of: ${src}`);
    if (tok.t === "num" || tok.t === "str") return { k: "lit", v: tok.v };
    if (tok.t === "id") {
      if (tok.v === "true") return { k: "lit", v: true };
      if (tok.v === "false") return { k: "lit", v: false };
      if (tok.v === "null") return { k: "lit", v: null };
      return { k: "id", v: tok.v };
    }
    if (tok.v === "(") { const e = ternary(); eat(")"); return e; }
    if (tok.v === "[") {
      const items = [];
      while (!peek("]")) { items.push(ternary()); if (!peek("]")) eat(","); }
      eat("]");
      return { k: "arr", items };
    }
    throw new Error(`Unexpected "${tok.v}" in: ${src}`);
  }
  function postfix() {
    let e = primary();
    for (;;) {
      if (peek(".")) { p++; const id = toks[p++]; e = { k: "mem", o: e, key: { k: "lit", v: id.v } }; }
      else if (peek("[")) { p++; const key = ternary(); eat("]"); e = { k: "mem", o: e, key }; }
      else if (peek("(")) {
        p++;
        const args = [];
        while (!peek(")")) { args.push(ternary()); if (!peek(")")) eat(","); }
        eat(")");
        e = { k: "call", f: e, args };
      } else return e;
    }
  }
  function unary() {
    if (peek("!")) { p++; return { k: "not", a: unary() }; }
    if (peek("-")) { p++; return { k: "neg", a: unary() }; }
    return postfix();
  }
  const mul = binary(unary, ["*", "/", "%"]);
  const add = binary(mul, ["+", "-"]);
  const cmp = binary(add, ["<", "<=", ">", ">="]);
  const eq = binary(cmp, ["==", "!=", "===", "!=="]);
  const and = binary(eq, ["&&"]);
  const or = binary(and, ["||"]);
  function ternary() {
    const c = or();
    if (!peek("?")) return c;
    p++;
    const a = ternary();
    eat(":");
    return { k: "tern", c, a, b: ternary() };
  }

  const ast = ternary();
  if (p < toks.length) throw new Error(`Unexpected "${toks[p].v}" in: ${src}`);
  return ast;
}

function run(n, scope, fns) {
  switch (n.k) {
    case "lit": return n.v;
    case "id": return scope.get(n.v);
    case "arr": return n.items.map((x) => run(x, scope, fns));
    case "mem": {
      const o = run(n.o, scope, fns);
      return o == null ? undefined : o[run(n.key, scope, fns)];
    }
    case "call": {
      if (n.f.k !== "id" || !Object.hasOwn(fns, n.f.v)) throw new Error(`Unknown function "${n.f.v ?? "?"}"`);
      return fns[n.f.v](...n.args.map((x) => run(x, scope, fns)));
    }
    case "not": return !run(n.a, scope, fns);
    case "neg": return -run(n.a, scope, fns);
    case "tern": return run(n.c, scope, fns) ? run(n.a, scope, fns) : run(n.b, scope, fns);
    case "bin": {
      if (n.op === "&&") return run(n.a, scope, fns) && run(n.b, scope, fns);
      if (n.op === "||") return run(n.a, scope, fns) || run(n.b, scope, fns);
      const a = run(n.a, scope, fns), b = run(n.b, scope, fns);
      switch (n.op) {
        case "+": return a + b;
        case "-": return a - b;
        case "*": return a * b;
        case "/": return a / b;
        case "%": return a % b;
        case "<": return a < b;
        case "<=": return a <= b;
        case ">": return a > b;
        case ">=": return a >= b;
        case "==": case "===": return a === b;
        case "!=": case "!==": return a !== b;
      }
    }
  }
  throw new Error(`Bad expression node ${n.k}`);
}

const cache = new Map();

// Parse (and cache) an expression; throws on a syntax error. Exported for the story checker.
export function compile(src) {
  let ast = cache.get(src);
  if (!ast) { ast = parse(src); cache.set(src, ast); }
  return ast;
}

export function evaluate(src, scope, fns = {}) {
  if (typeof src !== "string") return src;
  return run(compile(src), scope, fns);
}

// "Day {15 - day}" -> "Day 4". A string that is exactly one "{...}" returns the raw value (arrays, numbers…).
const SLOT = /\{([^{}]+)\}/g;
export function interpolate(str, scope, fns) {
  if (typeof str !== "string" || !str.includes("{")) return str;
  const whole = str.match(/^\{([^{}]+)\}$/);
  if (whole) return evaluate(whole[1], scope, fns);
  return str.replace(SLOT, (_, e) => {
    const v = evaluate(e, scope, fns);
    return v == null ? "" : String(v);
  });
}
