/**
 * Query composer — final assembly of the OpenSearch query from QueryBuilder.
 *
 * Runs after all query-contributing transforms (query-q, filter-query,
 * deftype-dismax) and before body-key transforms (pagination, sort, etc.).
 *
 * Calls queryBuilder.build() and sets the result on ctx.body.
 *
 * Request-only.
 */
import type { MicroTransform } from '../pipeline';
import type { RequestContext } from '../context';

export const request: MicroTransform<RequestContext> = {
  name: 'query-composer',
  apply: (ctx) => {
    ctx.body.set('query', ctx.queryBuilder.build());
  },
};
