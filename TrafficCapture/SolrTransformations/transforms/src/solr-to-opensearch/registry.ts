/**
 * Transform registry — single source of truth for all feature registrations.
 *
 * To add a new feature:
 *   1. Create features/my-feature.ts exporting { request?, response? }
 *   2. Import it here
 *   3. Add to the appropriate endpoint group
 */
import type { TransformRegistry } from './pipeline';
import type { RequestContext, ResponseContext } from './context';

import * as selectUri from './features/select-uri';
import * as queryQ from './features/query-q';
import * as filterQuery from './features/filter-query';
import * as queryComposer from './features/query-composer';
import * as pagination from './features/pagination';
import * as sort from './features/sort';
import * as fieldList from './features/field-list';
import * as highlighting from './features/highlighting';
import * as cursorMark from './features/cursor-mark';
import * as faceting from './features/faceting';
import * as hitsToDocs from './features/hits-to-docs';
import * as responseHeader from './features/response-header';

export const requestRegistry: TransformRegistry<RequestContext> = {
  global: [],
  byEndpoint: {
    select: [
      selectUri.request, // URI rewrite — must be first
      queryQ.request, // q=... → queryBuilder (dispatches lucene/dismax/edismax)
      filterQuery.request, // fq=... → queryBuilder.addFilter()
      queryComposer.request, // queryBuilder.build() → body.query
      pagination.request, // start/rows → from/size
      sort.request, // sort=... → sort body
      fieldList.request, // fl=... → _source filtering
      highlighting.request, // hl.*=... → highlight body
      faceting.request, // facet.*=... → aggs body
      cursorMark.request, // cursorMark → search_after
    ],
  },
};

export const responseRegistry: TransformRegistry<ResponseContext> = {
  global: [],
  byEndpoint: {
    select: [
      cursorMark.responsePre, // capture sort values BEFORE hits are deleted
      fieldList.responsePre, // inject _score into _source BEFORE hits are deleted
      highlighting.responsePre, // extract highlights BEFORE hits are deleted
      hitsToDocs.response, // hits.hits → response.docs
      cursorMark.responsePost, // encode nextCursorMark AFTER docs are built
      faceting.response, // aggregations → facet_counts
      responseHeader.response, // synthesize responseHeader
    ],
  },
};
