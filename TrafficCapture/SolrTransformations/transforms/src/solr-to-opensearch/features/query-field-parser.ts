/**
 * Parses Solr field^boost weight strings used in DisMax parameters
 * (qf, pf, pf2, pf3).
 *
 * Input format: "title^2 content^1 tags^0.5" or "title content" (implicit boost 1.0)
 * Output: Array of { field, boost } objects.
 */

export interface FieldWeight {
  field: string;
  boost: number;
}

/**
 * Parse a space-separated field^boost string into an array of FieldWeight objects.
 *
 * Examples:
 *   parseFieldWeights("title^2 content^1")   → [{ field: "title", boost: 2 }, { field: "content", boost: 1 }]
 *   parseFieldWeights("title content")        → [{ field: "title", boost: 1 }, { field: "content", boost: 1 }]
 *   parseFieldWeights("")                     → []
 *   parseFieldWeights(null)                   → []
 */
export function parseFieldWeights(fieldString: string | null | undefined): FieldWeight[] {
  if (!fieldString || !fieldString.trim()) {
    return [];
  }

  const tokens = fieldString.trim().split(/\s+/);
  const result: FieldWeight[] = [];

  for (const token of tokens) {
    if (!token) continue;

    const caretIdx = token.lastIndexOf('^');

    if (caretIdx > 0 && caretIdx < token.length - 1) {
      const field = token.substring(0, caretIdx);
      const boostStr = token.substring(caretIdx + 1);
      const boost = parseFloat(boostStr);
      result.push({ field, boost: isNaN(boost) || boost < 0 ? 1.0 : boost });
    } else {
      // No caret, or caret at start/end — treat entire token as field name
      const field = token.replace(/\^$/, ''); // strip trailing ^ if present
      if (field) {
        result.push({ field, boost: 1.0 });
      }
    }
  }

  return result;
}
