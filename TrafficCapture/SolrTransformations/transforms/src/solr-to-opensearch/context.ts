/**
 * Parsed context layer — parse once, share across all micro-transforms.
 *
 * The Java shim parses JSON bodies with Jackson into LinkedHashMaps and passes
 * them to GraalVM JS via allowMapAccess(true). All access uses .get()/.set()
 * on the underlying Java Maps — zero serialization in JavaScript.
 *
 * This matches the replayer/document transform pattern in backfill.
 */

export type SolrEndpoint = 'select' | 'update' | 'admin' | 'schema' | 'config' | 'unknown';

/**
 * A Java Map passed through GraalVM polyglot with allowMapAccess(true).
 * Supports the JS Map protocol: .get(), .set(), .has(), .delete(), .keys(), .entries(), .size.
 */
export interface JavaMap {
  get(key: string): any;
  set(key: string, value: any): void;
  has(key: string): boolean;
  delete(key: string): boolean;
  keys(): Iterable<string>;
  entries(): Iterable<[string, any]>;
  size: number;
}

/**
 * QueryBuilder — accumulates query clauses from multiple transforms,
 * then builds the final OpenSearch query structure.
 *
 * Transforms contribute clauses via setMainQuery/addFilter/addBoost/addMustNot.
 * The query-composer transform calls build() to assemble the final query.
 *
 * When only a mainQuery is set (no filters/boosts/mustNots), build() returns
 * the mainQuery directly — no unnecessary bool wrapper. This preserves existing
 * behavior for simple queries like q=*:*.
 */
export class QueryBuilder {
  private mainQuery: JavaMap | null = null;
  private filters: JavaMap[] = [];
  private boosts: JavaMap[] = [];
  private mustNots: JavaMap[] = [];

  /** Set the primary scored query. Replaces any previous main query. */
  setMainQuery(query: JavaMap): void {
    this.mainQuery = query;
  }

  /** Get the current main query (for transforms that need to inspect it). */
  getMainQuery(): JavaMap | null {
    return this.mainQuery;
  }

  /** Add a non-scoring filter clause (from fq). */
  addFilter(clause: JavaMap): void {
    this.filters.push(clause);
  }

  /** Add a scoring boost clause (from bq in eDisMax). */
  addBoost(clause: JavaMap): void {
    this.boosts.push(clause);
  }

  /** Add a must-not clause (from negative fq). */
  addMustNot(clause: JavaMap): void {
    this.mustNots.push(clause);
  }

  /** Returns true if any clauses beyond mainQuery have been added. */
  private needsBoolWrapper(): boolean {
    return this.filters.length > 0
      || this.boosts.length > 0
      || this.mustNots.length > 0;
  }

  /**
   * Build the final OpenSearch query.
   *
   * Returns the minimal structure:
   * - Nothing set → { match_all: {} }
   * - mainQuery only → mainQuery directly (no bool wrapper)
   * - mainQuery + clauses → { bool: { must: [main], filter/should/must_not } }
   * - No mainQuery, only clauses → { bool: { filter/should/must_not } }
   */
  build(): JavaMap {
    if (this.mainQuery === null && !this.needsBoolWrapper()) {
      return new Map([['match_all', new Map()]]);
    }

    if (this.mainQuery !== null && !this.needsBoolWrapper()) {
      return this.mainQuery;
    }

    const boolMap: Map<string, any> = new Map();

    if (this.mainQuery !== null) {
      boolMap.set('must', [this.mainQuery]);
    }

    if (this.filters.length > 0) {
      boolMap.set('filter', [...this.filters]);
    }

    if (this.boosts.length > 0) {
      boolMap.set('should', [...this.boosts]);
    }

    if (this.mustNots.length > 0) {
      boolMap.set('must_not', [...this.mustNots]);
    }

    return new Map([['bool', boolMap]]);
  }
}

/** Parsed once from the raw request. Shared across all request micro-transforms. */
export interface RequestContext {
  msg: JavaMap;
  endpoint: SolrEndpoint;
  collection: string | undefined;
  params: URLSearchParams;
  /** The request body as a Java Map — use .get()/.set() for access. */
  body: JavaMap;
  /** Accumulates query clauses from multiple transforms. */
  queryBuilder: QueryBuilder;
}

/** Parsed once from the bundled {request, response}. Shared across all response micro-transforms. */
export interface ResponseContext {
  request: JavaMap;
  response: JavaMap;
  endpoint: SolrEndpoint;
  collection: string | undefined;
  requestParams: URLSearchParams;
  /** The response body as a Java Map — use .get()/.set() for access. */
  responseBody: JavaMap;
}

const ENDPOINT_PATTERNS: [RegExp, SolrEndpoint][] = [
  [/\/solr\/[^/]+\/select/, 'select'],
  [/\/solr\/[^/]+\/update/, 'update'],
  [/\/solr\/[^/]+\/admin/, 'admin'],
  [/\/solr\/[^/]+\/schema/, 'schema'],
  [/\/solr\/[^/]+\/config/, 'config'],
];

function detectEndpoint(uri: string): SolrEndpoint {
  for (const [re, ep] of ENDPOINT_PATTERNS) {
    if (re.test(uri)) return ep;
  }
  return 'unknown';
}

function parseParams(uri: string): URLSearchParams {
  const q = uri.indexOf('?');
  return new URLSearchParams(q >= 0 ? uri.slice(q + 1) : '');
}

/** Extract body Map from a Java Map payload. Returns the inlinedJsonBody Map directly — no parsing. */
function getBodyMap(payload: JavaMap): JavaMap {
  if (!payload) return new Map();
  const jsonBody = payload.get('inlinedJsonBody');
  if (jsonBody && typeof jsonBody.get === 'function') return jsonBody;
  // Fallback: if body is a string (non-JSON content), return empty map
  return new Map();
}

export function buildRequestContext(msg: JavaMap): RequestContext {
  const uri: string = msg.get('URI') || '';
  return {
    msg,
    endpoint: detectEndpoint(uri),
    collection: /\/solr\/([^/]+)\//.exec(uri)?.[1],
    params: parseParams(uri),
    body: getBodyMap(msg.get('payload')),
    queryBuilder: new QueryBuilder(),
  };
}

export function buildResponseContext(request: JavaMap, response: JavaMap): ResponseContext {
  const uri: string = request.get('URI') || '';
  return {
    request,
    response,
    endpoint: detectEndpoint(uri),
    collection: /\/solr\/([^/]+)\//.exec(uri)?.[1],
    requestParams: parseParams(uri),
    responseBody: getBodyMap(response.get('payload')),
  };
}
