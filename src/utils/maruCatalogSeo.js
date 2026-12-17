// One eligibility/path rule shared by the static build and storefront links.
export const MARU_CATALOG_HUB = '/maru-catalogs';
export const MARU_CATALOG_LABEL = '이건·동화·구정 마루 PDF 카탈로그';
const ASSET = /^\/samplebook-assets\/maru\/[a-z0-9-]+-[a-f0-9]{8}\.pdf$/;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIndexableMaruCatalog(book) {
  return Boolean(book &&
    book.category === '마루' && book.catalogStatus === 'verified' &&
    book.catalogType === 'pdf' &&
    typeof book.id === 'string' && ID.test(book.id) &&
    typeof book.pdf === 'string' && ASSET.test(book.pdf) &&
    book.catalogUrl === book.pdf && book.cover === book.pdf.replace(/\.pdf$/, '.jpg') &&
    Number.isInteger(book.pdfPages) && book.pdfPages > 0 &&
    ['title', 'description', 'brand', 'catalogProvider'].every(k =>
      typeof book[k] === 'string' && book[k].trim()) &&
    typeof book.verifiedAt === 'string' && DATE.test(book.verifiedAt) &&
    Number.isFinite(Date.parse(book.verifiedAt)) &&
    new Date(book.verifiedAt).toISOString().slice(0, 10) === book.verifiedAt);
}

export function maruCatalogPath(book) {
  return isIndexableMaruCatalog(book) ? `${MARU_CATALOG_HUB}/${book.id}` : null;
}

export function maruCatalogName(book) {
  return book.title.startsWith(book.brand)
    ? book.title : `${book.catalogProvider} ${book.title}`;
}

export function collectMaruCatalogs(books) {
  const ids = new Set();
  const pdfs = new Set();
  const catalogs = [];
  for (const book of books) {
    // Fail rather than silently turn a malformed local verified PDF into an orphan.
    if (book.category !== '마루' || book.catalogStatus !== 'verified' ||
        !String(book.pdf || '').startsWith('/samplebook-assets/maru/')) continue;
    if (!isIndexableMaruCatalog(book)) throw new Error(`Invalid maru catalog: ${book.id}`);
    if (ids.has(book.id) || pdfs.has(book.pdf)) throw new Error(`Duplicate maru catalog: ${book.id}`);
    ids.add(book.id);
    pdfs.add(book.pdf);
    catalogs.push(book);
  }
  if (!catalogs.length) throw new Error('No verified local maru catalogs found');
  return catalogs;
}
