export const BACKUP_MAX_BYTES = 24 * 1024 * 1024;
export const BACKUP_MAX_TOKENS = 1_500_000;
export const BACKUP_MAX_DEPTH = 128;

export function checkBackupText(text: string): void {
  const bytes = new Blob([text]).size;
  if (bytes > BACKUP_MAX_BYTES) {
    throw new Error("The backup exceeds the 24 MiB UTF-8 limit.");
  }
  let tokens = 0;
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '"') {
      tokens += 1;
      while (++i < text.length) {
        if (text[i] === "\\") {
          i += 1;
          continue;
        }
        if (text[i] === '"') break;
      }
    } else if (c === "{" || c === "[") {
      tokens += 1;
      depth += 1;
      if (depth > BACKUP_MAX_DEPTH) {
        throw new Error(`The backup exceeds max depth (${BACKUP_MAX_DEPTH}).`);
      }
    } else if (c === "}" || c === "]") {
      depth -= 1;
    } else if (c === "," || c === ":" || c === " " || c === "\n" || c === "\r" || c === "\t") {
      continue;
    } else {
      tokens += 1;
      while (i + 1 < text.length && !/[\s,\[\]{}"]/.test(text[i + 1])) i += 1;
    }
    if (tokens > BACKUP_MAX_TOKENS) {
      throw new Error("The backup exceeds the JSON token limit.");
    }
  }
}
