/**
 * Cursor mark — convert Solr cursorMark pagination to OpenSearch search_after.
 *
 * Solr: cursorMark=* (start) or cursorMark=<opaque token> (continue)
 * OpenSearch: search_after: [sort_val1, sort_val2, ...] (raw sort values)
 *
 * The shim encodes OpenSearch sort values as base64(JSON) for the cursorMark token.
 * cursorMark=* is the start sentinel — no search_after is set.
 *
 * Requires sort to be set (Solr enforces this).
 * Cannot be combined with start > 0 (Solr rejects this).
 *
 * Exports: request (request transform), responsePre (before hits-to-docs),
 *          responsePost (after hits-to-docs).
 */
import type { MicroTransform } from '../pipeline';
import type { RequestContext, ResponseContext, JavaMap } from '../context';

// --- Encoding helpers ---

function encodeCursor(sortValues: unknown[]): string {
  try {
    return btoa(JSON.stringify(sortValues));
  } catch {
    // Fallback if btoa unavailable in GraalVM
    return encodeURIComponent(JSON.stringify(sortValues));
  }
}

function decodeCursor(token: string): unknown[] | null {
  if (token === '*') return null;
  try {
    return JSON.parse(atob(token));
  } catch {
    // Try fallback decoding
    try {
      return JSON.parse(decodeURIComponent(token));
    } catch {
      return null;
    }
  }
}

// --- Request transform ---

export const request: MicroTransform<RequestContext> = {
  name: 'cursor-mark',
  match: (ctx) => ctx.params.has('cursorMark'),
  apply: (ctx) => {
    const cursorMark = ctx.params.get('cursorMark');
    if (!cursorMark) return;

    // cursorMark + start > 0 is an error in Solr; remove from if present
    const startParam = ctx.params.get('start');
    if (startParam !== null && parseInt(startParam, 10) > 0) {
      ctx.body.delete('from');
    }

    // Decode cursor into search_after values
    const sortValues = decodeCursor(cursorMark);
    if (sortValues !== null) {
      ctx.body.set('search_after', sortValues);
    }
    // cursorMark=* means start from beginning — no search_after needed
  },
};

// --- Response pre-transform (runs BEFORE hits-to-docs) ---
// Captures the last hit's sort values before hits-to-docs deletes the hits object.

export const responsePre: MicroTransform<ResponseContext> = {
  name: 'cursor-mark-capture-sort',
  match: (ctx) => ctx.requestParams.has('cursorMark') && ctx.responseBody.has('hits'),
  apply: (ctx) => {
    const hits: JavaMap = ctx.responseBody.get('hits');
    const hitsArray: JavaMap[] = hits.get('hits');
    if (hitsArray && hitsArray.length > 0) {
      const lastHit = hitsArray[hitsArray.length - 1];
      const sortValues = lastHit.get('sort');
      if (sortValues) {
        // Stash for responsePost to pick up
        ctx.responseBody.set('_shimLastSortValues', sortValues);
      }
    }
  },
};

// --- Response post-transform (runs AFTER hits-to-docs) ---
// Reads stashed sort values and encodes nextCursorMark.

export const responsePost: MicroTransform<ResponseContext> = {
  name: 'cursor-mark-encode',
  match: (ctx) => ctx.requestParams.has('cursorMark'),
  apply: (ctx) => {
    const sortValues = ctx.responseBody.get('_shimLastSortValues');
    ctx.responseBody.delete('_shimLastSortValues');

    if (sortValues) {
      // Convert Java List/Array to JS array if needed
      const arr = Array.isArray(sortValues) ? sortValues : Array.from(sortValues as Iterable<unknown>);
      ctx.responseBody.set('nextCursorMark', encodeCursor(arr));
    } else {
      // No sort values = end of results or empty page.
      // Solr signals end when cursorMark == nextCursorMark.
      const inputCursor = ctx.requestParams.get('cursorMark') || '*';
      ctx.responseBody.set('nextCursorMark', inputCursor);
    }
  },
};
