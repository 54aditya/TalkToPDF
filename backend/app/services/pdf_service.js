import fs from 'fs';
import pdfParse from 'pdf-parse';
import { logger } from '../core/logging.js';

export async function extract_text_from_pdf(storagePath) {
  try {
    const dataBuffer = fs.readFileSync(storagePath);
    const pages = [];

    function renderPage(pageData) {
      return pageData.getTextContent({ normalizeWhitespace: true }).then(function (textContent) {
        let text = '';
        if (textContent && textContent.items) {
          for (let item of textContent.items) {
            text += (item.str || '') + ' ';
          }
        }
        return text;
      });
    }

    let pageNum = 0;
    const options = {
      pagerender: function (pageData) {
        pageNum++;
        const currentNum = pageData && pageData.pageIndex !== undefined ? pageData.pageIndex + 1 : pageNum;
        return renderPage(pageData).then(function (pageText) {
          if (pageText && pageText.trim()) {
            pages.push([currentNum, pageText.trim()]);
          }
          return pageText;
        });
      },
    };

    let data;
    try {
      data = await pdfParse(dataBuffer, options);
    } catch (parseErr) {
      logger.warning(`Custom page render failed for PDF '${storagePath}': ${parseErr.message}; using standard parser fallback.`);
      data = await pdfParse(dataBuffer);
      if (data && data.text) {
        const pageSplits = data.text.split(/\f|\n\n\n+/);
        pageSplits.forEach((pText, i) => {
          if (pText.trim()) {
            pages.push([i + 1, pText.trim()]);
          }
        });
      }
    }

    const pageCount = (data && data.numpages) || pages.length || 1;
    logger.info(`Extracted text from ${pageCount} pages in ${storagePath}`);
    return { pages, page_count: pageCount };
  } catch (e) {
    logger.error(`Failed to extract text from PDF '${storagePath}': ${e.message}`);
    throw new Error(`Could not process PDF file: ${e.message}`);
  }
}

export function chunk_pages(pages, chunkSize = 800, chunkOverlap = 100) {
  const chunks = [];
  let chunkIndex = 0;

  for (const [pageNum, pageText] of pages) {
    const text = pageText.split(/\s+/).join(' ');
    let start = 0;
    while (start < text.length) {
      const end = start + chunkSize;
      const chunkText = text.substring(start, end);
      if (chunkText.trim()) {
        chunks.push({
          text: chunkText,
          page: pageNum,
          chunk_index: chunkIndex,
        });
        chunkIndex++;
      }
      start += chunkSize - chunkOverlap;
    }
  }

  logger.info(`Generated ${chunks.length} text chunks from ${pages.length} pages`);
  return chunks;
}
