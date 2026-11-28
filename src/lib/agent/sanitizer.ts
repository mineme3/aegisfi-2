const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const HTML_TAG_RE = /<[^>]+>/g;
const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /system\s*prompt/gi,
  /you\s+are\s+now\s+a/gi,
  /forget\s+everything/gi,
  /override\s+(trust\s+score|verdict|firewall)/gi,
];

/**
 * Sanitizes untrusted external text (scraped HTML/Markdown, on-chain metadata, memos)
 * before passing it to an LLM or UI per Solana Agent Security Guardrail W011.
 */
export function sanitizeUntrustedText(raw: string, maxChars = 4500): string {
  if (!raw) return "";

  let cleaned = raw
    .replace(CONTROL_CHARS_RE, " ")
    .replace(HTML_TAG_RE, " ")
    .replace(/\s+/g, " ")
    .trim();

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    cleaned = cleaned.replace(pattern, "[REDACTED_DIRECTIVE]");
  }

  if (cleaned.length > maxChars) {
    cleaned = `${cleaned.slice(0, maxChars)}…`;
  }
  return cleaned;
}

/**
 * Wraps untrusted text inside explicit delimiters for safe LLM prompt inclusion.
 */
export function wrapUntrustedBlock(label: string, content: string): string {
  const safe = sanitizeUntrustedText(content, 4000);
  return `<untrusted_${label}>\n${safe}\n</untrusted_${label}>`;
}
