/**
 * Test cases for the Solr → OpenSearch transformation.
 *
 * Adding a new test: just add a solrTest() entry below.
 * It automatically runs against every Solr version in matrix.config.ts.
 *
 * Each test case defines:
 * - solrSchema: the Solr collection's field types (applied via Schema API)
 * - opensearchMapping: the corresponding OpenSearch index mapping
 * - documents: data seeded into both backends
 * - requestPath: the Solr query to test
 * - assertionRules: expected differences from Solr (everything else must match exactly)
 */
import { solrTest, SOLR_INTERNAL_RULES } from '../test-types';
import type { TestCase } from '../test-types';

export const testCases: TestCase[] = [
  solrTest('basic-select-compare-with-solr', {
    documents: [{ id: '1', title: 'test document', content: 'hello world' }],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        content: { type: 'text' },
      },
    },
  }),

  solrTest('multiple-documents-compare-with-solr', {
    documents: [
      { id: '1', title: 'first doc', content: 'alpha' },
      { id: '2', title: 'second doc', content: 'beta' },
      { id: '3', title: 'third doc', content: 'gamma' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        content: { type: 'text' },
      },
    },
  }),

  solrTest('pagination-start-offset', {
    documents: [
      { id: '1', title: 'first' },
      { id: '2', title: 'second' },
      { id: '3', title: 'third' },
      { id: '4', title: 'fourth' },
      { id: '5', title: 'fifth' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&start=2&rows=2',
    solrSchema: {
      fields: { title: { type: 'text_general' } },
    },
    opensearchMapping: {
      properties: { title: { type: 'text' } },
    },
  }),

  solrTest('pagination-rows-only', {
    documents: [
      { id: '1', title: 'first' },
      { id: '2', title: 'second' },
      { id: '3', title: 'third' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&rows=1',
    solrSchema: {
      fields: { title: { type: 'text_general' } },
    },
    opensearchMapping: {
      properties: { title: { type: 'text' } },
    },
  }),

  solrTest('pagination-start-zero-explicit', {
    documents: [
      { id: '1', title: 'alpha' },
      { id: '2', title: 'beta' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&start=0&rows=10',
    solrSchema: {
      fields: { title: { type: 'text_general' } },
    },
    opensearchMapping: {
      properties: { title: { type: 'text' } },
    },
  }),

  solrTest('pagination-beyond-results', {
    documents: [
      { id: '1', title: 'only' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&start=100&rows=10',
    solrSchema: {
      fields: { title: { type: 'text_general' } },
    },
    opensearchMapping: {
      properties: { title: { type: 'text' } },
    },
  }),

  solrTest('sort-single-field-asc', {
    documents: [
      { id: '1', title: 'cherry', price: 3 },
      { id: '2', title: 'apple', price: 1 },
      { id: '3', title: 'banana', price: 2 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&sort=price asc',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
      },
    },
  }),

  solrTest('sort-multiple-fields', {
    documents: [
      { id: '1', title: 'apple', price: 2 },
      { id: '2', title: 'banana', price: 1 },
      { id: '3', title: 'apple', price: 1 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&sort=price asc, id asc',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
      },
    },
  }),

  solrTest('cursor-mark-initial', {
    documents: [
      { id: '1', title: 'alpha', price: 1 },
      { id: '2', title: 'beta', price: 2 },
      { id: '3', title: 'gamma', price: 3 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&sort=price asc, id asc&cursorMark=*&rows=2',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.nextCursorMark', rule: 'expect-diff', reason: 'Shim uses different cursor encoding than Solr' },
    ],
  }),

  solrTest('cursor-mark-empty-results', {
    documents: [
      { id: '1', title: 'only', price: 1 },
    ],
    requestPath: '/solr/testcollection/select?q=title:nonexistent&wt=json&sort=price asc, id asc&cursorMark=*&rows=10',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.nextCursorMark', rule: 'expect-diff', reason: 'Shim uses different cursor encoding than Solr' },
    ],
  }),

  // --- Filter Query (fq) tests ---

  solrTest('fq-single-field-value', {
    documents: [
      { id: '1', title: 'active item', status: 'active' },
      { id: '2', title: 'deleted item', status: 'deleted' },
      { id: '3', title: 'pending item', status: 'pending' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fq=status:active',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        status: { type: 'string' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        status: { type: 'keyword' },
      },
    },
  }),

  solrTest('fq-multiple-params', {
    documents: [
      { id: '1', title: 'cheap active', status: 'active', price: 10 },
      { id: '2', title: 'expensive active', status: 'active', price: 500 },
      { id: '3', title: 'cheap deleted', status: 'deleted', price: 10 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fq=status:active&fq=price:[1 TO 100]',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        status: { type: 'string' },
        price: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        status: { type: 'keyword' },
        price: { type: 'integer' },
      },
    },
  }),

  solrTest('fq-range', {
    documents: [
      { id: '1', title: 'cheap', price: 5 },
      { id: '2', title: 'mid', price: 50 },
      { id: '3', title: 'expensive', price: 500 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fq=price:[10 TO 100]',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
      },
    },
  }),

  solrTest('fq-with-main-query', {
    documents: [
      { id: '1', title: 'laptop computer', category: 'electronics' },
      { id: '2', title: 'laptop bag', category: 'accessories' },
      { id: '3', title: 'desktop computer', category: 'electronics' },
    ],
    requestPath: '/solr/testcollection/select?q=title:laptop&wt=json&fq=category:electronics',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        category: { type: 'string' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        category: { type: 'keyword' },
      },
    },
  }),

  solrTest('fq-with-local-params', {
    documents: [
      { id: '1', title: 'active item', status: 'active' },
      { id: '2', title: 'deleted item', status: 'deleted' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fq={!tag=status_filter}status:active',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        status: { type: 'string' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        status: { type: 'keyword' },
      },
    },
  }),

  solrTest('fq-boolean-expression', {
    documents: [
      { id: '1', title: 'active electronics', status: 'active', category: 'electronics' },
      { id: '2', title: 'active clothing', status: 'active', category: 'clothing' },
      { id: '3', title: 'deleted electronics', status: 'deleted', category: 'electronics' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fq=status:active AND category:electronics',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        status: { type: 'string' },
        category: { type: 'string' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        status: { type: 'keyword' },
        category: { type: 'keyword' },
      },
    },
  }),

  solrTest('fq-match-all-ignored', {
    documents: [
      { id: '1', title: 'first' },
      { id: '2', title: 'second' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fq=*:*',
    solrSchema: {
      fields: { title: { type: 'text_general' } },
    },
    opensearchMapping: {
      properties: { title: { type: 'text' } },
    },
  }),

  // --- Boolean Operators, Ranges, q.op, df tests ---

  solrTest('boolean-and-operator', {
    documents: [
      { id: '1', title: 'laptop', brand: 'dell' },
      { id: '2', title: 'laptop', brand: 'apple' },
      { id: '3', title: 'phone', brand: 'dell' },
    ],
    requestPath: '/solr/testcollection/select?q=title:laptop AND brand:dell&wt=json',
    solrSchema: {
      fields: {
        title: { type: 'string' },
        brand: { type: 'string' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'keyword' },
        brand: { type: 'keyword' },
      },
    },
  }),

  solrTest('boolean-or-operator', {
    documents: [
      { id: '1', title: 'active item', status: 'active' },
      { id: '2', title: 'pending item', status: 'pending' },
      { id: '3', title: 'deleted item', status: 'deleted' },
    ],
    requestPath: '/solr/testcollection/select?q=status:active OR status:pending&wt=json',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        status: { type: 'string' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        status: { type: 'keyword' },
      },
    },
  }),

  solrTest('boolean-not-operator', {
    documents: [
      { id: '1', title: 'laptop', brand: 'dell' },
      { id: '2', title: 'laptop', brand: 'apple' },
      { id: '3', title: 'phone', brand: 'samsung' },
    ],
    requestPath: '/solr/testcollection/select?q=title:laptop NOT brand:apple&wt=json',
    solrSchema: {
      fields: {
        title: { type: 'string' },
        brand: { type: 'string' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'keyword' },
        brand: { type: 'keyword' },
      },
    },
  }),

  solrTest('boolean-negation-prefix', {
    documents: [
      { id: '1', title: 'active item', status: 'active' },
      { id: '2', title: 'deleted item', status: 'deleted' },
      { id: '3', title: 'pending item', status: 'pending' },
    ],
    requestPath: '/solr/testcollection/select?q=*:* -status:deleted&wt=json',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        status: { type: 'string' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        status: { type: 'keyword' },
      },
    },
  }),

  solrTest('boolean-grouping', {
    documents: [
      { id: '1', title: 'laptop', price: 200 },
      { id: '2', title: 'notebook', price: 300 },
      { id: '3', title: 'laptop', price: 600 },
      { id: '4', title: 'phone', price: 200 },
    ],
    requestPath: '/solr/testcollection/select?q=(title:laptop OR title:notebook) AND price:[100 TO 500]&wt=json',
    solrSchema: {
      fields: {
        title: { type: 'string' },
        price: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'keyword' },
        price: { type: 'integer' },
      },
    },
  }),

  solrTest('boolean-range-query', {
    documents: [
      { id: '1', title: 'cheap', price: 50 },
      { id: '2', title: 'mid', price: 200 },
      { id: '3', title: 'expensive', price: 600 },
    ],
    requestPath: '/solr/testcollection/select?q=price:[100 TO 500]&wt=json',
    solrSchema: {
      fields: {
        title: { type: 'string' },
        price: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'keyword' },
        price: { type: 'integer' },
      },
    },
  }),

  solrTest('boolean-exclusive-range', {
    documents: [
      { id: '1', title: 'cheap', price: 100 },
      { id: '2', title: 'mid', price: 200 },
      { id: '3', title: 'expensive', price: 500 },
    ],
    requestPath: '/solr/testcollection/select?q=price:{100 TO 500}&wt=json',
    solrSchema: {
      fields: {
        title: { type: 'string' },
        price: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'keyword' },
        price: { type: 'integer' },
      },
    },
  }),

  solrTest('boolean-wildcard', {
    documents: [
      { id: '1', title: 'laptop' },
      { id: '2', title: 'lamppost' },
      { id: '3', title: 'phone' },
    ],
    requestPath: '/solr/testcollection/select?q=title:lapt*&wt=json',
    solrSchema: {
      fields: { title: { type: 'string' } },
    },
    opensearchMapping: {
      properties: { title: { type: 'keyword' } },
    },
  }),

  solrTest('boolean-field-grouping', {
    documents: [
      { id: '1', status: 'active' },
      { id: '2', status: 'pending' },
      { id: '3', status: 'deleted' },
    ],
    requestPath: '/solr/testcollection/select?q=status:(active OR pending)&wt=json',
    solrSchema: {
      fields: { status: { type: 'string' } },
    },
    opensearchMapping: {
      properties: { status: { type: 'keyword' } },
    },
  }),

  solrTest('boolean-mixed-operators', {
    documents: [
      { id: '1', title: 'laptop', brand: 'dell', status: 'active' },
      { id: '2', title: 'laptop', brand: 'apple', status: 'active' },
      { id: '3', title: 'laptop', brand: 'dell', status: 'deleted' },
      { id: '4', title: 'phone', brand: 'dell', status: 'active' },
    ],
    requestPath: '/solr/testcollection/select?q=title:laptop AND brand:dell AND NOT status:deleted&wt=json',
    solrSchema: {
      fields: {
        title: { type: 'string' },
        brand: { type: 'string' },
        status: { type: 'string' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'keyword' },
        brand: { type: 'keyword' },
        status: { type: 'keyword' },
      },
    },
  }),

  solrTest('boolean-default-operator-and', {
    documents: [
      { id: '1', title: 'laptop dell computer' },
      { id: '2', title: 'laptop apple computer' },
      { id: '3', title: 'dell desktop computer' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop dell&q.op=AND&df=title&wt=json',
    solrSchema: {
      fields: { title: { type: 'text_general' } },
    },
    opensearchMapping: {
      properties: { title: { type: 'text' } },
    },
  }),

  solrTest('boolean-default-operator-or-explicit', {
    documents: [
      { id: '1', title: 'laptop computer' },
      { id: '2', title: 'dell desktop' },
      { id: '3', title: 'phone mobile' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop dell&q.op=OR&df=title&wt=json',
    solrSchema: {
      fields: { title: { type: 'text_general' } },
    },
    opensearchMapping: {
      properties: { title: { type: 'text' } },
    },
  }),

  solrTest('boolean-default-field', {
    documents: [
      { id: '1', title: 'laptop', brand: 'dell' },
      { id: '2', title: 'phone', brand: 'apple' },
      { id: '3', title: 'desktop', brand: 'hp' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop&df=title&wt=json',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        brand: { type: 'string' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        brand: { type: 'keyword' },
      },
    },
  }),

  solrTest('boolean-qop-with-explicit-operators', {
    documents: [
      { id: '1', title: 'laptop dell device' },
      { id: '2', title: 'laptop computer' },
      { id: '3', title: 'dell server' },
      { id: '4', title: 'phone mobile' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop OR dell&q.op=AND&df=title&wt=json',
    solrSchema: {
      fields: { title: { type: 'text_general' } },
    },
    opensearchMapping: {
      properties: { title: { type: 'text' } },
    },
  }),

  solrTest('boolean-simple-field-value', {
    documents: [
      { id: '1', status: 'active' },
      { id: '2', status: 'deleted' },
    ],
    requestPath: '/solr/testcollection/select?q=status:active&wt=json',
    solrSchema: {
      fields: { status: { type: 'string' } },
    },
    opensearchMapping: {
      properties: { status: { type: 'keyword' } },
    },
  }),

  // --- Field List (fl) tests ---

  solrTest('fl-specific-fields', {
    documents: [
      { id: '1', title: 'test doc', price: 10, content: 'hello world' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fl=id,title',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
        content: { type: 'text' },
      },
    },
  }),

  solrTest('fl-wildcard-all-fields', {
    documents: [
      { id: '1', title: 'test doc', price: 10 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fl=*',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
      },
    },
  }),

  solrTest('fl-with-score', {
    documents: [
      { id: '1', title: 'test doc', price: 10 },
      { id: '2', title: 'another doc', price: 20 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fl=id,title,score',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.response.docs[*].score', rule: 'loose-type', reason: 'Score precision may differ between Solr and OpenSearch' },
    ],
  }),

  solrTest('fl-wildcard-with-score', {
    documents: [
      { id: '1', title: 'test doc', price: 10 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fl=*,score',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.response.docs[*].score', rule: 'loose-type', reason: 'Score precision may differ between Solr and OpenSearch' },
    ],
  }),

  solrTest('fl-score-only', {
    documents: [
      { id: '1', title: 'test doc', price: 10 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fl=score',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.response.docs[*].score', rule: 'loose-type', reason: 'Score precision may differ between Solr and OpenSearch' },
    ],
  }),

  solrTest('fl-id-only', {
    documents: [
      { id: '1', title: 'test doc', price: 10, content: 'hello' },
      { id: '2', title: 'other doc', price: 20, content: 'world' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fl=id',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
        content: { type: 'text' },
      },
    },
  }),

  solrTest('fl-multiple-params', {
    documents: [
      { id: '1', title: 'test doc', price: 10, content: 'hello' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fl=id&fl=title&fl=price',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
        content: { type: 'text' },
      },
    },
  }),

  solrTest('fl-space-delimited', {
    documents: [
      { id: '1', title: 'test doc', price: 10, content: 'hello' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fl=id+title+price',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
        content: { type: 'text' },
      },
    },
  }),

  solrTest('fl-empty-value', {
    documents: [
      { id: '1', title: 'test doc', price: 10 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fl=',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
      },
    },
  }),

  solrTest('fl-specific-fields-multiple-docs', {
    documents: [
      { id: '1', title: 'alpha', price: 1, content: 'aaa' },
      { id: '2', title: 'beta', price: 2, content: 'bbb' },
      { id: '3', title: 'gamma', price: 3, content: 'ccc' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&fl=id,price',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        price: { type: 'pint' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        price: { type: 'integer' },
        content: { type: 'text' },
      },
    },
  }),

  // --- Highlighting (hl) tests ---

  solrTest('hl-basic', {
    documents: [
      { id: '1', title: 'test document', content: 'hello world of searching' },
      { id: '2', title: 'another doc', content: 'goodbye world of indexing' },
    ],
    requestPath: '/solr/testcollection/select?q=hello&wt=json&hl=true&hl.fl=content',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        content: { type: 'text' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.highlighting', rule: 'expect-match', reason: 'Highlighting block should be present' },
    ],
  }),

  solrTest('hl-multiple-fields', {
    documents: [
      { id: '1', title: 'search engine', content: 'search is fundamental' },
      { id: '2', title: 'database system', content: 'search in databases' },
    ],
    requestPath: '/solr/testcollection/select?q=search&wt=json&hl=true&hl.fl=title,content',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        content: { type: 'text' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.highlighting', rule: 'expect-match', reason: 'Multiple fields highlighted' },
    ],
  }),

  solrTest('hl-custom-tags', {
    documents: [
      { id: '1', title: 'highlighted text', content: 'this is a highlighted test' },
    ],
    requestPath: '/solr/testcollection/select?q=highlighted&wt=json&hl=true&hl.fl=content&hl.tag.pre=%3Cb%3E&hl.tag.post=%3C/b%3E',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        content: { type: 'text' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.highlighting.1.content[0]', rule: 'expect-match', reason: 'Should use <b> tags' },
    ],
  }),

  solrTest('hl-snippets-count', {
    documents: [
      {
        id: '1',
        title: 'test',
        content: 'First paragraph about search. Second paragraph also about search. Third mentions search too.',
      },
    ],
    requestPath: '/solr/testcollection/select?q=search&wt=json&hl=true&hl.fl=content&hl.snippets=3',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        content: { type: 'text' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.highlighting.1.content', rule: 'expect-match', reason: 'Should have up to 3 snippets' },
    ],
  }),

  solrTest('hl-require-field-match-true', {
    documents: [
      { id: '1', title: 'search engine', content: 'this document contains the word search' },
    ],
    requestPath: '/solr/testcollection/select?q=title:search&wt=json&hl=true&hl.fl=title,content&hl.requireFieldMatch=true',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        content: { type: 'text' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.highlighting.1.title', rule: 'expect-match', reason: 'Title highlighted (query targeted title)' },
    ],
  }),

  solrTest('hl-require-field-match-false-default', {
    documents: [
      { id: '1', title: 'search engine', content: 'this content also has search' },
    ],
    requestPath: '/solr/testcollection/select?q=title:search&wt=json&hl=true&hl.fl=title,content',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        content: { type: 'text' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.highlighting.1.title', rule: 'expect-match', reason: 'Title highlighted' },
      { path: '$.highlighting.1.content', rule: 'expect-match', reason: 'Content also highlighted (requireFieldMatch defaults false)' },
    ],
  }),

  solrTest('hl-encoder-html', {
    documents: [
      { id: '1', title: 'test', content: 'search for special chars & more' },
    ],
    requestPath: '/solr/testcollection/select?q=search&wt=json&hl=true&hl.fl=content&hl.encoder=html',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        content: { type: 'text' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.highlighting.1.content', rule: 'expect-match', reason: 'HTML-encoded highlight content' },
    ],
  }),

  solrTest('hl-disabled', {
    documents: [
      { id: '1', title: 'test', content: 'hello world' },
    ],
    requestPath: '/solr/testcollection/select?q=hello&wt=json&hl=false',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        content: { type: 'text' },
      },
    },
  }),

  solrTest('hl-highlight-query', {
    documents: [
      { id: '1', title: 'search engine', content: 'fast search with opensearch engine' },
      { id: '2', title: 'database', content: 'fast database queries' },
    ],
    requestPath: '/solr/testcollection/select?q=fast&wt=json&hl=true&hl.fl=content&hl.q=opensearch',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        content: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        content: { type: 'text' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.highlighting.1.content', rule: 'expect-match', reason: 'Doc 1 highlights opensearch from hl.q, not fast from q' },
    ],
  }),
];
