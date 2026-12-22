/**
 * CSS V JS LITERÁLOCH BEZ KOMENTÁROV A ODSADENIA — LEN V PRODUKČNOM BUILDE (audit výkonu 22. 12. 2026).
 *
 * Projekt drží CSS v template literáloch (`const HUB_CSS = ...`, `<style>{...}</style>`) a píše doň dlhé
 * komentáre s odôvodneniami. Minifikátor JS obsah reťazca nemení, takže komentáre aj odsadenie išli
 * do prehliadača. Tento plugin ich pri builde vyhodí; zdrojové súbory, dev server a testy sa nemenia.
 *
 * ČO SA POVAŽUJE ZA CSS (konzervatívne, podľa tvaru v zdroji — hľadá sa TypeScript parserom, nie vzorom):
 *   · literál priradený menu, ktoré obsahuje `CSS` alebo končí na `css` (deklarácia, priradenie, `+=`,
 *     vlastnosť objektu, telo šípkovej funkcie s takým menom),
 *   · obsah `<style>{...}</style>`,
 *   · vnorené literály v `${podmienka ? ... : ...}` takého literálu (nie argumenty volaní).
 *
 * ČO SA MENÍ: blokový komentár CSS zmizne, beh medzier a riadkov sa zrazí na jednu medzeru. Nič iné.
 * ČOHO SA NEDOTÝKA: výrazy `${...}` · reťazce v úvodzovkách (`content:"…"`, `url("…")`) · `url(...)`
 * bez úvodzoviek · escape sekvencie · komentár, cez ktorý prechádza `${...}` (ostáva celý — bez neho by
 * sa hodnota výrazu vypísala do CSS) · komentár natesno medzi dvoma znakmi (ostane z neho prázdny,
 * aby sa susedia nezliali do jedného slova).
 * KEĎ SI NIE JE ISTÝ, NEROBÍ NIČ: literál, v ktorom ostane otvorený reťazec alebo komentár (napr.
 * apostrof mimo komentára), sa nechá presne tak, ako je.
 */
import ts from 'typescript';
import type { Plugin } from 'vite';

const CSS_NAME = /CSS|css$/;
const isWs = (c: string) => c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === '\f';

type Mode = 'normal' | 'comment' | 'url' | '"' | "'";
type Edit = { start: number; end: number; text: string };

/**
 * Jeden kus literálu (text medzi apostrofom / `}` a `${` / apostrofom). Stav sa prenáša medzi kusmi,
 * lebo reťazec aj komentár smú cez výraz pokračovať. Vracia `null` = tomuto literálu nerozumiem.
 */
function minPart(src: string, mode: Mode, first: boolean, last: boolean): { out: string; mode: Mode } | null {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (mode === 'comment') {
      // Komentár otvorený pred výrazom: ostáva doslova až po svoj koniec.
      const e = src.indexOf('*/', i);
      if (e < 0) { out += src.slice(i); i = n; break; }
      out += src.slice(i, e + 2); i = e + 2; mode = 'normal'; continue;
    }
    if (mode === '"' || mode === "'") {
      if (c === '\\') { out += src.slice(i, i + 2); i += 2; continue; }
      if (c === '\n') return null; // CSS reťazec cez riadok nejde — skôr apostrof v texte než reťazec
      out += c; i += 1;
      if (c === mode) mode = 'normal';
      continue;
    }
    if (mode === 'url') {
      if (c === '\\') { out += src.slice(i, i + 2); i += 2; continue; }
      out += c; i += 1;
      if (c === ')') mode = 'normal';
      continue;
    }
    // ── normal ──
    if (c === '\\') { out += src.slice(i, i + 2); i += 2; continue; }
    if (c === '/' && src[i + 1] === '*') {
      const e = src.indexOf('*/', i + 2);
      if (e < 0) { out += src.slice(i); i = n; mode = 'comment'; break; }
      const before = out.length ? isWs(out[out.length - 1]) : first;
      const after = e + 2 < n ? isWs(src[e + 2]) : last;
      if (!before && !after) out += '/**/';
      i = e + 2; continue;
    }
    if (c === '"' || c === "'") { out += c; i += 1; mode = c; continue; }
    if (isWs(c)) {
      if (!out.length || !isWs(out[out.length - 1])) out += ' ';
      i += 1; continue;
    }
    if ((c === 'u' || c === 'U') && /^url\($/i.test(src.slice(i, i + 4))) {
      out += src.slice(i, i + 4); i += 4;
      let j = i; while (j < n && isWs(src[j])) j += 1;
      // `url("…")` rieši vetva reťazca; bez úvodzoviek sa obsah zátvorky neberie do rúk.
      if (src[j] !== '"' && src[j] !== "'") mode = 'url';
      continue;
    }
    out += c; i += 1;
  }
  return { out, mode };
}

export function minifyCssLiterals(code: string, fileName: string): string | null {
  if (!code.includes('`') || !/css|<style/i.test(code)) return null;
  const sf = ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, false, /\.tsx$/.test(fileName) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const edits: Edit[] = [];
  const done = new Set<ts.Node>();

  const doTemplate = (node: ts.NoSubstitutionTemplateLiteral | ts.TemplateExpression) => {
    if (done.has(node)) return;
    done.add(node);
    if (ts.isNoSubstitutionTemplateLiteral(node)) {
      const start = node.getStart(sf) + 1, end = node.end - 1;
      const r = minPart(code.slice(start, end), 'normal', true, true);
      if (r && r.mode === 'normal') edits.push({ start, end, text: r.out });
      return;
    }
    const local: Edit[] = [];
    const nested: ts.Expression[] = [];
    let mode: Mode = 'normal';
    {
      const start = node.head.getStart(sf) + 1, end = node.head.end - 2;
      const r = minPart(code.slice(start, end), mode, true, false);
      if (!r) return;
      mode = r.mode; local.push({ start, end, text: r.out });
    }
    for (const span of node.templateSpans) {
      // Vnorený literál je CSS len vtedy, keď stojí medzi pravidlami — nie vnútri reťazca či komentára.
      if (mode === 'normal') nested.push(span.expression);
      const tail = ts.isTemplateTail(span.literal);
      const start = span.literal.getStart(sf) + 1, end = span.literal.end - (tail ? 1 : 2);
      const r = minPart(code.slice(start, end), mode, false, tail);
      if (!r) return;
      mode = r.mode; local.push({ start, end, text: r.out });
    }
    if (mode !== 'normal') return;
    edits.push(...local);
    nested.forEach(descend);
  };

  /** Z výrazu vyberie literály, ktoré sú jeho HODNOTOU (cez ternár, `+`, `||`, zátvorky) — nie argumenty volaní. */
  const descend = (e: ts.Expression | undefined): void => {
    if (!e) return;
    if (ts.isNoSubstitutionTemplateLiteral(e) || ts.isTemplateExpression(e)) { doTemplate(e); return; }
    if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e) || ts.isSatisfiesExpression(e)) { descend(e.expression); return; }
    if (ts.isConditionalExpression(e)) { descend(e.whenTrue); descend(e.whenFalse); return; }
    if (ts.isBinaryExpression(e)) {
      const k = e.operatorToken.kind;
      if (k === ts.SyntaxKind.PlusToken || k === ts.SyntaxKind.BarBarToken || k === ts.SyntaxKind.QuestionQuestionToken) { descend(e.left); descend(e.right); }
      else if (k === ts.SyntaxKind.AmpersandAmpersandToken) descend(e.right);
      return;
    }
    if (ts.isArrowFunction(e) && !ts.isBlock(e.body)) descend(e.body);
  };

  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && CSS_NAME.test(node.name.text)) descend(node.initializer);
    else if (ts.isPropertyAssignment(node) && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) && CSS_NAME.test(node.name.text)) descend(node.initializer);
    else if (ts.isBinaryExpression(node) && ts.isIdentifier(node.left) && CSS_NAME.test(node.left.text)
      && (node.operatorToken.kind === ts.SyntaxKind.EqualsToken || node.operatorToken.kind === ts.SyntaxKind.PlusEqualsToken)) descend(node.right);
    else if (ts.isJsxElement(node) && ts.isIdentifier(node.openingElement.tagName) && node.openingElement.tagName.text === 'style') {
      for (const ch of node.children) if (ts.isJsxExpression(ch)) descend(ch.expression);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  if (!edits.length) return null;
  edits.sort((a, b) => b.start - a.start);
  let out = code;
  let changed = false;
  for (const ed of edits) {
    if (out.slice(ed.start, ed.end) === ed.text) continue;
    out = out.slice(0, ed.start) + ed.text + out.slice(ed.end);
    changed = true;
  }
  return changed ? out : null;
}

export function cssLiteralMin(): Plugin {
  let srcDir = '';
  return {
    name: 'css-literal-min',
    apply: 'build',
    enforce: 'pre',
    configResolved(c) { srcDir = c.root.replace(/\\/g, '/') + '/src/'; },
    transform(code, id) {
      if (!id.startsWith(srcDir) || !/\.tsx?$/.test(id)) return null;
      const out = minifyCssLiterals(code, id);
      // Mapa sa nevracia: build beží bez sourcemap a plugin mení len vnútro reťazcov.
      return out == null ? null : { code: out, map: null };
    },
  };
}
