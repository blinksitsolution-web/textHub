/** Replaces {{field}} tokens. Unknown fields become an empty string. */
export function applyMerge(template: string, fields: Record<string, string | undefined>): string {
  return template.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    return fields[key] ?? '';
  });
}
