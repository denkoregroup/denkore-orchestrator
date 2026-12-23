/**
 * Finds "#123" pull request mentions in a run report's plain text, so the pages can link them.
 * Client-safe: a pure helper. The page builds the link from the report's own repo, so a mention
 * can only ever point at a PR (or issue) page in the project's repo.
 */

export type TextPart = string | { number: number };

/**
 * "#12" counts when nothing word-like, "#", "/" or "&" sits just before it and no word character
 * follows ("C#12", "abc#12", "#12abc", "&#12;", a URL ending in "/#12" and "#0" don't count).
 */
const PULL_REF = /(?<![\w#/&])#([1-9]\d{0,6})(?!\w)/g;

export function splitPullRefs(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(PULL_REF)) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push({ number: Number(match[1]) });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
