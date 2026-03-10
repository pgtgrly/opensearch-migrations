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
];
