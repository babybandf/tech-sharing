const test = require('node:test');
const assert = require('node:assert/strict');
const { filterShares } = require('../assets/catalog.js');
const shares = [{title:'PNG Overview', tags:['图像编码'], date:'2026-08-25'}, {title:'AI Coding', tags:['Agent'], date:'2026-12-22'}];
test('sort newest first without mutating input', () => {
  assert.equal(filterShares(shares)[0].title, 'AI Coding');
  assert.equal(shares[0].title, 'PNG Overview');
});
test('searches Chinese, case insensitive English, dates and tags', () => {
  assert.equal(filterShares(shares,'png 图像')[0].title, 'PNG Overview');
  assert.equal(filterShares(shares,'2026-12 Agent')[0].title, 'AI Coding');
  assert.equal(filterShares(shares,'unknown').length,0);
});
