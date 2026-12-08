/**
 * Small string helpers written as plain loops/indexOf instead of regular expressions, so their running
 * time is always linear in the input length (no backtracking on hostile input).
 */

/**
 * A simple "looks like an email" check: no whitespace, exactly one "@" with something before it, and a dot
 * inside the domain that is followed by at least `minTld` characters. It is a format check only.
 */
export function looksLikeEmail(value: string, minTld = 1): boolean {
  if (/\s/.test(value)) return false;
  const at = value.indexOf('@');
  if (at < 1 || at !== value.lastIndexOf('@')) return false;
  const domain = value.slice(at + 1);
  const dot = domain.indexOf('.', 1);
  return dot !== -1 && domain.length - dot - 1 >= minTld;
}

/** Removes every copy of `ch` from the end of `text`. */
export function stripTrailing(text: string, ch: string): string {
  let end = text.length;
  while (end > 0 && text[end - 1] === ch) end--;
  return text.slice(0, end);
}
