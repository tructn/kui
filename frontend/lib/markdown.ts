/**
 * A small Markdown parser for release notes: headings, lists, paragraphs, fenced code and rules, with
 * bold, italic, inline code and links inside them. It builds data, never HTML, so the renderer can
 * only ever produce text nodes and raw HTML in the source stays visible as characters.
 */

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "code"; text: string }
  | { kind: "strong"; children: Inline[] }
  | { kind: "em"; children: Inline[] }
  | { kind: "link"; href: string; children: Inline[] };

export type Block =
  | { kind: "heading"; level: number; children: Inline[] }
  | { kind: "paragraph"; children: Inline[] }
  | { kind: "list"; ordered: boolean; items: Inline[][] }
  | { kind: "code"; text: string }
  | { kind: "rule" };

const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const BULLET = /^\s{0,3}[-*+]\s+(.*)$/;
const NUMBERED = /^\s{0,3}\d{1,9}[.)]\s+(.*)$/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const CONTINUATION = /^\s{2,}\S/;

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list = null as { ordered: boolean; items: string[] } | null;

  const endParagraph = () => {
    if (paragraph.length) blocks.push({ kind: "paragraph", children: parseInline(paragraph.join(" ")) });
    paragraph = [];
  };
  const endList = () => {
    if (list) blocks.push({ kind: "list", ordered: list.ordered, items: list.items.map(parseInline) });
    list = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = FENCE.exec(line);
    if (fence) {
      endParagraph();
      endList();
      const marker = fence[1];
      const code: string[] = [];
      while (++i < lines.length && !lines[i].trimStart().startsWith(marker)) code.push(lines[i]);
      blocks.push({ kind: "code", text: code.join("\n") });
      continue;
    }
    if (!line.trim()) {
      // A blank line ends a paragraph; a list carries on if the next item follows.
      endParagraph();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      endParagraph();
      endList();
      blocks.push({ kind: "heading", level: heading[1].length, children: parseInline(heading[2]) });
      continue;
    }
    if (RULE.test(line)) {
      endParagraph();
      endList();
      blocks.push({ kind: "rule" });
      continue;
    }
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    const item = bullet ?? numbered;
    if (item) {
      endParagraph();
      const ordered = numbered !== null;
      if (list?.ordered !== ordered) endList();
      list ??= { ordered, items: [] };
      list.items.push(item[1]);
      continue;
    }
    if (list && paragraph.length === 0 && CONTINUATION.test(line)) {
      list.items[list.items.length - 1] += ` ${line.trim()}`;
      continue;
    }
    endList();
    paragraph.push(line.trim());
  }
  endParagraph();
  endList();
  return blocks;
}

const isWordChar = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  let text = "";
  const push = (node: Inline) => {
    if (text) out.push({ kind: "text", text });
    text = "";
    out.push(node);
  };

  let i = 0;
  while (i < source.length) {
    const c = source[i];

    if (c === "\\" && i + 1 < source.length && /[\\`*_[\]()#+\-.!<>]/.test(source[i + 1])) {
      text += source[i + 1];
      i += 2;
      continue;
    }

    if (c === "`") {
      const end = source.indexOf("`", i + 1);
      if (end > i + 1) {
        push({ kind: "code", text: source.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    if ((c === "*" || c === "_") && source[i + 1] === c) {
      const marker = c + c;
      const end = source.indexOf(marker, i + 2);
      if (end > i + 2 && (c === "*" || (!isWordChar(source[i - 1]) && !isWordChar(source[end + 2])))) {
        push({ kind: "strong", children: parseInline(source.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }

    if ((c === "*" || c === "_") && source[i + 1] !== c && source[i + 1] !== " ") {
      const end = source.indexOf(c, i + 1);
      // `_` inside a word (snake_case) is just a character.
      const flanked = c === "*" || (!isWordChar(source[i - 1]) && !isWordChar(source[end + 1]));
      if (end > i + 1 && source[end - 1] !== " " && flanked) {
        push({ kind: "em", children: parseInline(source.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }

    if (c === "[") {
      const link = parseLink(source, i);
      if (link) {
        push({ kind: "link", href: link.href, children: parseInline(link.label) });
        i = link.end;
        continue;
      }
    }

    text += c;
    i++;
  }
  if (text) out.push({ kind: "text", text });
  return out;
}

/** `[label](href)` starting at `start`, allowing brackets nested in the label (`[[#47]](…)`). */
function parseLink(source: string, start: number): { label: string; href: string; end: number } | null {
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    if (source[i] === "\\") i++;
    else if (source[i] === "[") depth++;
    else if (source[i] === "]" && --depth === 0) {
      if (source[i + 1] !== "(") return null;
      const close = source.indexOf(")", i + 2);
      if (close < 0) return null;
      return { label: source.slice(start + 1, i), href: source.slice(i + 2, close).trim(), end: close + 1 };
    }
  }
  return null;
}
