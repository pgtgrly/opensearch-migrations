/**
 * Field list — convert Solr fl param to OpenSearch _source filtering.
 *
 * Handles:
 *   - fl=id,title,price → _source: ["id", "title", "price"]
 *   - fl=* or fl omitted → no _source change (return all fields)
 *   - fl=score → _source: false + track_scores: true
 *   - fl=id,score → _source: ["id"] + track_scores: true
 *   - fl=*,score → track_scores: true (all fields + score)
 *   - Multiple fl params: fl=id&fl=title → merged
 *   - Mixed delimiters: "id name, price" → split on whitespace/comma
 *
 * Score injection into _source happens in responsePre (before hits-to-docs),
 * since OpenSearch returns _score at the hit level, not inside _source.
 *
 * Out of scope: function fields (sum(a,b)), transformers ([explain]),
 * field aliases (alias:field).
 *
 * Request + response-pre. All output is Maps for zero-serialization GraalVM interop.
 */
import type { MicroTransform } from '../pipeline';
import type { RequestContext, ResponseContext, JavaMap } from '../context';

/**
 * Returns true if the string is a simple field name (not a function, alias, or transformer).
 * Rejects tokens containing '(', ')', ':', '[', or ']'.
 */
function isSimpleFieldName(s: string): boolean {
  return !/[:()\[\]]/.test(s);
}

/**
 * Parse all fl parameter values into a deduplicated list of field names.
 */
function parseFieldList(params: URLSearchParams): { fields: string[]; hasScore: boolean; hasWildcard: boolean } {
  const allFl = params.getAll('fl');
  if (allFl.length === 0) {
    return { fields: [], hasScore: false, hasWildcard: false };
  }

  const fieldSet = new Set<string>();
  let hasScore = false;
  let hasWildcard = false;

  for (const flValue of allFl) {
    const parts = flValue.split(/[\s,]+/).filter(s => s.length > 0);
    for (const part of parts) {
      if (part === 'score') {
        hasScore = true;
      } else if (part === '*') {
        hasWildcard = true;
      } else if (isSimpleFieldName(part)) {
        fieldSet.add(part);
      }
    }
  }

  return { fields: Array.from(fieldSet), hasScore, hasWildcard };
}

export const request: MicroTransform<RequestContext> = {
  name: 'field-list',
  match: (ctx) => ctx.params.has('fl'),
  apply: (ctx) => {
    const { fields, hasScore, hasWildcard } = parseFieldList(ctx.params);

    // Wildcard or empty fl: all fields (OpenSearch default _source: true)
    if (hasWildcard || (fields.length === 0 && !hasScore)) {
      if (hasScore) {
        ctx.body.set('track_scores', true);
      }
      return;
    }

    // Score only, no stored fields
    if (fields.length === 0 && hasScore) {
      ctx.body.set('_source', false);
      ctx.body.set('track_scores', true);
      return;
    }

    // Specific fields requested
    ctx.body.set('_source', fields);

    if (hasScore) {
      ctx.body.set('track_scores', true);
    }
  },
};

/**
 * Response pre-transform: inject _score into _source before hits-to-docs.
 *
 * OpenSearch returns _score at the hit level, but Solr returns it as a regular
 * field named "score" inside each doc. This transform copies hit._score into
 * hit._source.score so hits-to-docs picks it up naturally.
 */
export const responsePre: MicroTransform<ResponseContext> = {
  name: 'field-list-score',
  match: (ctx) => {
    if (!ctx.requestParams.has('fl')) return false;
    const { hasScore } = parseFieldList(ctx.requestParams);
    return hasScore && ctx.responseBody.has('hits');
  },
  apply: (ctx) => {
    const hits: JavaMap = ctx.responseBody.get('hits');
    const hitsArray: JavaMap[] = hits.get('hits');
    if (!hitsArray) return;

    for (const hit of hitsArray) {
      const score = hit.get('_score');
      if (score !== null && score !== undefined) {
        let source: JavaMap = hit.get('_source');
        // If _source is false/null (fl=score only), create an empty source map
        if (!source || typeof source.set !== 'function') {
          source = new Map();
          hit.set('_source', source);
        }
        source.set('score', score);
      }
    }
  },
};
