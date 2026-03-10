/**
 * Query q parameter — convert Solr q param to OpenSearch query DSL.
 *
 * Handles:
 *   - *:* → match_all
 *   - Everything else → query_string passthrough (lets OpenSearch's Lucene
 *     query parser handle field:value, boolean operators, ranges, wildcards)
 *
 * Also handles related Solr parameters that configure the query parser:
 *   - q.op → default_operator in query_string (AND or OR)
 *   - df → default_field in query_string
 *
 * OpenSearch's query_string query uses the same Lucene QueryParser as Solr's
 * standard query parser, so boolean operators (AND, OR, NOT), grouping,
 * wildcards, fuzzy, proximity, boosting, ranges, and field queries all pass
 * through with identical semantics.
 *
 * Sets the main query on ctx.queryBuilder. The query-composer transform
 * later calls queryBuilder.build() to assemble the final query body.
 *
 * Request-only. All output is Maps for zero-serialization GraalVM interop.
 */
import type { MicroTransform } from '../pipeline';
import type { RequestContext, JavaMap } from '../context';

/** Exported for reuse by filter-query and other transforms that parse Solr query syntax. */
export function parseSolrQuery(q: string): JavaMap {
  const trimmed = q ? q.trim() : '';
  if (!trimmed || trimmed === '*:*') {
    return new Map([['match_all', new Map()]]);
  }

  // All non-match_all queries use query_string passthrough.
  // OpenSearch's query_string parser handles field:value, ranges, booleans,
  // wildcards, phrases, and fuzzy queries — all Lucene syntax that Solr also uses.
  return new Map([['query_string', new Map([['query', q]])]]);
}

export const request: MicroTransform<RequestContext> = {
  name: 'query-q',
  apply: (ctx) => {
    // Default to match_all when q is missing. Solr returns 400 without q param
    // unless defType=dismax with q.alt is set, but the shim is more permissive.
    const q = ctx.params.get('q') || '*:*';
    const mainQuery = parseSolrQuery(q);

    // Apply q.op and df to the query_string map if present.
    // These are Solr query parameters that configure the Lucene query parser.
    // They only apply to the main query, not to filter queries (fq).
    const qsMap = mainQuery.get('query_string');
    if (qsMap) {
      const qOp = ctx.params.get('q.op');
      if (qOp) {
        const normalized = qOp.toUpperCase();
        if (normalized === 'AND' || normalized === 'OR') {
          qsMap.set('default_operator', normalized);
        }
      }

      const df = ctx.params.get('df');
      if (df) {
        qsMap.set('default_field', df);
      }
    }

    ctx.queryBuilder.setMainQuery(mainQuery);
  },
};
