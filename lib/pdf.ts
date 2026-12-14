import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { PDFFont, PDFPage } from "pdf-lib";

// A4 page
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 56;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BOTTOM = MARGIN; // lowest y for body text (the footer sits below it)

type Color = ReturnType<typeof rgb>;

const BRAND: Color = rgb(0.384, 0.314, 0.933); // violet-blue
const TEXT: Color = rgb(0.106, 0.114, 0.208);
const MUTED: Color = rgb(0.42, 0.44, 0.58);
const LINE: Color = rgb(0.85, 0.86, 0.93);
const CODE_BG: Color = rgb(0.945, 0.945, 0.98);
const HEADER_BG: Color = rgb(0.9, 0.89, 1);
const WHITE: Color = rgb(1, 1, 1);

// ---------------------------------------------------------------------------
// Text helpers. PDF standard fonts only know Latin letters, so anything else
// (emoji, Hindi script...) is removed instead of crashing the PDF.
// ---------------------------------------------------------------------------
function clean(text: string): string {
  return text
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u2022\u25CF\u25E6\u25AA]/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/\u2190/g, "<-")
    .replace(/[\u00A0\u2007\u202F]/g, " ")
    .replace(/\t/g, "    ")
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, "");
}

// Removes markdown marks (bold, italic, code, links) from one line of text
function inline(text: string): string {
  return clean(
    text
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/(^|[\s(])__([^_]+)__(?=[\s).,!?:;]|$)/g, "$1$2")
      .replace(/\*([^*\s][^*]*)\*/g, "$1")
      .replace(/(^|[\s(])_([^_]+)_(?=[\s).,!?:;]|$)/g, "$1$2")
      .replace(/`([^`]+)`/g, "$1")
  ).trim();
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];

  for (const rawLine of text.split("\n")) {
    const words = rawLine.split(/\s+/).filter(Boolean);

    if (words.length === 0) {
      lines.push("");
      continue;
    }

    let current = "";

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;

      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
        continue;
      }

      if (current) {
        lines.push(current);
        current = "";
      }

      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        current = word;
        continue;
      }

      // a very long word (like a URL): cut it into pieces
      let chunk = "";

      for (const ch of word) {
        if (chunk && font.widthOfTextAtSize(chunk + ch, size) > maxWidth) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }

      current = chunk;
    }

    lines.push(current);
  }

  return lines;
}

// Code lines keep their spaces. The font is monospace, so cut by character count.
function wrapCode(line: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const charWidth = font.widthOfTextAtSize("M", size) || size * 0.6;
  const perLine = Math.max(10, Math.floor(maxWidth / charWidth));

  if (line.length <= perLine) return [line];

  const out: string[] = [];

  for (let i = 0; i < line.length; i += perLine) {
    out.push(line.slice(i, i + perLine));
  }

  return out;
}

// ---------------------------------------------------------------------------
// The page writer: keeps track of the current position and starts new pages
// ---------------------------------------------------------------------------
class PdfWriter {
  private page!: PDFPage;
  private y = 0;

  constructor(
    private doc: PDFDocument,
    private regular: PDFFont,
    private bold: PDFFont,
    private mono: PDFFont
  ) {
    this.addPage();
  }

  private addPage() {
    this.page = this.doc.addPage([PAGE_W, PAGE_H]);
    this.y = PAGE_H - MARGIN;
  }

  private ensure(height: number) {
    if (this.y - height < BOTTOM) this.addPage();
  }

  private get atTop() {
    return this.y >= PAGE_H - MARGIN - 0.5;
  }

  gap(height: number) {
    this.y -= height;
  }

  title(title: string) {
    const size = 24;
    const lineH = size * 1.25;

    for (const line of wrapText(title, this.bold, size, CONTENT_W)) {
      this.ensure(lineH);
      this.page.drawText(line, { x: MARGIN, y: this.y - size, size, font: this.bold, color: BRAND });
      this.y -= lineH;
    }

    const date = new Date().toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    this.y -= 2;
    this.page.drawText(`Created with Quorix AI  |  ${date}`, {
      x: MARGIN,
      y: this.y - 10,
      size: 10,
      font: this.regular,
      color: MUTED,
    });
    this.y -= 22;

    this.page.drawLine({
      start: { x: MARGIN, y: this.y },
      end: { x: MARGIN + CONTENT_W, y: this.y },
      thickness: 1.2,
      color: BRAND,
    });
    this.y -= 16;
  }

  heading(level: number, text: string) {
    const size = [0, 19, 16, 13.5, 12.5, 12, 11.5][Math.min(Math.max(level, 1), 6)];
    const lineH = size * 1.3;
    const lines = wrapText(text, this.bold, size, CONTENT_W);

    if (!this.atTop) this.y -= level <= 2 ? 12 : 8;

    // keep the heading together with at least one line below it
    this.ensure(lineH * lines.length + 30);

    for (const line of lines) {
      this.page.drawText(line, {
        x: MARGIN,
        y: this.y - size,
        size,
        font: this.bold,
        color: level === 1 ? BRAND : TEXT,
      });
      this.y -= lineH;
    }

    if (level <= 2) {
      this.y -= 2;
      this.page.drawLine({
        start: { x: MARGIN, y: this.y },
        end: { x: MARGIN + CONTENT_W, y: this.y },
        thickness: 0.6,
        color: LINE,
      });
      this.y -= 8;
    } else {
      this.y -= 4;
    }
  }

  paragraph(text: string, after = 7) {
    const size = 11;
    const lineH = size * 1.5;

    for (const line of wrapText(text, this.regular, size, CONTENT_W)) {
      this.ensure(lineH);

      if (line) {
        this.page.drawText(line, { x: MARGIN, y: this.y - size, size, font: this.regular, color: TEXT });
      }

      this.y -= lineH;
    }

    this.y -= after;
  }

  listItem(marker: string | null, text: string, level: number) {
    const size = 11;
    const lineH = size * 1.5;
    const x = MARGIN + 6 + level * 18;
    const textX = x + (marker ? 22 : 13);
    const lines = wrapText(text, this.regular, size, PAGE_W - MARGIN - textX);

    lines.forEach((line, index) => {
      this.ensure(lineH);

      if (index === 0) {
        if (marker) {
          this.page.drawText(marker, { x, y: this.y - size, size, font: this.bold, color: BRAND });
        } else {
          this.page.drawCircle({ x: x + 3, y: this.y - size + 3.6, size: 1.8, color: BRAND });
        }
      }

      if (line) {
        this.page.drawText(line, { x: textX, y: this.y - size, size, font: this.regular, color: TEXT });
      }

      this.y -= lineH;
    });

    this.y -= 2;
  }

  quote(text: string) {
    const size = 11;
    const lineH = size * 1.5;

    this.y -= 4;

    for (const line of wrapText(text, this.regular, size, CONTENT_W - 18)) {
      this.ensure(lineH);
      this.page.drawRectangle({ x: MARGIN, y: this.y - lineH + 2, width: 2.5, height: lineH, color: BRAND });

      if (line) {
        this.page.drawText(line, { x: MARGIN + 12, y: this.y - size, size, font: this.regular, color: MUTED });
      }

      this.y -= lineH;
    }

    this.y -= 6;
  }

  code(lines: string[]) {
    const size = 9.5;
    const lineH = 13;
    const padX = 8;

    this.y -= 4;

    for (const sourceLine of lines) {
      for (const line of wrapCode(clean(sourceLine), this.mono, size, CONTENT_W - padX * 2)) {
        this.ensure(lineH);

        this.page.drawRectangle({ x: MARGIN, y: this.y - lineH, width: CONTENT_W, height: lineH, color: CODE_BG });

        if (line.trim()) {
          this.page.drawText(line, { x: MARGIN + padX, y: this.y - 10, size, font: this.mono, color: TEXT });
        }

        this.y -= lineH;
      }
    }

    this.y -= 10;
  }

  rule() {
    this.ensure(14);
    this.y -= 6;
    this.page.drawLine({
      start: { x: MARGIN, y: this.y },
      end: { x: MARGIN + CONTENT_W, y: this.y },
      thickness: 0.8,
      color: LINE,
    });
    this.y -= 10;
  }

  table(rows: string[][]) {
    const cols = Math.max(...rows.map((r) => r.length));
    const grid = rows.map((r) => Array.from({ length: cols }, (_, c) => inline(r[c] ?? "")));

    // column widths follow the text length (limited between 6 and 40)
    const weights = Array.from({ length: cols }, (_, c) =>
      Math.min(40, Math.max(6, ...grid.map((r) => r[c].length)))
    );
    const total = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map((w) => (CONTENT_W * w) / total);

    const size = 9.5;
    const lineH = 13;
    const padX = 5;
    const padY = 4;

    this.y -= 4;

    grid.forEach((cells, rowIndex) => {
      const header = rowIndex === 0;
      const font = header ? this.bold : this.regular;

      const wrapped = cells.map((cell, c) => wrapText(cell, font, size, widths[c] - padX * 2));
      const rowH = Math.max(...wrapped.map((w) => w.length)) * lineH + padY * 2;

      this.ensure(rowH);

      let x = MARGIN;

      cells.forEach((_, c) => {
        this.page.drawRectangle({
          x,
          y: this.y - rowH,
          width: widths[c],
          height: rowH,
          color: header ? HEADER_BG : WHITE,
          borderColor: LINE,
          borderWidth: 0.6,
        });

        wrapped[c].forEach((line, li) => {
          if (line) {
            this.page.drawText(line, {
              x: x + padX,
              y: this.y - padY - li * lineH - size,
              size,
              font,
              color: TEXT,
            });
          }
        });

        x += widths[c];
      });

      this.y -= rowH;
    });

    this.y -= 10;
  }
}

// ---------------------------------------------------------------------------
// Markdown -> writer calls
// ---------------------------------------------------------------------------
const RE_HEADING = /^(#{1,6})\s+(.*)$/;
const RE_FENCE = /^\s*```/;
const RE_BULLET = /^(\s*)[-*+]\s+(.*)$/;
const RE_NUMBER = /^(\s*)(\d+)[.)]\s+(.*)$/;
const RE_QUOTE = /^\s*>\s?(.*)$/;
const RE_RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const RE_TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

const isTableStart = (line: string, next?: string) =>
  line.includes("|") && next !== undefined && RE_TABLE_SEP.test(next) && next.includes("|");

const splitRow = (line: string) =>
  line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

function renderMarkdown(w: PdfWriter, markdown: string) {
  const lines = markdown.split("\n");
  let i = 0;

  const isSpecial = (line: string, next?: string) =>
    RE_HEADING.test(line) ||
    RE_FENCE.test(line) ||
    RE_BULLET.test(line) ||
    RE_NUMBER.test(line) ||
    RE_QUOTE.test(line) ||
    RE_RULE.test(line) ||
    isTableStart(line, next);

  while (i < lines.length) {
    const line = lines[i];
    const next = lines[i + 1];

    if (!line.trim()) {
      i++;
      continue;
    }

    // code block
    if (RE_FENCE.test(line)) {
      const code: string[] = [];
      i++;

      while (i < lines.length && !RE_FENCE.test(lines[i])) {
        code.push(lines[i]);
        i++;
      }

      i++; // closing fence
      w.code(code);
      continue;
    }

    // heading
    const heading = RE_HEADING.exec(line);

    if (heading) {
      const text = inline(heading[2]);
      if (text) w.heading(heading[1].length, text);
      i++;
      continue;
    }

    // horizontal rule
    if (RE_RULE.test(line)) {
      w.rule();
      i++;
      continue;
    }

    // table
    if (isTableStart(line, next)) {
      const rows: string[][] = [splitRow(line)];
      i += 2; // header + separator

      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        rows.push(splitRow(lines[i]));
        i++;
      }

      w.table(rows);
      continue;
    }

    // bullet list
    const bullet = RE_BULLET.exec(line);

    if (bullet) {
      w.listItem(null, inline(bullet[2]), Math.min(3, Math.floor(bullet[1].length / 2)));
      i++;
      continue;
    }

    // numbered list
    const numbered = RE_NUMBER.exec(line);

    if (numbered) {
      w.listItem(`${numbered[2]}.`, inline(numbered[3]), Math.min(3, Math.floor(numbered[1].length / 2)));
      i++;
      continue;
    }

    // quote
    const quote = RE_QUOTE.exec(line);

    if (quote) {
      w.quote(inline(quote[1]));
      i++;
      continue;
    }

    // paragraph: join the following plain lines
    const parts: string[] = [line];
    i++;

    while (i < lines.length && lines[i].trim() && !isSpecial(lines[i], lines[i + 1])) {
      parts.push(lines[i]);
      i++;
    }

    const text = inline(parts.join(" "));
    if (text) w.paragraph(text);
  }
}

// ---------------------------------------------------------------------------
// Main function: markdown text -> PDF file bytes
// ---------------------------------------------------------------------------
export async function markdownToPdf(markdown: string, title: string): Promise<Buffer> {
  const doc = await PDFDocument.create();

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);

  let body = markdown.replace(/\r\n/g, "\n").trim();
  let docTitle = title;

  // a first "# Title" line becomes the document title
  const first = /^#\s+(.+)\n?/.exec(body);

  if (first) {
    docTitle = inline(first[1]) || title;
    body = body.slice(first[0].length);
  }

  docTitle = inline(docTitle) || "Document";

  doc.setTitle(docTitle);
  doc.setCreator("Quorix AI");
  doc.setProducer("Quorix AI");

  const writer = new PdfWriter(doc, regular, bold, mono);

  writer.title(docTitle);
  renderMarkdown(writer, body);

  // footer on every page
  const pages = doc.getPages();

  pages.forEach((page, index) => {
    page.drawText("Quorix AI", { x: MARGIN, y: 28, size: 9, font: regular, color: MUTED });

    const label = `Page ${index + 1} of ${pages.length}`;
    const width = regular.widthOfTextAtSize(label, 9);

    page.drawText(label, { x: PAGE_W - MARGIN - width, y: 28, size: 9, font: regular, color: MUTED });
  });

  return Buffer.from(await doc.save());
}

// A safe file name from the title, for example "python-notes.pdf"
export function pdfFileName(title: string): string {
  const slug = clean(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);

  return `${slug || "document"}.pdf`;
}