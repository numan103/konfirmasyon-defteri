export const CONTENT_NEW_MS = 48 * 60 * 60 * 1000;
export function contentIsNew(publishedAt, now = Date.now()) {
  if (typeof publishedAt !== 'string' || !publishedAt.trim()) return false;
  const published = Date.parse(publishedAt), age = Number(now) - published;
  return Number.isFinite(published) && Number.isFinite(age) && age >= 0 && age < CONTENT_NEW_MS;
}
