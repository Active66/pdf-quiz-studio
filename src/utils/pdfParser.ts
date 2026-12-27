import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export { parseQuestionsFromText } from './questionParser';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface TextItemLike {
  str: string;
  transform: number[];
  width?: number;
}

/**
 * Extract structured text with preserved line breaks from a PDF File.
 */
export async function extractTextFromPdf(
  file: File,
  onProgress?: (currentPage: number, totalPages: number) => void
): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;
  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    onProgress?.(pageNum, totalPages);
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const items = (textContent.items as TextItemLike[]).filter(
      (item) => typeof item.str === 'string' && item.str.length > 0
    );

    // Group items by Y coordinate (line detection)
    const lines: Array<{ y: number; items: Array<{ x: number; str: string; width: number }> }> = [];
    const yTolerance = 3.5;

    for (const item of items) {
      const x = item.transform[4];
      const y = item.transform[5];
      const width = item.width ?? 0;

      let line = lines.find((l) => Math.abs(l.y - y) <= yTolerance);
      if (!line) {
        line = { y, items: [] };
        lines.push(line);
      }
      line.items.push({ x, str: item.str, width });
    }

    // Sort top-to-bottom (higher Y is higher on page in PDF coordinates)
    lines.sort((a, b) => b.y - a.y);

    const formattedLines = lines.map((line) => {
      line.items.sort((a, b) => a.x - b.x);
      let lineStr = '';
      let prevEndX = -Infinity;
      for (const it of line.items) {
        if (
          prevEndX !== -Infinity &&
          it.x - prevEndX > 2.5 &&
          !lineStr.endsWith(' ') &&
          !it.str.startsWith(' ')
        ) {
          lineStr += ' ';
        }
        lineStr += it.str;
        prevEndX = it.x + it.width;
      }
      return lineStr.trim();
    });

    pageTexts.push(formattedLines.filter(Boolean).join('\n'));
  }

  return pageTexts.join('\n\n');
}
