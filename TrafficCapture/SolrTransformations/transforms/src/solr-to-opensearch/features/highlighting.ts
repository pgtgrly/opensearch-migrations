/**
 * Highlighting — convert Solr hl.* params to OpenSearch highlight body.
 *
 * Request: Parses hl.* query parameters and builds OpenSearch highlight request body.
 * Response (pre): Extracts per-hit highlights from OpenSearch response and restructures
 *   them into Solr's top-level highlighting map format. Must run BEFORE hits-to-docs.
 *
 * Solr returns:      { highlighting: { "docId": { field: [snippets] } } }
 * OpenSearch returns: hits.hits[].highlight.field = [snippets]
 *
 * Handles:
 *   - hl.fl → highlight.fields
 *   - hl.tag.pre/hl.simple.pre → pre_tags (method-aware)
 *   - hl.tag.post/hl.simple.post → post_tags (method-aware)
 *   - hl.snippets → number_of_fragments (default 1, not OS default 5)
 *   - hl.fragsize → fragment_size
 *   - hl.requireFieldMatch → require_field_match (default false, not OS default true)
 *   - hl.method → type (unified/original→plain/fastVector→fvh)
 *   - hl.q → highlight_query (query_string passthrough)
 *   - hl.encoder → encoder (normalized to "default" or "html")
 *   - hl.defaultSummary → no_match_size (Unified only)
 *   - Per-field overrides: f.<field>.hl.* → highlight.fields.<field>.*
 *
 * Request + response-pre. All output is Maps for zero-serialization GraalVM interop.
 */
import type { MicroTransform } from '../pipeline';
import type { RequestContext, ResponseContext, JavaMap } from '../context';

// --- Constants ---

const METHOD_MAP: Record<string, string> = {
  unified: 'unified',
  original: 'plain',
  fastVector: 'fvh',
  fastvector: 'fvh',
};

const SOLR_DEFAULT_SNIPPETS = 1;

// --- Helpers ---

function parseHighlightFields(hlFl: string): string[] {
  return hlFl.split(',').map(f => f.trim()).filter(f => f.length > 0);
}

function mapHighlightMethod(method: string): string | undefined {
  return METHOD_MAP[method] ?? METHOD_MAP[method.toLowerCase()];
}

function safeParseInt(value: string | null): number | undefined {
  if (value === null || value === undefined) return undefined;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? undefined : parsed;
}

function parseSolrBool(value: string | null): boolean | undefined {
  if (value === null || value === undefined) return undefined;
  const lower = value.toLowerCase().trim();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  return undefined;
}

function parsePerFieldOverrides(
  params: URLSearchParams,
  fields: string[],
): Map<string, Map<string, any>> {
  const overrides = new Map<string, Map<string, any>>();
  const globalMethod = params.get('hl.method');

  for (const field of fields) {
    const prefix = `f.${field}.hl.`;
    const fieldOverrides = new Map<string, any>();

    const snippets = safeParseInt(params.get(`${prefix}snippets`));
    if (snippets !== undefined) fieldOverrides.set('number_of_fragments', snippets);

    const fragsize = safeParseInt(params.get(`${prefix}fragsize`));
    if (fragsize !== undefined) fieldOverrides.set('fragment_size', fragsize);

    const fieldMethod = params.get(`${prefix}method`) ?? globalMethod;
    let pre: string | null;
    let post: string | null;
    if (fieldMethod === 'original') {
      pre = params.get(`${prefix}simple.pre`) ?? params.get(`${prefix}tag.pre`);
      post = params.get(`${prefix}simple.post`) ?? params.get(`${prefix}tag.post`);
    } else {
      pre = params.get(`${prefix}tag.pre`) ?? params.get(`${prefix}simple.pre`);
      post = params.get(`${prefix}tag.post`) ?? params.get(`${prefix}simple.post`);
    }
    if (pre !== null) fieldOverrides.set('pre_tags', [pre]);
    if (post !== null) fieldOverrides.set('post_tags', [post]);

    const method = params.get(`${prefix}method`);
    if (method !== null) {
      const mapped = mapHighlightMethod(method);
      if (mapped) fieldOverrides.set('type', mapped);
    }

    const rfm = parseSolrBool(params.get(`${prefix}requireFieldMatch`));
    if (rfm !== undefined) fieldOverrides.set('require_field_match', rfm);

    if (fieldOverrides.size > 0) {
      overrides.set(field, fieldOverrides);
    }
  }

  return overrides;
}

function buildHighlightBody(params: URLSearchParams): Map<string, any> {
  const highlight = new Map<string, any>();

  // Field selection
  const hlFl = params.get('hl.fl');
  const fields: string[] = hlFl ? parseHighlightFields(hlFl) : [];

  const fieldsMap = new Map<string, any>();
  if (fields.length === 0) {
    fieldsMap.set('*', new Map());
  } else {
    for (const field of fields) {
      fieldsMap.set(field, new Map());
    }
  }

  // Per-field overrides
  if (fields.length > 0) {
    const overrides = parsePerFieldOverrides(params, fields);
    for (const [field, fieldParams] of overrides) {
      const existing: Map<string, any> = fieldsMap.get(field) ?? new Map();
      for (const [key, value] of fieldParams) {
        existing.set(key, value);
      }
      fieldsMap.set(field, existing);
    }
  }

  highlight.set('fields', fieldsMap);

  // Pre/post tags (method-aware)
  const method = params.get('hl.method');
  let preSolr: string | null;
  let postSolr: string | null;
  if (method === 'original') {
    preSolr = params.get('hl.simple.pre') ?? params.get('hl.tag.pre');
    postSolr = params.get('hl.simple.post') ?? params.get('hl.tag.post');
  } else {
    preSolr = params.get('hl.tag.pre') ?? params.get('hl.simple.pre');
    postSolr = params.get('hl.tag.post') ?? params.get('hl.simple.post');
  }

  if (preSolr !== null) highlight.set('pre_tags', [preSolr]);
  if (postSolr !== null) highlight.set('post_tags', [postSolr]);

  // Number of fragments (Solr default=1, OS default=5 — must normalize)
  const snippets = safeParseInt(params.get('hl.snippets'));
  highlight.set('number_of_fragments', snippets !== undefined ? snippets : SOLR_DEFAULT_SNIPPETS);

  // Fragment size
  const fragsize = safeParseInt(params.get('hl.fragsize'));
  if (fragsize !== undefined) highlight.set('fragment_size', fragsize);

  // Require field match (Solr default=false, OS default=true — must normalize)
  const rfm = parseSolrBool(params.get('hl.requireFieldMatch'));
  highlight.set('require_field_match', rfm !== undefined ? rfm : false);

  // Highlighter type
  if (method !== null) {
    const mapped = mapHighlightMethod(method);
    if (mapped) highlight.set('type', mapped);
  }

  // Highlight query (hl.q)
  const hlQ = params.get('hl.q');
  if (hlQ !== null && hlQ.trim().length > 0) {
    const qsInner = new Map<string, any>([['query', hlQ]]);
    highlight.set('highlight_query', new Map([['query_string', qsInner]]));
  }

  // Encoder
  const encoder = params.get('hl.encoder');
  if (encoder !== null && encoder.trim().length > 0) {
    highlight.set('encoder', encoder === 'html' ? 'html' : 'default');
  }

  // Default summary → no_match_size (Unified only)
  const defaultSummary = parseSolrBool(params.get('hl.defaultSummary'));
  if (defaultSummary === true && method !== 'original' && method !== 'fastVector') {
    highlight.set('no_match_size', 100);
  }

  // Fragment order: score-based for Unified/FVH, field-order for Original
  if (method !== 'original') {
    highlight.set('order', 'score');
  }

  return highlight;
}

// --- Request Transform ---

export const request: MicroTransform<RequestContext> = {
  name: 'highlighting',
  match: (ctx) => {
    const hl = ctx.params.get('hl');
    return hl !== null && hl.toLowerCase() === 'true';
  },
  apply: (ctx) => {
    ctx.body.set('highlight', buildHighlightBody(ctx.params));
  },
};

// --- Response Pre-Transform ---

export const responsePre: MicroTransform<ResponseContext> = {
  name: 'highlighting-response',
  match: (ctx) => {
    const hl = ctx.requestParams.get('hl');
    if (hl === null || hl.toLowerCase() !== 'true') return false;
    return ctx.responseBody.has('hits');
  },
  apply: (ctx) => {
    const hits: JavaMap = ctx.responseBody.get('hits');
    const hitsArray: any[] = hits.get('hits');
    if (!hitsArray || hitsArray.length === 0) {
      ctx.responseBody.set('highlighting', new Map());
      return;
    }

    const highlighting = new Map<string, any>();

    for (const hit of hitsArray) {
      // Get document ID: prefer _source.id (Solr's uniqueKey), fallback to _id
      let docId: string;
      const source: JavaMap | null = hit.get ? hit.get('_source') : null;
      if (source && typeof source.get === 'function') {
        const sourceId = source.get('id');
        docId = sourceId !== null && sourceId !== undefined ? String(sourceId) : String(hit.get('_id'));
      } else {
        docId = String(hit.get('_id'));
      }

      const hitHighlight = hit.get ? hit.get('highlight') : null;

      if (hitHighlight !== null && hitHighlight !== undefined) {
        const docHighlighting = new Map<string, any>();

        if (typeof hitHighlight.entries === 'function') {
          for (const [field, snippets] of hitHighlight.entries()) {
            docHighlighting.set(field, snippets);
          }
        } else if (typeof hitHighlight.forEach === 'function') {
          hitHighlight.forEach((snippets: any, field: string) => {
            docHighlighting.set(field, snippets);
          });
        } else {
          for (const field of Object.keys(hitHighlight)) {
            docHighlighting.set(field, hitHighlight[field]);
          }
        }

        highlighting.set(docId, docHighlighting);

        // Clean up hit.highlight so it doesn't leak into Solr response
        if (typeof hit.delete === 'function') {
          hit.delete('highlight');
        }
      } else {
        highlighting.set(docId, new Map());
      }
    }

    ctx.responseBody.set('highlighting', highlighting);
  },
};
