import type { InterviewPrepPackage } from '../types/edubridge';

function escapePdfText(text: string): string {
  // Replace non-ASCII characters (like ₹) with safe ASCII equivalents for built-in Helvetica Type1 font
  const ascii = text
    .replace(/₹/g, 'INR ')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/·/g, '|')
    .replace(/[^\x20-\x7E]/g, ' ');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars = 84): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > maxChars) {
      if (current) lines.push(current);
      current = w;
    } else {
      current = (current + ' ' + w).trim();
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

/**
 * Generates a valid, multi-line PDF 1.4 string in pure TypeScript (zero heavy binary dependencies)
 * for downloadable Stage 5 Interview Prep Notes.
 */
export function buildInterviewNotesPdfString(prep: InterviewPrepPackage): string {
  const rawLines: Array<{ text: string; bold?: boolean; size?: number }> = [];

  rawLines.push({ text: 'EduBridge Interview Preparation Brief', bold: true, size: 16 });
  rawLines.push({ text: `${prep.scholarshipName} - Round ${prep.roundNumber}: ${prep.roundTitle}`, bold: true, size: 11 });
  rawLines.push({ text: '' });

  rawLines.push({ text: 'EXECUTIVE SUMMARY', bold: true, size: 11 });
  for (const l of wrapText(prep.pdfNotes.executiveSummary, 86)) {
    rawLines.push({ text: l, size: 10 });
  }
  rawLines.push({ text: '' });

  rawLines.push({ text: 'KEY TALKING POINTS', bold: true, size: 11 });
  for (const pt of prep.pdfNotes.keyTalkingPoints) {
    for (const l of wrapText(`- ${pt}`, 84)) {
      rawLines.push({ text: l, size: 10 });
    }
  }
  rawLines.push({ text: '' });

  rawLines.push({ text: 'ALIGNMENT WITH SUBMITTED APPLICATION', bold: true, size: 11 });
  for (const al of prep.pdfNotes.applicationAlignment) {
    rawLines.push({ text: `* ${al.topic}:`, bold: true, size: 10 });
    for (const l of wrapText(`  Submitted: ${al.submittedHighlight}`, 82)) {
      rawLines.push({ text: l, size: 9.5 });
    }
    for (const l of wrapText(`  Advice: ${al.panelAdvice}`, 82)) {
      rawLines.push({ text: l, size: 9.5 });
    }
  }
  rawLines.push({ text: '' });

  rawLines.push({ text: 'LIKELY PANEL QUESTIONS & STRATEGY', bold: true, size: 11 });
  for (const q of prep.pdfNotes.likelyQuestions) {
    for (const l of wrapText(`Q: ${q.question}`, 84)) {
      rawLines.push({ text: l, bold: true, size: 10 });
    }
    for (const l of wrapText(`Strategy: ${q.suggestedApproach}`, 84)) {
      rawLines.push({ text: l, size: 9.5 });
    }
  }

  // Paginate into PDF pages (max ~46 lines per page)
  const pages: typeof rawLines[] = [];
  const linesPerPage = 45;
  for (let i = 0; i < rawLines.length; i += linesPerPage) {
    pages.push(rawLines.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) pages.push([{ text: 'EduBridge Notes' }]);

  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: F1 Regular, 4: F2 Bold
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  const pageObjIds: number[] = [];
  const contentStartId = 5;

  // Placeholder for 2 0 obj (filled after page count known)
  objects.push('');
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');

  pages.forEach((pageLines, idx) => {
    const pageObjId = contentStartId + idx * 2;
    const streamObjId = pageObjId + 1;
    pageObjIds.push(pageObjId);

    const streamOps: string[] = ['BT'];
    let y = 760;
    for (const line of pageLines) {
      const fontRef = line.bold ? '/F2' : '/F1';
      const fontSize = line.size || 10;
      const safe = escapePdfText(line.text);
      streamOps.push(`${fontRef} ${fontSize} Tf`);
      streamOps.push(`1 0 0 1 48 ${y} Tm`);
      streamOps.push(`(${safe}) Tj`);
      y -= fontSize + 5;
    }
    streamOps.push('ET');
    const streamData = streamOps.join('\n');

    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamObjId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${streamObjId} 0 obj\n<< /Length ${streamData.length} >>\nstream\n${streamData}\nendstream\nendobj\n`
    );
  });

  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>\nendobj\n`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return pdf;
}

export function buildInterviewNotesPdfBlob(prep: InterviewPrepPackage): Blob {
  const pdf = buildInterviewNotesPdfString(prep);
  return new Blob([pdf], { type: 'application/pdf' });
}
