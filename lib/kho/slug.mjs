// Slug of a kho page: <ascii name>-q<qid number>. Plain ESM: lib/kho.ts and scripts/kho/list.mjs share it.
export const KHO_SLUG = /^([a-z0-9-]{0,80})-q(\d{1,12})$/;
export const khoQid = (slug) => {
  const m = KHO_SLUG.exec(slug);
  return m ? `Q${m[2]}` : null;
};
export const asciiSlug = (name) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
export const khoSlug = (name, qid) => {
  const base = asciiSlug(name);
  return `${base || 'person'}-${qid.toLowerCase()}`;
};
