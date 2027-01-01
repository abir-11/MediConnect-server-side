/**
 * A minimal PDF writer (A4, Helvetica) for invoices, reports and summaries.
 * Written by hand so the backend needs no extra package.
 */
const WIDTH = 595;
const HEIGHT = 842;
const MARGIN = 48;
const BOTTOM = 70;

const BRAND = "#0d7c66";
const DEEP = "#103a31";
const INK = "#172d29";
const MUTED = "#526478";
const LINE = "#e5ece9";
const CANVAS = "#f5f8f7";

// Helvetica glyph widths for characters 32-126, in 1/1000 of the font size
const GLYPHS = [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
    556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833,
    722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556,
    556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334,
    260, 334, 584,
];

/** Helvetica has Latin letters only, so other characters are replaced. */
const clean = (value: string) =>
    value
        .replace(/৳/g, "BDT ")
        .replace(/[–—]/g, "-")
        .replace(/[‘’]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/[^\x20-\x7e]/g, "?");

const textWidth = (value: string, size: number, bold: boolean) =>
    ([...value].reduce((sum, char) => sum + (GLYPHS[char.charCodeAt(0) - 32] ?? 556), 0) * size * (bold ? 1.06 : 1)) / 1000;

const color = (hex: string) =>
    [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(" ");

type TTextOptions = { size?: number; bold?: boolean; color?: string; align?: "left" | "right" };

export type TColumn = { label: string; width: number; align?: "left" | "right" };

export class PdfDocument {
    private pages: string[][] = [];
    private y = 0;

    constructor(title: string, subtitle: string) {
        this.addPage();
        this.rect(0, 0, WIDTH, 100, DEEP);
        this.textAt("MediConnect", MARGIN, 46, { size: 22, bold: true, color: "#ffffff" });
        this.textAt(title, MARGIN, 72, { size: 12, bold: true, color: "#a9e7d5" });
        this.textAt(subtitle, WIDTH - MARGIN, 72, { size: 10, color: "#ffffff", align: "right" });
        this.y = 128;
    }

    private addPage() {
        this.pages.push([]);
        this.y = 56;
    }

    private get page() {
        return this.pages[this.pages.length - 1];
    }

    private space(height: number) {
        if (this.y + height > HEIGHT - BOTTOM) this.addPage();
    }

    private rect(x: number, y: number, width: number, height: number, fill: string) {
        this.page.push(`${color(fill)} rg ${x} ${(HEIGHT - y - height).toFixed(1)} ${width} ${height.toFixed(1)} re f`);
    }

    private textAt(value: string, x: number, y: number, options: TTextOptions = {}) {
        const { size = 10, bold = false, align = "left" } = options;
        const line = clean(value);
        const left = align === "right" ? x - textWidth(line, size, bold) : x;
        const escaped = line.replace(/[\\()]/g, "\\$&");
        this.page.push(
            `BT ${color(options.color ?? INK)} rg /${bold ? "F2" : "F1"} ${size} Tf ${left.toFixed(1)} ${(HEIGHT - y).toFixed(1)} Td (${escaped}) Tj ET`,
        );
    }

    private wrap(value: string, width: number, size: number, bold = false) {
        const lines: string[] = [];
        let current = "";
        for (const word of clean(value).split(/\s+/)) {
            let rest = word;
            // Break a single word that is wider than the column
            while (textWidth(rest, size, bold) > width) {
                let cut = rest.length - 1;
                while (cut > 1 && textWidth(rest.slice(0, cut), size, bold) > width) cut -= 1;
                if (current) lines.push(current);
                current = "";
                lines.push(rest.slice(0, cut));
                rest = rest.slice(cut);
            }
            const next = current ? `${current} ${rest}` : rest;
            if (textWidth(next, size, bold) > width) {
                lines.push(current);
                current = rest;
            } else {
                current = next;
            }
        }
        if (current || !lines.length) lines.push(current);
        return lines;
    }

    heading(value: string) {
        this.space(70);
        this.y += 10;
        this.textAt(value, MARGIN, this.y + 12, { size: 13, bold: true, color: BRAND });
        this.y += 26;
    }

    paragraph(value: string) {
        for (const line of this.wrap(value, WIDTH - MARGIN * 2, 10)) {
            this.space(15);
            this.textAt(line, MARGIN, this.y + 10, { color: MUTED });
            this.y += 15;
        }
        this.y += 5;
    }

    /** Label/value pairs in two columns. */
    details(pairs: [string, string][]) {
        const column = (WIDTH - MARGIN * 2) / 2;
        for (let i = 0; i < pairs.length; i += 2) {
            const cells = pairs.slice(i, i + 2).map(([label, value]) => ({ label, lines: this.wrap(value, column - 16, 10, true) }));
            const height = 18 + Math.max(...cells.map((cell) => cell.lines.length)) * 13;
            this.space(height);
            cells.forEach((cell, index) => {
                const x = MARGIN + index * column;
                this.textAt(cell.label, x, this.y + 8, { size: 8.5, color: MUTED });
                cell.lines.forEach((line, n) => this.textAt(line, x, this.y + 21 + n * 13, { bold: true }));
            });
            this.y += height + 4;
        }
    }

    table(columns: TColumn[], rows: string[][]) {
        const total = WIDTH - MARGIN * 2;
        const header = () => {
            this.rect(MARGIN, this.y, total, 22, CANVAS);
            this.row(columns, columns.map((c) => [c.label]), 9, true, MUTED);
            this.y += 22;
        };
        this.space(50);
        header();
        for (const row of rows) {
            const cells = row.map((cell, i) => this.wrap(cell, columns[i].width * total - 12, 9.5));
            const height = Math.max(...cells.map((lines) => lines.length)) * 13 + 9;
            if (this.y + height > HEIGHT - BOTTOM) {
                this.addPage();
                header();
            }
            this.row(columns, cells, 9.5, false, INK);
            this.y += height;
            this.rect(MARGIN, this.y, total, 0.8, LINE);
        }
        this.y += 12;
    }

    private row(columns: TColumn[], cells: string[][], size: number, bold: boolean, fill: string) {
        const total = WIDTH - MARGIN * 2;
        let x = MARGIN;
        columns.forEach((column, i) => {
            const width = column.width * total;
            const right = column.align === "right";
            cells[i].forEach((line, n) =>
                this.textAt(line, right ? x + width - 6 : x + 6, this.y + 14 + n * 13, { size, bold, color: fill, align: column.align }),
            );
            x += width;
        });
    }

    /** Right-aligned totals; the last line is emphasised. */
    totals(pairs: [string, string][]) {
        this.space(pairs.length * 20 + 10);
        pairs.forEach(([label, value], i) => {
            const last = i === pairs.length - 1;
            if (last) this.rect(WIDTH - MARGIN - 230, this.y, 230, 24, "#e7f5ef");
            const options = { bold: last, size: last ? 11.5 : 10, color: last ? BRAND : INK };
            this.textAt(label, WIDTH - MARGIN - 220, this.y + 16, options);
            this.textAt(value, WIDTH - MARGIN - 10, this.y + 16, { ...options, align: "right" });
            this.y += last ? 30 : 20;
        });
    }

    bars(items: { label: string; value: number }[]) {
        const max = Math.max(...items.map((item) => item.value), 1);
        this.space(items.length * 22);
        for (const item of items) {
            this.textAt(item.label, MARGIN, this.y + 13, { size: 9.5 });
            this.rect(MARGIN + 130, this.y + 3, 300, 13, CANVAS);
            if (item.value) this.rect(MARGIN + 130, this.y + 3, Math.round((item.value / max) * 300), 13, BRAND);
            this.textAt(String(item.value), WIDTH - MARGIN, this.y + 13, { size: 9.5, bold: true, align: "right" });
            this.y += 22;
        }
        this.y += 6;
    }

    build(footer: string): Buffer {
        const count = this.pages.length;
        this.pages.forEach((page, i) => {
            const y = 44;
            page.push(`${color(LINE)} rg ${MARGIN} ${y + 14} ${WIDTH - MARGIN * 2} 0.8 re f`);
            page.push(`BT ${color(MUTED)} rg /F1 8 Tf ${MARGIN} ${y} Td (${clean(footer).replace(/[\\()]/g, "\\$&")}  |  Page ${i + 1} of ${count}) Tj ET`);
        });

        const objects = [
            "<< /Type /Catalog /Pages 2 0 R >>",
            `<< /Type /Pages /Count ${count} /Kids [${this.pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] >>`,
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
        ];
        this.pages.forEach((page, i) => {
            const stream = page.join("\n");
            objects.push(
                `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${WIDTH} ${HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
                `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
            );
        });

        // Everything is ASCII, so string length equals byte length
        let body = "%PDF-1.4\n";
        const offsets = objects.map((object, i) => {
            const offset = body.length;
            body += `${i + 1} 0 obj\n${object}\nendobj\n`;
            return offset;
        });
        const xref = body.length;
        body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
        body += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
        body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
        return Buffer.from(body, "latin1");
    }
}

export const bdt = (amount: number) => `BDT ${amount.toLocaleString("en-US")}`;
