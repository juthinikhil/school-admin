export interface PdfTableColumn {
  label: string;
  widthChars?: number;
}

export interface PdfDocumentOptions {
  filename: string;
  schoolName?: string;
  title: string;
  subtitle?: string;
  metaPairs?: Array<[string, string]>;
  columns?: PdfTableColumn[];
  rows?: string[][];
  bodyLines?: string[];
  footerNote?: string;
}

function sanitizePdfText(value: string): string {
  return String(value ?? '')
    .replace(/₹/g, 'INR ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function padCell(value: string, width: number): string {
  const clean = String(value ?? '').replace(/₹/g, 'INR ').replace(/[^\x20-\x7E]/g, ' ').trim();
  if (clean.length >= width) return clean.slice(0, Math.max(1, width - 1)) + ' ';
  return clean + ' '.repeat(width - clean.length);
}

function wrapText(text: string, maxChars: number): string[] {
  const words = String(text ?? '').replace(/₹/g, 'INR ').replace(/[^\x20-\x7E]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    if (!cur) {
      cur = word;
    } else if (cur.length + 1 + word.length <= maxChars) {
      cur += ' ' + word;
    } else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function buildSimplePdfBytes(opts: PdfDocumentOptions): Uint8Array {
  const pageWidth = 595; // A4 pt
  const pageHeight = 842;
  const marginX = 44;

  const ops: string[] = [];

  // Header band
  ops.push('0.118 0.227 0.541 rg');
  ops.push(`0 ${pageHeight - 86} ${pageWidth} 86 re f`);

  // Header text
  ops.push('1 1 1 rg');
  ops.push('BT /F2 11 Tf 44 806 Td (' + sanitizePdfText(opts.schoolName || 'Telangana State Model High School • Classes 1-10') + ') Tj ET');
  ops.push('BT /F2 18 Tf 44 780 Td (' + sanitizePdfText(opts.title) + ') Tj ET');
  if (opts.subtitle) {
    ops.push('0.859 0.918 0.996 rg');
    ops.push('BT /F1 10 Tf 44 762 Td (' + sanitizePdfText(opts.subtitle) + ') Tj ET');
  }

  let y = 726;

  // Meta key-value grid
  if (opts.metaPairs && opts.metaPairs.length) {
    const boxHeight = Math.ceil(opts.metaPairs.length / 2) * 18 + 16;
    ops.push('0.969 0.980 0.996 rg');
    ops.push(`${marginX} ${y - boxHeight + 14} ${pageWidth - marginX * 2} ${boxHeight} re f`);
    ops.push('0.82 0.86 0.92 RG 0.8 w');
    ops.push(`${marginX} ${y - boxHeight + 14} ${pageWidth - marginX * 2} ${boxHeight} re S`);

    for (let i = 0; i < opts.metaPairs.length; i += 2) {
      const [k1, v1] = opts.metaPairs[i];
      ops.push('0.39 0.45 0.55 rg');
      ops.push(`BT /F2 9 Tf ${marginX + 12} ${y} Td (${sanitizePdfText(k1 + ':')}) Tj ET`);
      ops.push('0.06 0.09 0.16 rg');
      ops.push(`BT /F1 9.5 Tf ${marginX + 106} ${y} Td (${sanitizePdfText(v1)}) Tj ET`);

      if (opts.metaPairs[i + 1]) {
        const [k2, v2] = opts.metaPairs[i + 1];
        ops.push('0.39 0.45 0.55 rg');
        ops.push(`BT /F2 9 Tf 315 ${y} Td (${sanitizePdfText(k2 + ':')}) Tj ET`);
        ops.push('0.06 0.09 0.16 rg');
        ops.push(`BT /F1 9.5 Tf 402 ${y} Td (${sanitizePdfText(v2)}) Tj ET`);
      }
      y -= 18;
    }
    y -= 18;
  }

  // Body lines
  if (opts.bodyLines && opts.bodyLines.length) {
    ops.push('0.12 0.16 0.23 rg');
    for (const rawLine of opts.bodyLines) {
      for (const wrapped of wrapText(rawLine, 84)) {
        if (y < 90) break;
        ops.push(`BT /F1 10.5 Tf ${marginX} ${y} Td (${sanitizePdfText(wrapped)}) Tj ET`);
        y -= 16;
      }
    }
    y -= 10;
  }

  // Table block (uses monospace Courier /F3 for clean column alignment)
  if (opts.columns && opts.columns.length) {
    const widths = opts.columns.map((c) => c.widthChars || 18);
    const headerLine = opts.columns.map((c, idx) => padCell(c.label, widths[idx])).join(' ');

    ops.push('0.93 0.95 0.99 rg');
    ops.push(`${marginX} ${y - 5} ${pageWidth - marginX * 2} 18 re f`);
    ops.push('0.118 0.227 0.541 rg');
    ops.push(`BT /F3 8.5 Tf ${marginX + 6} ${y} Td (${sanitizePdfText(headerLine)}) Tj ET`);
    y -= 19;

    const rows = opts.rows || [];
    for (let r = 0; r < rows.length; r++) {
      if (y < 85) break;
      if (r % 2 === 1) {
        ops.push('0.98 0.985 0.995 rg');
        ops.push(`${marginX} ${y - 4} ${pageWidth - marginX * 2} 15 re f`);
      }
      const rowText = rows[r].map((cell, idx) => padCell(cell, widths[idx] || 16)).join(' ');
      ops.push('0.09 0.12 0.18 rg');
      ops.push(`BT /F3 8.5 Tf ${marginX + 6} ${y} Td (${sanitizePdfText(rowText)}) Tj ET`);
      y -= 15;
    }
  }

  // Footer
  ops.push('0.82 0.86 0.92 RG 0.7 w');
  ops.push(`${marginX} 64 m ${pageWidth - marginX} 64 l S`);
  ops.push('0.39 0.45 0.55 rg');
  const footer = opts.footerNote || 'Generated electronically by School OS Enterprise Edition • Valid without ink stamp for portal verification.';
  ops.push(`BT /F1 8.5 Tf ${marginX} 48 Td (${sanitizePdfText(footer)}) Tj ET`);
  ops.push(`BT /F1 8.5 Tf 420 34 Td (${sanitizePdfText('Issued: ' + new Date().toISOString().slice(0, 10))}) Tj ET`);

  const contentStream = ops.join('\n');
  const contentLen = new TextEncoder().encode(contentStream).length;

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n',
    `7 0 obj\n<< /Length ${contentLen} >>\nstream\n${contentStream}\nendstream\nendobj\n`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}

export function downloadPdfDocument(opts: PdfDocumentOptions): void {
  const bytes = buildSimplePdfBytes(opts);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = opts.filename.endsWith('.pdf') ? opts.filename : `${opts.filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
