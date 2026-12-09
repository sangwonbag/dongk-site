import assert from 'node:assert/strict';
import test from 'node:test';
import { getConstructionPreviewProductId, getConstructionPreviewSlug, resolveConstructionPreviewProductId, fetchConstructionPreview } from '../src/utils/constructionPreview.js';

test('DB-backed route slug maps to the exact, lossless numeric foreign key', () => {
    assert.equal(getConstructionPreviewProductId({ id: 'material-slug', product_id: 421 }), '421');
    assert.equal(getConstructionPreviewProductId({ product_id: '9223372036854775807' }), '9223372036854775807');
});

test('only a canonical positive bigint is accepted; a numeric route is not a fallback', () => {
    for (const product_id of [undefined, null, '', 'slug', 'undefined', '5e3', '1.5', '-1', 0, true, NaN, Number.MAX_SAFE_INTEGER + 1, '9223372036854775808']) {
        assert.equal(getConstructionPreviewProductId({ id: '421', product_id }), null);
    }
});

function mockClient(response, calls) {
    const client = {};
    for (const method of ['from', 'select', 'eq', 'not', 'limit']) {
        client[method] = (...args) => {
            calls.push([method, ...args]);
            return method === 'limit' ? Promise.resolve(response) : client;
        };
    }
    return client;
}

test('hover request only matches a published photo of the actual DB product', async () => {
    const calls = [];
    const client = mockClient({ data: [{ main_image_url: 'photo.webp' }] }, calls);
    const id = getConstructionPreviewProductId({ id: 'route-slug', product_id: 421 });
    assert.equal(await fetchConstructionPreview(client, id), 'photo.webp');
    assert.deepEqual(calls, [
        ['from', 'construction_cases'], ['select', 'main_image_url'],
        ['eq', 'product_id', '421'], ['eq', 'is_published', true],
        ['not', 'main_image_url', 'is', null], ['limit', 1],
    ]);
});

test('no matching photo and a transient lookup failure are distinct', async () => {
    assert.equal(await fetchConstructionPreview(mockClient({ data: [] }, []), '421'), null);
    assert.equal(await fetchConstructionPreview(mockClient({ error: { message: 'offline' } }, []), '421'), undefined);
});

test('local route fallback uses only its exact active slug', async () => {
    const slug = '데코타일-kcc-kcc_square-ts5518p';
    assert.equal(getConstructionPreviewSlug({ id: slug }), slug);
    for (const id of [42, '42', '', '  foo', 'a/b', 'a%26', 'a+b']) {
        assert.equal(getConstructionPreviewSlug({ id }), null);
    }
    const calls = [];
    assert.equal(await resolveConstructionPreviewProductId(mockClient({ data: [{ id: 100904 }] }, calls), slug), '100904');
    assert.deepEqual(calls, [
        ['from', 'products'], ['select', 'id'], ['eq', 'slug', slug],
        ['eq', 'is_active', true], ['limit', 2],
    ]);
});

test('local-only and ambiguous matches do not query cases; errors can retry', async () => {
    for (const data of [[], [{ id: 1 }, { id: 2 }], [{ id: 'bad' }]]) {
        assert.equal(await resolveConstructionPreviewProductId(mockClient({ data }, []), 'local-slug'), null);
    }
    assert.equal(await resolveConstructionPreviewProductId(mockClient({ error: { message: 'offline' } }, []), 'local-slug'), undefined);
});
