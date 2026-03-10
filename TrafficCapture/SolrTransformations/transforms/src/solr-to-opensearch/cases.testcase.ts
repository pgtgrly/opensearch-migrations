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
];
