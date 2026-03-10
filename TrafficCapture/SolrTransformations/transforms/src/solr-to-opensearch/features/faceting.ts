/**
 * Faceting — convert Solr facet.* params to OpenSearch aggregations.
 *
 * Request: Parses facet.field, facet.range, facet.query params and builds
 *   OpenSearch aggs body.
 * Response: Converts OpenSearch aggregations response into Solr facet_counts
 *   structure. Runs AFTER hits-to-docs (aggregations survive that transform).
 *
 * Supports:
 *   - Field faceting: facet.field, facet.limit, facet.offset, facet.mincount,
 *     facet.sort, facet.prefix, facet.missing, facet.exists, facet.excludeTerms
 *   - Range faceting: facet.range, facet.range.start/end/gap, facet.range.hardend,
 *     facet.range.other (before/after/between/all)
 *   - Query faceting: facet.query with Lucene query syntax
 *   - Per-field overrides: f.<field>.facet.* syntax
 *
 * Out of scope: pivot faceting, JSON Facet API, date math, tag/exclude,
 *   facet.range.include non-default modes.
 *
 * Request + response. All output is Maps for zero-serialization GraalVM interop.
 */
import type { MicroTransform } from '../pipeline';
import type { RequestContext, ResponseContext, JavaMap } from '../context';

// ---------------------------------------------------------------------------
// Parameter resolution with per-field overrides
// ---------------------------------------------------------------------------

/**
 * Resolve a facet parameter with per-field override support.
 * Priority: f.<field>.<param> > global <param> > defaultValue
 */
function resolveParam(
  params: URLSearchParams,
  fieldName: string,
  paramName: string,
  defaultValue: string | null = null,
): string | null {
  const perField = params.get(`f.${fieldName}.${paramName}`);
  if (perField !== null) return perField;
  const global = params.get(paramName);
  if (global !== null) return global;
  return defaultValue;
}

function resolveNumericParam(
  params: URLSearchParams,
  fieldName: string,
  paramName: string,
  defaultValue: number,
): number {
  const raw = resolveParam(params, fieldName, paramName);
  if (raw === null) return defaultValue;
  const n = Number(raw);
  return isNaN(n) ? defaultValue : n;
}

function resolveBoolParam(
  params: URLSearchParams,
  fieldName: string,
  paramName: string,
  defaultValue: boolean,
): boolean {
  const raw = resolveParam(params, fieldName, paramName);
  if (raw === null) return defaultValue;
  return raw.toLowerCase() === 'true';
}

// ---------------------------------------------------------------------------
// Query parser for facet.query
// ---------------------------------------------------------------------------

/**
 * Parse a Solr query string into an OpenSearch query clause for use in
 * filter aggregations. Handles common patterns (range, field:value) and
 * falls back to query_string for complex queries.
 */
function parseFacetQuery(q: string): JavaMap {
  if (!q || q.trim() === '' || q === '*:*') {
    return new Map([['match_all', new Map()]]);
  }

  // Range query: field:[lower TO upper] or field:{lower TO upper}
  const rangeMatch = /^([\w.\-]+):([\[{])(\S+)\s+TO\s+(\S+)([\]}])$/.exec(q.trim());
  if (rangeMatch) {
    const [, field, lBracket, lower, upper, rBracket] = rangeMatch;
    const rangeParams: [string, any][] = [];

    if (lower !== '*') {
      const lKey = lBracket === '[' ? 'gte' : 'gt';
      rangeParams.push([lKey, isNaN(Number(lower)) ? lower : Number(lower)]);
    }
    if (upper !== '*') {
      const uKey = rBracket === ']' ? 'lte' : 'lt';
      rangeParams.push([uKey, isNaN(Number(upper)) ? upper : Number(upper)]);
    }

    return new Map([['range', new Map([[field, new Map(rangeParams)]])]]);
  }

  // Everything else: pass through as query_string.
  // OpenSearch's query_string parser handles field:value, boolean operators,
  // phrases, wildcards, and all Lucene syntax — matching Solr's behavior.
  return new Map([['query_string', new Map([['query', q]])]]);
}

// ---------------------------------------------------------------------------
// Regex escaping for facet.prefix -> terms.include
// ---------------------------------------------------------------------------

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ---------------------------------------------------------------------------
// REQUEST TRANSFORM: Build aggs from facet.* params
// ---------------------------------------------------------------------------

function buildFieldAggs(params: URLSearchParams, aggs: JavaMap): void {
  const fields = params.getAll('facet.field');
  if (fields.length === 0) return;

  for (const field of fields) {
    const limit = resolveNumericParam(params, field, 'facet.limit', 100);
    const offset = resolveNumericParam(params, field, 'facet.offset', 0);
    const mincount = resolveNumericParam(params, field, 'facet.mincount', 0);
    const prefix = resolveParam(params, field, 'facet.prefix');
    const missing = resolveBoolParam(params, field, 'facet.missing', false);
    const exists = resolveBoolParam(params, field, 'facet.exists', false);
    const excludeTerms = resolveParam(params, field, 'facet.excludeTerms');

    // Sort default depends on limit: count when limit > 0, index when limit <= 0
    const sortDefault = limit > 0 ? 'count' : 'index';
    const sort = resolveParam(params, field, 'facet.sort', sortDefault);

    // --- Build terms aggregation ---
    const termsParams: [string, any][] = [['field', field]];

    // Size: limit=-1 means unlimited (use large value); offset requires over-requesting
    let effectiveSize: number;
    if (limit === -1) {
      effectiveSize = 65536;
    } else {
      effectiveSize = offset > 0 ? offset + limit : limit;
    }
    // OpenSearch doesn't support size=0 on terms aggs; use 1 as minimum
    if (effectiveSize === 0) {
      effectiveSize = 1;
    }
    termsParams.push(['size', effectiveSize]);

    // min_doc_count (Solr default=0, OS default=1)
    const effectiveMinCount = exists ? 1 : mincount;
    termsParams.push(['min_doc_count', effectiveMinCount]);

    // Order
    if (sort === 'count') {
      termsParams.push(['order', new Map([['_count', 'desc']])]);
    } else if (sort === 'index') {
      termsParams.push(['order', new Map([['_key', 'asc']])]);
    }

    // Prefix -> include regex
    if (prefix) {
      termsParams.push(['include', escapeRegex(prefix) + '.*']);
    }

    // Exclude terms
    if (excludeTerms) {
      const excludeList = excludeTerms.split(',').map((s) => s.trim());
      termsParams.push(['exclude', excludeList]);
    }

    aggs.set(field, new Map([['terms', new Map(termsParams)]]));

    // --- Missing aggregation (separate agg) ---
    if (missing) {
      aggs.set(
        `${field}__missing`,
        new Map([['missing', new Map([['field', field]])]]),
      );
    }
  }
}

function buildRangeAggs(params: URLSearchParams, aggs: JavaMap): void {
  const rangeFields = params.getAll('facet.range');
  if (rangeFields.length === 0) return;

  for (const field of rangeFields) {
    const start = resolveNumericParam(params, field, 'facet.range.start', 0);
    const end = resolveNumericParam(params, field, 'facet.range.end', 0);
    const gap = resolveNumericParam(params, field, 'facet.range.gap', 1);

    if (gap <= 0) continue;

    const hardend = resolveBoolParam(params, field, 'facet.range.hardend', false);
    const other = resolveParam(params, field, 'facet.range.other', 'none') ?? 'none';

    // --- Build histogram aggregation ---
    const histParams: [string, any][] = [
      ['field', field],
      ['interval', gap],
      ['min_doc_count', 0],
      ['extended_bounds', new Map<string, any>([['min', start], ['max', end]])],
    ];

    // Offset: shift bucket boundaries when start is not a clean multiple of gap
    if (start % gap !== 0) {
      histParams.push(['offset', start % gap]);
    }

    // Hard bounds: clip buckets at start/end
    if (hardend) {
      histParams.push([
        'hard_bounds',
        new Map<string, any>([['min', start], ['max', end]]),
      ]);
    }

    aggs.set(
      `${field}__range`,
      new Map([['histogram', new Map(histParams)]]),
    );

    // --- "other" counts: before, after, between ---
    const otherParts = other.toLowerCase().split(',').map((s) => s.trim());
    const wantBefore = otherParts.includes('before') || otherParts.includes('all');
    const wantAfter = otherParts.includes('after') || otherParts.includes('all');
    const wantBetween = otherParts.includes('between') || otherParts.includes('all');

    if (wantBefore) {
      aggs.set(
        `${field}__range_before`,
        new Map([['filter', new Map([['range', new Map([[field, new Map([['lt', start]])]])]])]]),
      );
    }
    if (wantAfter) {
      aggs.set(
        `${field}__range_after`,
        new Map([['filter', new Map([['range', new Map([[field, new Map([['gte', end]])]])]])]]),
      );
    }
    if (wantBetween) {
      aggs.set(
        `${field}__range_between`,
        new Map([['filter', new Map([['range', new Map([[field, new Map([['gte', start], ['lt', end]])]])]])]]),
      );
    }
  }
}

function buildQueryAggs(params: URLSearchParams, aggs: JavaMap): void {
  const queries = params.getAll('facet.query');
  if (queries.length === 0) return;

  for (let i = 0; i < queries.length; i++) {
    const queryStr = queries[i];
    const osQuery = parseFacetQuery(queryStr);
    aggs.set(`facet_query_${i}`, new Map([['filter', osQuery]]));
  }
}

// ---------------------------------------------------------------------------
// RESPONSE TRANSFORM: Convert aggregations to facet_counts
// ---------------------------------------------------------------------------

function convertFieldFacets(
  params: URLSearchParams,
  aggregations: JavaMap,
  facetFields: JavaMap,
): void {
  const fields = params.getAll('facet.field');

  for (const field of fields) {
    const termsAgg = aggregations.get(field);
    if (!termsAgg) continue;

    const buckets: any[] = termsAgg.get('buckets') ?? [];
    const offset = resolveNumericParam(params, field, 'facet.offset', 0);
    const limit = resolveNumericParam(params, field, 'facet.limit', 100);
    const exists = resolveBoolParam(params, field, 'facet.exists', false);
    const missing = resolveBoolParam(params, field, 'facet.missing', false);

    // Build flat alternating array [value, count, value, count, ...]
    const flatArray: any[] = [];

    const startIdx = offset;
    const endIdx = limit === -1 ? buckets.length : Math.min(startIdx + limit, buckets.length);

    for (let i = startIdx; i < endIdx; i++) {
      const bucket = buckets[i];
      if (!bucket) continue;

      const key = bucket.get ? bucket.get('key') : bucket.key;
      let count = bucket.get ? bucket.get('doc_count') : bucket.doc_count;

      if (exists && count > 1) {
        count = 1;
      }

      flatArray.push(String(key));
      flatArray.push(count);
    }

    // facet.missing: append null + count
    if (missing) {
      const missingAgg = aggregations.get(`${field}__missing`);
      if (missingAgg) {
        const missingCount = missingAgg.get
          ? missingAgg.get('doc_count')
          : missingAgg.doc_count;
        flatArray.push(null);
        flatArray.push(missingCount ?? 0);
      }
    }

    facetFields.set(field, flatArray);
  }
}

function convertRangeFacets(
  params: URLSearchParams,
  aggregations: JavaMap,
  facetRanges: JavaMap,
): void {
  const rangeFields = params.getAll('facet.range');

  for (const field of rangeFields) {
    const histAgg = aggregations.get(`${field}__range`);
    if (!histAgg) continue;

    const buckets: any[] = histAgg.get('buckets') ?? [];
    const start = resolveNumericParam(params, field, 'facet.range.start', 0);
    const end = resolveNumericParam(params, field, 'facet.range.end', 0);
    const gap = resolveNumericParam(params, field, 'facet.range.gap', 1);
    const other = resolveParam(params, field, 'facet.range.other', 'none') ?? 'none';

    // Build flat alternating counts array, filtering to [start, end) range
    const counts: any[] = [];
    for (const bucket of buckets) {
      const key = bucket.get ? bucket.get('key') : bucket.key;
      const docCount = bucket.get ? bucket.get('doc_count') : bucket.doc_count;

      const numKey = Number(key);
      if (numKey >= start && numKey < end) {
        counts.push(String(numKey));
        counts.push(docCount);
      }
    }

    // Build range facet response object
    const rangeFacet = new Map<string, any>([
      ['counts', counts],
      ['gap', gap],
      ['start', start],
      ['end', end],
    ]);

    // "other" counts
    const otherParts = other.toLowerCase().split(',').map((s) => s.trim());
    const wantBefore = otherParts.includes('before') || otherParts.includes('all');
    const wantAfter = otherParts.includes('after') || otherParts.includes('all');
    const wantBetween = otherParts.includes('between') || otherParts.includes('all');

    if (wantBefore) {
      const beforeAgg = aggregations.get(`${field}__range_before`);
      if (beforeAgg) {
        rangeFacet.set('before', beforeAgg.get ? beforeAgg.get('doc_count') : beforeAgg.doc_count);
      }
    }
    if (wantAfter) {
      const afterAgg = aggregations.get(`${field}__range_after`);
      if (afterAgg) {
        rangeFacet.set('after', afterAgg.get ? afterAgg.get('doc_count') : afterAgg.doc_count);
      }
    }
    if (wantBetween) {
      const betweenAgg = aggregations.get(`${field}__range_between`);
      if (betweenAgg) {
        rangeFacet.set('between', betweenAgg.get ? betweenAgg.get('doc_count') : betweenAgg.doc_count);
      }
    }

    facetRanges.set(field, rangeFacet);
  }
}

function convertQueryFacets(
  params: URLSearchParams,
  aggregations: JavaMap,
  facetQueries: JavaMap,
): void {
  const queries = params.getAll('facet.query');

  for (let i = 0; i < queries.length; i++) {
    const queryStr = queries[i];
    const aggName = `facet_query_${i}`;
    const filterAgg = aggregations.get(aggName);
    if (!filterAgg) continue;

    const docCount = filterAgg.get
      ? filterAgg.get('doc_count')
      : filterAgg.doc_count;

    facetQueries.set(queryStr, docCount ?? 0);
  }
}

// ---------------------------------------------------------------------------
// Exported transforms
// ---------------------------------------------------------------------------

export const request: MicroTransform<RequestContext> = {
  name: 'faceting-request',

  match: (ctx) => ctx.params.get('facet') === 'true',

  apply: (ctx) => {
    const aggs: JavaMap = new Map();

    buildFieldAggs(ctx.params, aggs);
    buildRangeAggs(ctx.params, aggs);
    buildQueryAggs(ctx.params, aggs);

    if (aggs.size > 0) {
      ctx.body.set('aggs', aggs);
    }
  },
};

export const response: MicroTransform<ResponseContext> = {
  name: 'faceting-response',

  match: (ctx) => ctx.requestParams.get('facet') === 'true',

  apply: (ctx) => {
    const aggregations = ctx.responseBody.get('aggregations');

    const facetQueries: JavaMap = new Map();
    const facetFields: JavaMap = new Map();
    const facetRanges: JavaMap = new Map();
    const facetDates: JavaMap = new Map();
    const facetIntervals: JavaMap = new Map();
    const facetHeatmaps: JavaMap = new Map();

    if (aggregations) {
      convertFieldFacets(ctx.requestParams, aggregations, facetFields);
      convertRangeFacets(ctx.requestParams, aggregations, facetRanges);
      convertQueryFacets(ctx.requestParams, aggregations, facetQueries);
    }

    const facetCounts = new Map<string, any>([
      ['facet_queries', facetQueries],
      ['facet_fields', facetFields],
      ['facet_ranges', facetRanges],
      ['facet_dates', facetDates],
      ['facet_intervals', facetIntervals],
      ['facet_heatmaps', facetHeatmaps],
    ]);

    ctx.responseBody.set('facet_counts', facetCounts);

    if (aggregations) {
      ctx.responseBody.delete('aggregations');
    }
  },
};
