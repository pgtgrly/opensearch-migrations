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

  // ==================== Faceting Tests ====================

  solrTest('facet-field-basic', {
    documents: [
      { id: '1', category: 'electronics', price: 100 },
      { id: '2', category: 'books', price: 20 },
      { id: '3', category: 'electronics', price: 200 },
      { id: '4', category: 'books', price: 30 },
      { id: '5', category: 'clothing', price: 50 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.field=category',
    solrSchema: {
      fields: { category: { type: 'string' }, price: { type: 'pint' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' }, price: { type: 'integer' } },
    },
    assertionRules: [...SOLR_INTERNAL_RULES],
  }),

  solrTest('facet-field-multiple', {
    documents: [
      { id: '1', category: 'electronics', brand: 'Sony', price: 100 },
      { id: '2', category: 'books', brand: 'Penguin', price: 20 },
      { id: '3', category: 'electronics', brand: 'Samsung', price: 200 },
      { id: '4', category: 'books', brand: 'Penguin', price: 30 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.field=category&facet.field=brand',
    solrSchema: {
      fields: { category: { type: 'string' }, brand: { type: 'string' }, price: { type: 'pint' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' }, brand: { type: 'keyword' }, price: { type: 'integer' } },
    },
    assertionRules: [...SOLR_INTERNAL_RULES],
  }),

  solrTest('facet-field-limit-offset', {
    documents: [
      { id: '1', category: 'a' }, { id: '2', category: 'b' },
      { id: '3', category: 'c' }, { id: '4', category: 'd' },
      { id: '5', category: 'a' }, { id: '6', category: 'b' },
      { id: '7', category: 'a' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.field=category&facet.limit=2&facet.offset=1',
    solrSchema: {
      fields: { category: { type: 'string' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' } },
    },
    assertionRules: [...SOLR_INTERNAL_RULES],
  }),

  solrTest('facet-field-per-field-override', {
    documents: [
      { id: '1', category: 'electronics', brand: 'Sony' },
      { id: '2', category: 'books', brand: 'Penguin' },
      { id: '3', category: 'electronics', brand: 'Samsung' },
      { id: '4', category: 'clothing', brand: 'Nike' },
      { id: '5', category: 'electronics', brand: 'Sony' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.field=category&facet.field=brand&facet.limit=10&f.category.facet.limit=2&f.brand.facet.sort=index',
    solrSchema: {
      fields: { category: { type: 'string' }, brand: { type: 'string' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' }, brand: { type: 'keyword' } },
    },
    assertionRules: [...SOLR_INTERNAL_RULES],
  }),

  solrTest('facet-field-mincount', {
    documents: [
      { id: '1', category: 'electronics' },
      { id: '2', category: 'electronics' },
      { id: '3', category: 'electronics' },
      { id: '4', category: 'books' },
      { id: '5', category: 'clothing' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.field=category&facet.mincount=2',
    solrSchema: {
      fields: { category: { type: 'string' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' } },
    },
    assertionRules: [...SOLR_INTERNAL_RULES],
  }),

  solrTest('facet-field-prefix', {
    documents: [
      { id: '1', category: 'electronics' },
      { id: '2', category: 'electrical' },
      { id: '3', category: 'books' },
      { id: '4', category: 'clothing' },
      { id: '5', category: 'electronics' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.field=category&facet.prefix=elec',
    solrSchema: {
      fields: { category: { type: 'string' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' } },
    },
    assertionRules: [...SOLR_INTERNAL_RULES],
  }),

  solrTest('facet-field-sort-index', {
    documents: [
      { id: '1', category: 'zebra' },
      { id: '2', category: 'apple' },
      { id: '3', category: 'mango' },
      { id: '4', category: 'apple' },
      { id: '5', category: 'banana' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.field=category&facet.sort=index',
    solrSchema: {
      fields: { category: { type: 'string' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' } },
    },
    assertionRules: [...SOLR_INTERNAL_RULES],
  }),

  solrTest('facet-field-missing', {
    documents: [
      { id: '1', category: 'electronics', price: 100 },
      { id: '2', category: 'books', price: 20 },
      { id: '3', price: 50 },
      { id: '4', price: 75 },
      { id: '5', category: 'electronics', price: 200 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.field=category&facet.missing=true',
    solrSchema: {
      fields: { category: { type: 'string' }, price: { type: 'pint' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' }, price: { type: 'integer' } },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.facet_counts.facet_fields.category', rule: 'expect-diff', reason: 'Missing value representation may differ' },
    ],
  }),

  solrTest('facet-field-exists', {
    documents: [
      { id: '1', category: 'electronics' },
      { id: '2', category: 'electronics' },
      { id: '3', category: 'electronics' },
      { id: '4', category: 'books' },
      { id: '5', category: 'clothing' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.field=category&facet.exists=true',
    solrSchema: {
      fields: { category: { type: 'string' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' } },
    },
    assertionRules: [...SOLR_INTERNAL_RULES],
  }),

  solrTest('facet-field-exclude-terms', {
    documents: [
      { id: '1', category: 'electronics' },
      { id: '2', category: 'books' },
      { id: '3', category: 'electronics' },
      { id: '4', category: 'clothing' },
      { id: '5', category: 'books' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.field=category&facet.excludeTerms=books,clothing',
    solrSchema: {
      fields: { category: { type: 'string' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' } },
    },
    assertionRules: [...SOLR_INTERNAL_RULES],
  }),

  solrTest('facet-field-unlimited-default-sort', {
    documents: [
      { id: '1', category: 'cherry' },
      { id: '2', category: 'cherry' },
      { id: '3', category: 'cherry' },
      { id: '4', category: 'banana' },
      { id: '5', category: 'banana' },
      { id: '6', category: 'apple' },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.field=category&facet.limit=-1',
    solrSchema: {
      fields: { category: { type: 'string' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' } },
    },
    assertionRules: [...SOLR_INTERNAL_RULES],
  }),

  solrTest('facet-range-basic', {
    documents: [
      { id: '1', price: 50 },
      { id: '2', price: 150 },
      { id: '3', price: 250 },
      { id: '4', price: 350 },
      { id: '5', price: 450 },
      { id: '6', price: 550 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.range=price&facet.range.start=0&facet.range.end=600&facet.range.gap=100',
    solrSchema: {
      fields: { price: { type: 'pint' } },
    },
    opensearchMapping: {
      properties: { price: { type: 'integer' } },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.facet_counts.facet_ranges', rule: 'expect-diff', reason: 'Range format differences in key types' },
    ],
  }),

  solrTest('facet-range-other', {
    documents: [
      { id: '1', price: 5 },
      { id: '2', price: 50 },
      { id: '3', price: 150 },
      { id: '4', price: 250 },
      { id: '5', price: 1500 },
      { id: '6', price: 2000 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.range=price&facet.range.start=10&facet.range.end=1000&facet.range.gap=100&facet.range.other=all',
    solrSchema: {
      fields: { price: { type: 'pint' } },
    },
    opensearchMapping: {
      properties: { price: { type: 'integer' } },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.facet_counts.facet_ranges', rule: 'expect-diff', reason: 'Range format differences' },
    ],
  }),

  solrTest('facet-range-hardend', {
    documents: [
      { id: '1', price: 50 },
      { id: '2', price: 150 },
      { id: '3', price: 250 },
      { id: '4', price: 350 },
      { id: '5', price: 450 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.range=price&facet.range.start=0&facet.range.end=350&facet.range.gap=200&facet.range.hardend=true',
    solrSchema: {
      fields: { price: { type: 'pint' } },
    },
    opensearchMapping: {
      properties: { price: { type: 'integer' } },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.facet_counts.facet_ranges', rule: 'expect-diff', reason: 'Range format differences' },
    ],
  }),

  solrTest('facet-query-basic', {
    documents: [
      { id: '1', category: 'electronics', price: 50 },
      { id: '2', category: 'books', price: 150 },
      { id: '3', category: 'electronics', price: 250 },
      { id: '4', category: 'books', price: 350 },
      { id: '5', category: 'clothing', price: 450 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.query=price:[0 TO 100]&facet.query=price:[100 TO 300]&facet.query=price:[300 TO *]',
    solrSchema: {
      fields: { category: { type: 'string' }, price: { type: 'pint' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' }, price: { type: 'integer' } },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.facet_counts.facet_queries', rule: 'expect-diff', reason: 'Query key format may differ' },
    ],
  }),

  solrTest('facet-combined', {
    documents: [
      { id: '1', category: 'electronics', price: 100 },
      { id: '2', category: 'books', price: 20 },
      { id: '3', category: 'electronics', price: 200 },
      { id: '4', category: 'books', price: 30 },
      { id: '5', category: 'clothing', price: 50 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.field=category&facet.range=price&facet.range.start=0&facet.range.end=300&facet.range.gap=100&facet.query=category:electronics',
    solrSchema: {
      fields: { category: { type: 'string' }, price: { type: 'pint' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' }, price: { type: 'integer' } },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.facet_counts.facet_ranges', rule: 'expect-diff', reason: 'Range format differences' },
      { path: '$.facet_counts.facet_queries', rule: 'expect-diff', reason: 'Query key format may differ' },
    ],
  }),

  solrTest('facet-rows-zero', {
    documents: [
      { id: '1', category: 'electronics', price: 100 },
      { id: '2', category: 'books', price: 20 },
      { id: '3', category: 'electronics', price: 200 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&rows=0&facet=true&facet.field=category',
    solrSchema: {
      fields: { category: { type: 'string' }, price: { type: 'pint' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' }, price: { type: 'integer' } },
    },
    assertionRules: [...SOLR_INTERNAL_RULES],
  }),

  solrTest('facet-disabled', {
    documents: [
      { id: '1', category: 'electronics', price: 100 },
      { id: '2', category: 'books', price: 20 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=false&facet.field=category',
    solrSchema: {
      fields: { category: { type: 'string' }, price: { type: 'pint' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' }, price: { type: 'integer' } },
    },
    assertionRules: [...SOLR_INTERNAL_RULES],
  }),

  solrTest('facet-only-queries', {
    documents: [
      { id: '1', status: 'active', price: 50 },
      { id: '2', status: 'inactive', price: 150 },
      { id: '3', status: 'active', price: 250 },
    ],
    requestPath: '/solr/testcollection/select?q=*:*&wt=json&facet=true&facet.query=status:active&facet.query=status:inactive',
    solrSchema: {
      fields: { status: { type: 'string' }, price: { type: 'pint' } },
    },
    opensearchMapping: {
      properties: { status: { type: 'keyword' }, price: { type: 'integer' } },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.facet_counts.facet_queries', rule: 'expect-diff', reason: 'Query key format may differ' },
    ],
  }),

  solrTest('facet-empty-results', {
    documents: [
      { id: '1', category: 'electronics' },
    ],
    requestPath: '/solr/testcollection/select?q=title:nonexistent&wt=json&facet=true&facet.field=category',
    solrSchema: {
      fields: { category: { type: 'string' } },
    },
    opensearchMapping: {
      properties: { category: { type: 'keyword' } },
    },
    assertionRules: [...SOLR_INTERNAL_RULES],
  }),

  // ─── defType / DisMax / eDisMax ──────────────────────────────────────

  solrTest('dismax-basic-qf', {
    documents: [
      { id: '1', title: 'laptop computer', content: 'fast processor' },
      { id: '2', title: 'desktop machine', content: 'laptop alternative' },
      { id: '3', title: 'phone tablet', content: 'mobile device' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop&wt=json&defType=dismax&qf=title^2 content^1',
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
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'Score precision differs between Solr and OpenSearch BM25' },
    ],
  }),

  solrTest('dismax-mm-percentage', {
    documents: [
      { id: '1', title: 'laptop computer desk', content: 'office furniture' },
      { id: '2', title: 'laptop stand', content: 'computer accessory' },
      { id: '3', title: 'desktop monitor', content: 'computer display' },
      { id: '4', title: 'laptop computer', content: 'portable device' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop computer desk&wt=json&defType=dismax&qf=title^2 content^1&mm=75%25',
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
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'BM25 score differences' },
    ],
  }),

  solrTest('dismax-phrase-boost', {
    documents: [
      { id: '1', title: 'laptop computer accessories', content: 'buy online' },
      { id: '2', title: 'computer laptop bag', content: 'travel gear' },
      { id: '3', title: 'laptop stand for computer', content: 'desk accessory' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop computer&wt=json&defType=dismax&qf=title^1 content^1&pf=title^5&ps=0',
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
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'BM25 score differences' },
    ],
  }),

  solrTest('dismax-phrase-slop', {
    documents: [
      { id: '1', title: 'laptop computer', content: 'exact phrase' },
      { id: '2', title: 'laptop new computer', content: 'one word between' },
      { id: '3', title: 'laptop very new computer', content: 'two words between' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop computer&wt=json&defType=dismax&qf=title^1&pf=title^10&ps=2',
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
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'BM25 score differences' },
    ],
  }),

  solrTest('dismax-tie-breaker', {
    documents: [
      { id: '1', title: 'laptop', content: 'laptop' },
      { id: '2', title: 'laptop', content: 'desktop' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop&wt=json&defType=dismax&qf=title^1 content^1&tie=0.5',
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
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'BM25 score differences' },
    ],
  }),

  solrTest('dismax-boost-query', {
    documents: [
      { id: '1', title: 'laptop', content: 'portable', category: 'electronics' },
      { id: '2', title: 'laptop', content: 'portable', category: 'furniture' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop&wt=json&defType=dismax&qf=title^1&bq=category:electronics^10',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        content: { type: 'text_general' },
        category: { type: 'string' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        content: { type: 'text' },
        category: { type: 'keyword' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'BM25 score differences' },
    ],
  }),

  solrTest('dismax-multiple-bq', {
    documents: [
      { id: '1', title: 'laptop', category: 'electronics', inStock: 'true' },
      { id: '2', title: 'laptop', category: 'electronics', inStock: 'false' },
      { id: '3', title: 'laptop', category: 'furniture', inStock: 'true' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop&wt=json&defType=dismax&qf=title^1&bq=category:electronics^10&bq=inStock:true^5',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        category: { type: 'string' },
        inStock: { type: 'string' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        category: { type: 'keyword' },
        inStock: { type: 'keyword' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'BM25 score differences' },
    ],
  }),

  solrTest('dismax-qalt-fallback', {
    documents: [
      { id: '1', title: 'laptop', content: 'computer' },
      { id: '2', title: 'desktop', content: 'machine' },
    ],
    requestPath: '/solr/testcollection/select?q=&wt=json&defType=dismax&qf=title^1&q.alt=*:*',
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

  solrTest('dismax-no-qf-with-df', {
    documents: [
      { id: '1', title: 'laptop computer', content: 'portable device' },
      { id: '2', title: 'desktop machine', content: 'laptop alternative' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop&wt=json&defType=dismax&df=title',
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
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'BM25 score differences' },
    ],
  }),

  solrTest('edismax-basic', {
    documents: [
      { id: '1', title: 'laptop computer', content: 'fast processor' },
      { id: '2', title: 'desktop machine', content: 'laptop alternative' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop&wt=json&defType=edismax&qf=title^2 content^1&mm=1',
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
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'BM25 score differences' },
    ],
  }),

  solrTest('edismax-pf2-warning', {
    documents: [
      { id: '1', title: 'laptop computer desk', content: 'office setup' },
      { id: '2', title: 'laptop desk computer', content: 'home office' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop computer desk&wt=json&defType=edismax&qf=title^1&pf2=title^3',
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
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'pf2 dropped, scoring differs' },
    ],
  }),

  solrTest('edismax-bf-dropped', {
    documents: [
      { id: '1', title: 'laptop', content: 'computer', popularity: 100 },
      { id: '2', title: 'laptop', content: 'computer', popularity: 10 },
    ],
    requestPath: '/solr/testcollection/select?q=laptop&wt=json&defType=edismax&qf=title^1&bf=log(popularity)',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        content: { type: 'text_general' },
        popularity: { type: 'pint' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        content: { type: 'text' },
        popularity: { type: 'integer' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'bf dropped, scoring differs from Solr' },
    ],
  }),

  solrTest('dismax-full-combination', {
    documents: [
      { id: '1', title: 'laptop computer desk', content: 'office furniture', category: 'electronics' },
      { id: '2', title: 'laptop desk', content: 'computer stand', category: 'furniture' },
      { id: '3', title: 'computer monitor', content: 'display screen', category: 'electronics' },
      { id: '4', title: 'desk lamp', content: 'office lighting', category: 'furniture' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop computer desk&wt=json&defType=dismax&qf=title^2 content^1&mm=2&pf=title^5&ps=1&tie=0.1&bq=category:electronics^3',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
        content: { type: 'text_general' },
        category: { type: 'string' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
        content: { type: 'text' },
        category: { type: 'keyword' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'BM25 score differences' },
    ],
  }),

  solrTest('deftype-lucene-unchanged', {
    documents: [
      { id: '1', title: 'laptop computer', content: 'portable device' },
      { id: '2', title: 'desktop machine', content: 'office equipment' },
    ],
    requestPath: '/solr/testcollection/select?q=title:laptop&wt=json',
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

  solrTest('deftype-unknown-fallback', {
    documents: [
      { id: '1', title: 'laptop', content: 'computer' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop&wt=json&defType=custom_parser',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'Fallback to lucene parser, scoring may differ' },
    ],
  }),

  solrTest('dismax-single-term', {
    documents: [
      { id: '1', title: 'laptop', content: 'laptop review' },
      { id: '2', title: 'phone', content: 'laptop specs' },
      { id: '3', title: 'tablet', content: 'mobile device' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop&wt=json&defType=dismax&qf=title^3 content^1&mm=100%25',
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
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'BM25 score differences' },
    ],
  }),

  solrTest('dismax-empty-q-no-qalt', {
    documents: [
      { id: '1', title: 'laptop', content: 'computer' },
    ],
    requestPath: '/solr/testcollection/select?q=&wt=json&defType=dismax&qf=title^1',
    solrSchema: {
      fields: {
        title: { type: 'text_general' },
      },
    },
    opensearchMapping: {
      properties: {
        title: { type: 'text' },
      },
    },
    assertionRules: [
      ...SOLR_INTERNAL_RULES,
      { path: '$.response.numFound', rule: 'expect-diff', reason: 'Solr returns error for empty q without q.alt; shim returns match_none' },
    ],
  }),

  solrTest('dismax-qop-and-no-mm', {
    documents: [
      { id: '1', title: 'laptop computer fast', content: 'electronics review' },
      { id: '2', title: 'laptop phone', content: 'mobile device' },
      { id: '3', title: 'computer desk', content: 'furniture' },
    ],
    requestPath: '/solr/testcollection/select?q=laptop computer&wt=json&defType=dismax&qf=title^2 content^1&q.op=AND',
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
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'BM25 score differences' },
    ],
  }),

  solrTest('dismax-qs-quoted-phrase', {
    documents: [
      { id: '1', title: 'laptop computer accessories', content: 'electronics store' },
      { id: '2', title: 'laptop and a computer', content: 'accessories available' },
      { id: '3', title: 'laptop phone', content: 'computer tablet accessories' },
      { id: '4', title: 'desktop monitor', content: 'office supplies accessories' },
    ],
    requestPath: '/solr/testcollection/select?q="laptop computer" accessories&wt=json&defType=dismax&qf=title^2 content^1&qs=2',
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
      { path: '$.response.docs[*].score', rule: 'expect-diff', reason: 'BM25 score differences and query_string vs DisMax phrase handling' },
    ],
  }),
];
