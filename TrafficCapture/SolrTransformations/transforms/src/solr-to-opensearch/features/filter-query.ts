/**
 * Filter query — convert Solr fq params to OpenSearch bool.filter clauses.
 *
 * Handles:
 *   - Single fq: fq=status:active
 *   - Multiple fq params: fq=status:active&fq=price:[1 TO 100] (AND'd together)
 *   - fq with complex Lucene syntax (ranges, booleans, wildcards, negation)
 *   - fq with local params: {!tag=dt}status:active (local params stripped)
 *   - Empty fq (ignored)
 *
 * Each fq value is parsed via query_string passthrough and added to
 * ctx.queryBuilder as a filter clause. The query-composer transform
 * later assembles the final bool query with must + filter.
 *
 * Request-only. All output is Maps for zero-serialization GraalVM interop.
 */
import type { MicroTransform } from '../pipeline';
import type { RequestContext } from '../context';
import { parseSolrQuery } from './query-q';

/**
 * Strip Solr local params prefix from a query string.
 * "{!tag=dt cache=false}status:active" → "status:active"
 * "status:active" → "status:active" (no-op)
 */
function stripLocalParams(fq: string): string {
  const trimmed = fq.trim();
  if (trimmed.startsWith('{!')) {
    const closeIdx = trimmed.indexOf('}');
    if (closeIdx >= 0) {
      return trimmed.slice(closeIdx + 1).trim();
    }
    // Unclosed {! prefix — log warning and pass through as-is.
    // OpenSearch query_string will likely fail, but the error will
    // surface at query time with context about the malformed fq.
    console.error(`[filter-query] Malformed local params in fq (unclosed '{!'): ${trimmed}`);
  }
  return trimmed;
}

export const request: MicroTransform<RequestContext> = {
  name: 'filter-query',
  match: (ctx) => ctx.params.has('fq'),
  apply: (ctx) => {
    // URLSearchParams.getAll() returns all values for multi-valued params
    const fqValues = ctx.params.getAll('fq');

    for (const raw of fqValues) {
      const stripped = stripLocalParams(raw);

      // Skip empty fq values
      if (!stripped) continue;

      // Parse using the same logic as query-q: *:* → match_all, else query_string
      const clause = parseSolrQuery(stripped);

      // match_all as a filter is a no-op (matches everything), skip it
      if (clause.has('match_all')) continue;

      ctx.queryBuilder.addFilter(clause);
    }
  },
};
