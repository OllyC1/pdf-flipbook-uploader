export const clampPage = (page: number, total: number) =>
  Math.min(Math.max(Math.trunc(page) || 1, 1), Math.max(total, 1));

export const pageFromHash = (hash: string, total: number, fallback = 1) => {
  const match = hash.match(/^#page-(\d+)$/i);
  return match ? clampPage(Number(match[1]), total) : clampPage(fallback, total);
};

export const hashForPage = (page: number) => `#page-${Math.max(1, Math.trunc(page) || 1)}`;
