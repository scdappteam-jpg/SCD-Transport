import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../public/legacy/app.js',import.meta.url),'utf8');
const mw=readFileSync(new URL('../public/legacy/meeting-workflows-ui.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/legacy/styles.css',import.meta.url),'utf8');

test('QC WH3 jobs are filtered by QA state and shown 15 per page',()=>{
 assert.match(mw,/const QA_PAGE_SIZE=15;/);
 assert.match(mw,/data-qa-filter="\$\{k\}"/);
 assert.match(mw,/<tr data-qa-ok="\$\{j\.qaApproved\?1:0\}">/);
 assert.match(mw,/qaPaging\(host\);/);
 assert.match(css,/\.qa-table tbody tr\[hidden\]\{display:none!important\}/);
});

test('alerts on phones show 5 cards per category with a see-all button',()=>{
 assert.match(css,/\.alerts-kanban\[data-filter="all"\] \.ak-col-body>\.ak-card:nth-of-type\(n\+6\),\.alerts-kanban\[data-filter="all"\] \.ak-more\{display:none!important\}/);
 assert.match(app,/data-ak-open="\$\{g\.key\}"/);
 assert.match(app,/state\.alertFilter = button\.dataset\.akOpen;/);
});
