/**
 * Query q parameter — convert Solr q param to OpenSearch query DSL.
 *
 * Dispatches to the appropriate query builder based on the defType parameter:
 *   - "lucene" (default): standard Lucene query parser → query_string passthrough
 *   - "dismax": DisMax query parser → dis_max with per-field match queries
 *   - "edismax": Extended DisMax → dis_max + phrase boosts + boost queries
 *
 * Handles:
 *   - *:* → match_all
 *   - Everything else → query_string passthrough (for lucene defType)
 *
 * Also handles related Solr parameters that configure the query parser:
 *   - q.op → default_operator in query_string (AND or OR)
 *   - df → default_field in query_string
 *
 * Sets the main query on ctx.queryBuilder. The query-composer transform
 * later calls queryBuilder.build() to assemble the final query body.
 *
 * Request-only. All output is Maps for zero-serialization GraalVM interop.
 */
import type { MicroTransform } from '../pipeline';
import type { RequestContext, JavaMap } from '../context';
import { applyDisMaxQuery } from './deftype-dismax';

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

/** Apply the lucene/standard query parser logic. */
function applyLuceneQuery(ctx: RequestContext): void {
  const q = ctx.params.get('q') || '*:*';
  const mainQuery = parseSolrQuery(q);

  // Apply q.op and df to the query_string map if present.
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
}

export const request: MicroTransform<RequestContext> = {
  name: 'query-q',
  apply: (ctx) => {
    const defType = (ctx.params.get('defType') || 'lucene').toLowerCase().trim();

    switch (defType) {
      case 'lucene':
      case '':
        applyLuceneQuery(ctx);
        break;

      case 'dismax':
        applyDisMaxQuery(ctx, false);
        break;

      case 'edismax':
        applyDisMaxQuery(ctx, true);
        break;

      default:
        console.warn(
          `[query-q] Unsupported defType="${defType}", falling back to lucene parser. `
          + 'Supported values: lucene, dismax, edismax.',
        );
        applyLuceneQuery(ctx);
        break;
    }
  },
};
