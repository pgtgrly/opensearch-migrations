/**
 * Pagination — convert Solr start/rows params to OpenSearch from/size.
 *
 * Solr: start (0-based offset, default 0), rows (page size, default 10)
 * OpenSearch: from (0-based offset, default 0), size (page size, default 10)
 *
 * Request-only. The response side is handled by hits-to-docs reading
 * the original start param from requestParams.
 */
import type { MicroTransform } from '../pipeline';
import type { RequestContext } from '../context';

export const request: MicroTransform<RequestContext> = {
  name: 'pagination',
  apply: (ctx) => {
    const startParam = ctx.params.get('start');
    const rowsParam = ctx.params.get('rows');

    if (startParam !== null) {
      const from = parseInt(startParam, 10);
      if (!isNaN(from) && from > 0) {
        ctx.body.set('from', from);
      }
    }

    if (rowsParam !== null) {
      const size = parseInt(rowsParam, 10);
      if (!isNaN(size)) {
        ctx.body.set('size', size);
      }
    }
  },
};
