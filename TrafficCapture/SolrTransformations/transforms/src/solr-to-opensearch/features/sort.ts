/**
 * Sort — convert Solr sort param to OpenSearch sort body.
 *
 * Solr: sort=field1 asc, field2 desc (query param, comma-separated)
 * OpenSearch: sort: [{"field1": {"order": "asc"}}, ...] (body, array of objects)
 *
 * Special mappings:
 *   score → _score (Solr relevance score = OpenSearch _score)
 *
 * Request-only.
 */
import type { MicroTransform } from '../pipeline';
import type { RequestContext, JavaMap } from '../context';

function parseSolrSort(sortParam: string): JavaMap[] {
  const clauses = sortParam.split(',').map(s => s.trim()).filter(s => s.length > 0);
  const result: JavaMap[] = [];

  for (const clause of clauses) {
    const parts = clause.split(/\s+/);
    if (parts.length < 2) continue;

    let field = parts[0];
    const direction = parts[1].toLowerCase();

    // Solr 'score' → OpenSearch '_score'
    if (field === 'score') field = '_score';

    const sortEntry: JavaMap = new Map();
    sortEntry.set(field, new Map([['order', direction]]));
    result.push(sortEntry);
  }

  return result;
}

export const request: MicroTransform<RequestContext> = {
  name: 'sort',
  match: (ctx) => ctx.params.has('sort'),
  apply: (ctx) => {
    const sortParam = ctx.params.get('sort');
    if (!sortParam) return;

    const sortArray = parseSolrSort(sortParam);
    if (sortArray.length > 0) {
      ctx.body.set('sort', sortArray);
    }
  },
};
