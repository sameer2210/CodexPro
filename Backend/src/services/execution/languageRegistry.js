/**
 * Canonical language registry for CodeX execution.
 * Maps normalized language keys/aliases to verified Judge0 CE language IDs
 * and supports dynamic discovery via Judge0 GET /languages.
 */

const VERIFIED_FALLBACK_IDS = Object.freeze({
  javascript: 63,
  js: 63,
  node: 63,
  python: 71,
  py: 71,
  python3: 71,
  java: 62,
  cpp: 54,
  "c++": 54,
  c: 50,
  csharp: 51,
  "c#": 51,
  cs: 51,
  typescript: 74,
  ts: 74,
  go: 60,
  golang: 60,
  rust: 73,
  rs: 73,
  php: 68,
  ruby: 72,
  rb: 72,
});

const LANGUAGE_PATTERNS = Object.freeze({
  javascript: /^JavaScript \(Node\.js/i,
  python: /^Python \(3\./i,
  java: /^Java \((Open)?JDK/i,
  cpp: /^C\+\+ \(GCC/i,
  c: /^C \(GCC/i,
  csharp: /^C# \(Mono/i,
  typescript: /^TypeScript/i,
  go: /^Go \(/i,
  rust: /^Rust \(/i,
  php: /^PHP \(/i,
  ruby: /^Ruby \(/i,
});

const ALIAS_TO_CANONICAL = Object.freeze({
  javascript: "javascript",
  js: "javascript",
  node: "javascript",
  python: "python",
  py: "python",
  python3: "python",
  java: "java",
  cpp: "cpp",
  "c++": "cpp",
  c: "c",
  csharp: "csharp",
  "c#": "csharp",
  cs: "csharp",
  typescript: "typescript",
  ts: "typescript",
  go: "go",
  golang: "go",
  rust: "rust",
  rs: "rust",
  php: "php",
  ruby: "ruby",
  rb: "ruby",
});

let cachedLanguages = null;
let cachedAt = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;

export const normalizeLanguageKey = (lang) => {
  const raw = String(lang || "").trim().toLowerCase();
  return ALIAS_TO_CANONICAL[raw] || null;
};

export const getLanguageById = (lang) => {
  const raw = String(lang || "").trim().toLowerCase();
  const canonical = normalizeLanguageKey(raw);
  if (!canonical) return undefined;

  if (cachedLanguages) {
    const pattern = LANGUAGE_PATTERNS[canonical];
    const match = cachedLanguages.find((l) => pattern?.test(l.name));
    if (match?.id) return match.id;
  }

  return VERIFIED_FALLBACK_IDS[canonical] ?? VERIFIED_FALLBACK_IDS[raw];
};

export const updateDiscoveredLanguages = (languages) => {
  if (!Array.isArray(languages)) return;
  cachedLanguages = languages.filter((l) => l && typeof l.id === "number" && l.name);
  cachedAt = Date.now();
};

export const isLanguageCacheFresh = () =>
  Boolean(cachedLanguages && Date.now() - cachedAt < CACHE_TTL_MS);

export const getSupportedLanguageKeys = () => Object.keys(LANGUAGE_PATTERNS);

export const getDiscoveredLanguageSummary = () => {
  const result = [];
  for (const canonical of Object.keys(LANGUAGE_PATTERNS)) {
    const id = getLanguageById(canonical);
    const discovered = cachedLanguages?.find((l) => l.id === id);
    result.push({
      key: canonical,
      id,
      name: discovered?.name || canonical,
      discovered: Boolean(discovered),
    });
  }
  return result;
};

export const clearLanguageCache = () => {
  cachedLanguages = null;
  cachedAt = 0;
};
