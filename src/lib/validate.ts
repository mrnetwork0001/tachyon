// Request-body validation shared by API routes.

export const MAX_SOURCE_CHARS = 100_000;

export function readSourcePair(body: unknown): { code: string; testCode: string } | string {
  if (typeof body !== "object" || body === null) return "Body must be a JSON object.";
  const { code, testCode } = body as Record<string, unknown>;
  if (typeof code !== "string" || !code.trim()) return "`code` must be a non-empty string.";
  if (typeof testCode !== "string" || !testCode.trim()) return "`testCode` must be a non-empty string.";
  if (code.length > MAX_SOURCE_CHARS || testCode.length > MAX_SOURCE_CHARS) {
    return `\`code\` and \`testCode\` must each be under ${MAX_SOURCE_CHARS.toLocaleString()} characters.`;
  }
  return { code, testCode };
}
