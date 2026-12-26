import type { KnowledgeDoc } from '@forma/core';

export interface ParsedDocumentResult {
  title: string;
  sourceType: KnowledgeDoc['sourceType'];
  content: string;
  pageCount?: number;
}

/**
 * Parses PDF, Markdown, plain text, or source code files completely locally in the browser.
 * `pdfjs-dist` is dynamically imported ONLY when a PDF is uploaded so initial load has 0 overhead.
 */
export async function parseStudyFile(file: File): Promise<ParsedDocumentResult> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
    const [pdfjs, workerModule] = await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]);
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;

    const arrayBuffer = await file.arrayBuffer();
    const doc = await pdfjs.getDocument({ data: arrayBuffer }).promise;
    const pages: string[] = [];

    const maxPages = Math.min(doc.numPages, 120);
    for (let p = 1; p <= maxPages; p++) {
      const page = await doc.getPage(p);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (pageText) {
        pages.push(`[第 ${p} 页]\n${pageText}`);
      }
    }

    return {
      title: file.name.replace(/\.pdf$/i, ''),
      sourceType: 'pdf',
      content: pages.join('\n\n').slice(0, 220_000),
      pageCount: doc.numPages,
    };
  }

  const rawText = (await file.text()).slice(0, 180_000);
  const sourceType: KnowledgeDoc['sourceType'] = /\.(md|markdown)$/i.test(lower)
    ? 'markdown'
    : /\.(ts|tsx|js|jsx|py|rs|go|java|c|cpp|h|css|html|sql|json|yaml|yml)$/i.test(lower)
      ? 'code'
      : 'text';

  return {
    title: file.name,
    sourceType,
    content: rawText,
  };
}
