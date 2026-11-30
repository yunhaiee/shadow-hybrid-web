// Privacy guard. Ported from the Shadow Hybrid prototype's firewall rules.
// If any rule matches, the text runs on-device only: it is never sent to the cloud.

export const RULES = [
  { id: "api_key", label: "API key", re: /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{8,}\b|\bAKIA[0-9A-Z]{12,}\b|\bAIza[0-9A-Za-z_-]{20,}\b/g },
  { id: "token", label: "Access token", re: /\bBearer\s+[A-Za-z0-9._-]{8,}/g },
  { id: "password", label: "Password", re: /\b(?:password|passwd|pwd)\s*(?:is|[:=])\s*\S+/gi },
  { id: "private_key", label: "Private key", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g },
  { id: "gov_id", label: "Government ID", re: /\b\d{3}-\d{2}-\d{4}\b/g },
  { id: "card", label: "Card number", re: /\b\d(?:[ -]?\d){12,15}\b/g },
  { id: "email", label: "Email address", re: /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g },
  { id: "phone", label: "Phone number", re: /(?<![\d.])\+?\d{1,3}[ -]\(?\d{2,4}\)?[ -]\d{3,4}[ -]\d{3,4}\b/g },
];

/** Returns the list of matches: [{label, start, end, text}] sorted by position. */
export function scan(text) {
  const hits = [];
  for (const rule of RULES) {
    rule.re.lastIndex = 0;
    for (const m of text.matchAll(rule.re)) {
      hits.push({ label: rule.label, start: m.index, end: m.index + m[0].length, text: m[0] });
    }
  }
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  // Drop overlaps so highlighting stays clean.
  const out = [];
  let last = -1;
  for (const h of hits) if (h.start >= last) { out.push(h); last = h.end; }
  return out;
}
