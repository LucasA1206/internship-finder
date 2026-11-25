const AI_TELL_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\s*—\s*/g, ", "],
  [/\s*--\s*/g, ", "],
  [/\bI hope this email finds you well[.,!]?\s*/gi, ""],
  [/\bFurthermore,\s*/gi, "Also, "],
  [/\bMoreover,\s*/gi, "Also, "],
  [/\bAdditionally,\s*/gi, "Also, "],
  [/\bUtilize\b/g, "Use"],
  [/\butilize\b/g, "use"],
  [/\bPassionate about\b/gi, "Interested in"],
  [/\bSpearheaded\b/g, "Built"],
  [/\bspearheaded\b/g, "built"],
  [/\bStreamlined\b/g, "Simplified"],
  [/\bstreamlined\b/g, "simplified"],
];

export function deterministicHumanize(text: string): string {
  let out = text;
  for (const [pattern, replacement] of AI_TELL_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}
