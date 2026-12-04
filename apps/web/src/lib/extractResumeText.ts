/**
 * extractResumeText — browser-only text extraction for the Local Analysis
 * mode. PDF via pdfjs-dist, DOCX via mammoth. Both libraries are loaded
 * dynamically so they never ship in (or break) server-rendered bundles.
 */

export async function extractResumeText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  const type = file.type || '';

  if (type === 'application/pdf' || name.endsWith('.pdf')) {
    return extractPdfText(file);
  }
  if (
    type.includes('wordprocessingml') ||
    type === 'application/msword' ||
    name.endsWith('.docx') ||
    name.endsWith('.doc')
  ) {
    return extractDocxText(file);
  }
  if (type.startsWith('text/') || name.endsWith('.txt') || name.endsWith('.md')) {
    return file.text();
  }
  throw new Error('Unsupported file type — please upload a PDF or DOCX resume, or paste your resume text instead.');
}

async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    // Bundle the matching worker with the app (Next.js / Turbopack asset URL).
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url,
    ).toString();
  }

  const data = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data }).promise;

  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let current = '';
    for (const item of content.items as Array<{ str?: string; hasEOL?: boolean }>) {
      if (typeof item.str !== 'string') continue;
      current += item.str;
      if (item.hasEOL) {
        lines.push(current);
        current = '';
      } else {
        current += ' ';
      }
    }
    if (current.trim()) lines.push(current);
    pages.push(lines.join('\n'));
  }
  return pages.join('\n\n');
}

async function extractDocxText(file: File): Promise<string> {
  const mammoth = await import('mammoth');
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
}
