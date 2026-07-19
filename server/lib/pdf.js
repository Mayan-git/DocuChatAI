import pdfParse from 'pdf-parse/lib/pdf-parse.js'

const PAGE_MARKER = '\f'

/**
 * Extracts text from a PDF buffer, returning an array of per-page text.
 * pdf-parse doesn't split by page by default, so we hook its internal
 * pagerender callback to insert a form-feed marker between pages, then
 * split on it afterwards.
 */
export async function extractPagesFromPdf(buffer) {
  const pages = []

  await pdfParse(buffer, {
    pagerender: async (pageData) => {
      const textContent = await pageData.getTextContent()
      const pageText = textContent.items.map((item) => item.str).join(' ')
      pages.push(pageText)
      return pageText
    },
  })

  return pages.map((text, index) => ({
    pageNumber: index + 1,
    text: text.replace(/\s+/g, ' ').trim(),
  }))
}

export { PAGE_MARKER }
