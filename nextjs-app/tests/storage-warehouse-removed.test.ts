import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the EAGLE / WH3 storage warehouse choice is gone from every screen and the server', () => {
    assert.equal(existsSync(new URL('../public/legacy/storage-warehouse.js', import.meta.url)), false);
    for (const file of ['public/legacy/index.html', 'public/legacy/mobile.html', 'public/legacy/mobile.js', 'public/legacy/mobile-quality.js',
        'public/legacy/shipping-ei-page.js', 'public/legacy/warehouse-inbound-page.js', 'public/legacy/meeting-workflows-ui.js',
        'src/server/legacy-api.cjs', 'src/server/ei-shipping.cjs', 'src/server/warehouse-inbound.cjs', 'src/server/meeting-api.cjs']) {
        const text = read(file);
        assert.doesNotMatch(text, /StorageWarehouseUI|storage-warehouse|storageWarehouse|canChooseWarehouse|data-wh-bulk/, file);
    }
    assert.doesNotMatch(read('public/legacy/shipping-ei-page.js'), /เลือกคลังจัดเก็บ/);
    // A browser that remembered the removed tab opens the first tab instead.
    assert.match(read('public/legacy/shipping-ei-page.js'), /if \(!TABS\.some\(\(\[key\]\) => key === tab\)\) tab = "prep";/);
});
