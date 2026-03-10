/**
 * DisMax / eDisMax query builder — constructs OpenSearch query DSL from
 * Solr DisMax parameters.
 *
 * Called by the query-q dispatcher when defType=dismax or defType=edismax.
 * Uses ctx.queryBuilder to set the main query and add boost clauses,
 * which the query-composer transform later assembles into the final body.
 *
 * Supported parameters:
 *   q, qf, mm, pf, ps, qs, tie, bq, q.alt, q.op, df
 *
 * Unsupported (logged with warnings):
 *   bf, pf2, pf3, ps2, ps3, uf, boost, lowercaseOperators, mm.autoRelax
 *
 * Output structure via QueryBuilder:
 *   - Main query: dis_max { queries: [match|query_string per qf field], tie_breaker }
 *   - Boost clauses: match_phrase per pf field, query_string per bq value
 *
 * All output is Maps for zero-serialization GraalVM interop.
 */
import type { RequestContext, JavaMap } from '../context';
import { parseFieldWeights, type FieldWeight } from './query-field-parser';

// --- Unsupported parameter definitions ---

interface UnsupportedParam {
  reason: string;
  impact: 'scoring' | 'filtering';
}

const DISMAX_UNSUPPORTED: Record<string, UnsupportedParam> = {
  bf: {
    reason: 'Solr boost functions have no OpenSearch query DSL equivalent',
    impact: 'scoring',
  },
};

const EDISMAX_UNSUPPORTED: Record<string, UnsupportedParam> = {
  ...DISMAX_UNSUPPORTED,
  pf2: { reason: 'Bigram phrase fields not implemented', impact: 'scoring' },
  pf3: { reason: 'Trigram phrase fields not implemented', impact: 'scoring' },
  ps2: { reason: 'Bigram phrase slop dropped (pf2 not supported)', impact: 'scoring' },
  ps3: { reason: 'Trigram phrase slop dropped (pf3 not supported)', impact: 'scoring' },
  uf: { reason: 'User fields restriction has no query-level OpenSearch equivalent', impact: 'filtering' },
  boost: { reason: 'Multiplicative boost functions have no OpenSearch equivalent', impact: 'scoring' },
  lowercaseOperators: { reason: 'Lowercase boolean operators not supported in match queries', impact: 'filtering' },
  'mm.autoRelax': { reason: 'Automatic mm relaxation not supported', impact: 'filtering' },
};

// --- Helpers ---

/** Check whether a query string contains quoted phrases (double-quoted substrings). */
function hasQuotedPhrases(q: string): boolean {
  return /"[^"]+"/.test(q);
}

/** Build a match query for a single field. */
function buildMatchQuery(field: string, query: string, boost: number, mm: string | null): JavaMap {
  const matchParams = new Map<string, any>([['query', query]]);
  if (boost !== 1.0) matchParams.set('boost', boost);
  if (mm) matchParams.set('minimum_should_match', mm);
  return new Map([['match', new Map([[field, matchParams]])]]);
}

/**
 * Build a query_string query scoped to a single field.
 * Used when q contains quoted phrases — query_string natively parses them
 * and supports phrase_slop for controlling slop on those phrases.
 */
function buildQueryStringFieldQuery(
  field: string, query: string, boost: number, mm: string | null, phraseSlop: number,
): JavaMap {
  const qsParams = new Map<string, any>([
    ['query', query],
    ['default_field', field],
  ]);
  if (boost !== 1.0) qsParams.set('boost', boost);
  if (mm) qsParams.set('minimum_should_match', mm);
  if (phraseSlop > 0) qsParams.set('phrase_slop', phraseSlop);
  return new Map([['query_string', qsParams]]);
}

/** Build a match_phrase query for a single field (used for pf phrase boosting). */
function buildPhraseQuery(field: string, query: string, boost: number, slop: number): JavaMap {
  const phraseParams = new Map<string, any>([['query', query]]);
  if (boost !== 1.0) phraseParams.set('boost', boost);
  if (slop > 0) phraseParams.set('slop', slop);
  return new Map([['match_phrase', new Map([[field, phraseParams]])]]);
}

/**
 * Parse a boost query (bq) string into an OpenSearch query clause.
 * Always uses query_string passthrough to preserve Lucene syntax and boost suffixes.
 */
function parseBoostQuery(bq: string): JavaMap {
  if (!bq || bq.trim() === '*:*') {
    return new Map([['match_all', new Map()]]);
  }
  return new Map([['query_string', new Map([['query', bq]])]]);
}

/** Log warnings for unsupported parameters present in the request. */
function warnUnsupportedParams(
  params: URLSearchParams,
  unsupportedDefs: Record<string, UnsupportedParam>,
  parserName: string,
): void {
  for (const [param, def] of Object.entries(unsupportedDefs)) {
    const value = params.get(param);
    if (value !== null) {
      console.warn(
        `[${parserName}] Unsupported parameter "${param}=${value}" dropped. `
        + `${def.reason}. `
        + `Impact: ${def.impact === 'scoring' ? 'document scores/ordering may differ from Solr' : 'query filtering may differ from Solr'}.`,
      );
    }
  }
}

// --- Main builder ---

/**
 * Build the DisMax/eDisMax query and set it on ctx.queryBuilder.
 *
 * Sets the main dis_max query via setMainQuery(), and adds pf/bq clauses
 * via addBoost(). The query-composer transform later calls build() to
 * assemble the final query body (potentially wrapping in bool with filters from fq).
 */
export function applyDisMaxQuery(ctx: RequestContext, isExtended: boolean): void {
  const parserName = isExtended ? 'eDisMax' : 'DisMax';

  // --- 1. Extract parameters ---
  const q = ctx.params.get('q') || '';
  const qf = ctx.params.get('qf');
  const pf = ctx.params.get('pf');
  const ps = parseInt(ctx.params.get('ps') || '0', 10);
  const qs = parseInt(ctx.params.get('qs') || '0', 10);
  const tie = parseFloat(ctx.params.get('tie') || '0.0');
  const qAlt = ctx.params.get('q.alt');
  const df = ctx.params.get('df');

  // Resolve effective mm: q.op=AND without explicit mm defaults to mm=100%.
  let mm = ctx.params.get('mm');
  if (!mm) {
    const qOp = ctx.params.get('q.op');
    if (qOp && qOp.toUpperCase() === 'AND') {
      mm = '100%';
    }
  }

  // bq can appear multiple times
  const bqValues: string[] = ctx.params.getAll('bq').filter(v => v && v.trim());

  // --- 2. Warn about unsupported parameters ---
  const unsupportedDefs = isExtended ? EDISMAX_UNSUPPORTED : DISMAX_UNSUPPORTED;
  warnUnsupportedParams(ctx.params, unsupportedDefs, parserName);

  // --- 3. Handle empty q with q.alt fallback ---
  if (!q.trim()) {
    if (qAlt) {
      // Parse q.alt as lucene syntax: *:* → match_all, else query_string passthrough
      const trimmedAlt = qAlt.trim();
      const altQuery: JavaMap = (!trimmedAlt || trimmedAlt === '*:*')
        ? new Map([['match_all', new Map()]])
        : new Map([['query_string', new Map([['query', trimmedAlt]])]]);
      ctx.queryBuilder.setMainQuery(altQuery);
      return;
    }
    // No q and no q.alt: Solr DisMax returns no results.
    ctx.queryBuilder.setMainQuery(new Map([['match_none', new Map()]]));
    return;
  }

  // --- 4. Parse field weights ---
  let queryFields: FieldWeight[] = parseFieldWeights(qf);
  const phraseFields: FieldWeight[] = parseFieldWeights(pf);

  // If no qf specified, fall back to df or query_string default field behavior
  if (queryFields.length === 0) {
    if (df) {
      queryFields.push({ field: df, boost: 1.0 });
    } else {
      // No qf and no df: use query_string with default field behavior
      console.warn(
        `[${parserName}] No qf and no df specified. Using query_string with default field behavior.`,
      );
      ctx.queryBuilder.setMainQuery(
        new Map([['query_string', new Map([['query', q]])]]),
      );
      return;
    }
  }

  // --- 5. Build main dis_max query ---
  // When q contains quoted phrases, use query_string (which natively parses them).
  // Otherwise use match queries (simpler, no Lucene syntax injection risk).
  const queryContainsQuotes = hasQuotedPhrases(q);
  const mainQueries: JavaMap[] = [];

  if (queryContainsQuotes) {
    for (const fw of queryFields) {
      mainQueries.push(buildQueryStringFieldQuery(fw.field, q, fw.boost, mm, qs));
    }
  } else {
    for (const fw of queryFields) {
      mainQueries.push(buildMatchQuery(fw.field, q, fw.boost, mm));
    }
  }

  const disMaxQuery = new Map<string, any>([['queries', mainQueries]]);
  if (tie > 0) disMaxQuery.set('tie_breaker', tie);

  const disMaxClause: JavaMap = new Map([['dis_max', disMaxQuery]]);
  ctx.queryBuilder.setMainQuery(disMaxClause);

  // --- 6. Build phrase boost queries (pf) ---
  // Strip quotes from q for phrase boosting — pf creates its own phrase queries
  const qForPhraseBoost = q.replace(/"/g, '');

  for (const fw of phraseFields) {
    ctx.queryBuilder.addBoost(buildPhraseQuery(fw.field, qForPhraseBoost, fw.boost, ps));
  }

  // --- 7. Build boost queries (bq) ---
  for (const bq of bqValues) {
    ctx.queryBuilder.addBoost(parseBoostQuery(bq));
  }
}
