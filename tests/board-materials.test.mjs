import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import {domFixture,esc} from './dom-fixture.mjs';
const require = createRequire(import.meta.url);
const source = readFileSync(new URL('../lib/api.js', import.meta.url), 'utf8');
async function save({ links = [], files = [], body, user = { id: 1, role: 'teacher' } }) {
  const inserts = [];
  let deletes = 0, inTransaction = false, locked = false;
  const module = { exports: {} };
  const dependencies = {
    'node:crypto': require('node:crypto'),
    './password': {}, './cookies': {}, './storage': {}, './worksheet-headers': require('../lib/worksheet-headers'),
    './auth': { getSessionUser: async () => user && ({ user }), roleLevel: () => 1 },
    './db': {
      TS: column => column, ready: async () => {}, getSettings: async () => ({ site_open: true }),
      one: async (sql) => sql === 'SELECT value FROM settings WHERE key=$1' ? null : ({ id: 16, program_id: 11, created_by: 1 }),
      transaction: async fn => {
        inTransaction = true;
        try { return await fn(dependencies['./db']); } finally { inTransaction = false; }
      },
      q: async (sql, args) => {
        assert.ok(inTransaction);
        if (sql.startsWith('SELECT pg_advisory_xact_lock')) {
          assert.equal(args[0],'program-links:11');
          locked = true;
          return [];
        }
        assert.ok(locked);
        if (sql.startsWith('SELECT id,url FROM program_links')) return links.map(id => ({ id, url:'https://example.org/'+id }));
        if (sql.startsWith('SELECT id FROM program_files')) return files.map(id => ({ id }));
        if (sql.startsWith('DELETE')) { deletes++; return []; }
        if (sql.startsWith('INSERT')) { inserts.push({ type: sql.includes("'link'") ? 'link' : 'file', id: args[1] }); return []; }
        throw new Error(sql);
      }, log: async () => {},
    },
  };
  vm.runInNewContext(source, { module, require: id => dependencies[id], process: { env: {} }, Buffer, URL });
  let status, result;
  await module.exports.handleApi({ method: 'PUT', headers: {} }, {
    writeHead(s) { status = s; }, end(s) { result = JSON.parse(s); },
  }, '/api/boards/16/items', body);
  return { status, result, inserts, deletes };
}
for (const ids of [[27, 28], ['27', '28']]) {
  test(`real handler saves numeric requests with ${typeof ids[0]} database IDs`, async () => {
    const r = await save({ links: ids, files: ['30'], body: { link_ids: [27, 28], file_ids: [30] } });
    assert.equal(r.status, 200);
    assert.equal(r.result.count, 3);
    assert.deepEqual(r.inserts, [{ type: 'link', id: '27' }, { type: 'link', id: '28' }, { type: 'file', id: '30' }]);
  });
}
test('bigint IDs retain precision and duplicates insert once', async () => {
  const id = '9007199254740993';
  const r = await save({ links: [id], body: { link_ids: [id, id] } });
  assert.equal(r.result.count, 1);
  assert.equal(r.inserts[0].id, id);
});
test('foreign-program and malformed IDs cannot be shared', async () => {
  const r = await save({ links: ['27'], body: { link_ids: ['27', 99, true, {}, -1, 1.2, '2e1', '027', '9223372036854775808', 9007199254740992] } });
  assert.equal(r.result.count, 1);
  assert.equal(r.inserts[0].id, '27');
});
test('empty selection clears sharing', async () => {
  const r = await save({ body: { link_ids: [], file_ids: [] } });
  assert.equal(r.result.count, 0);
  assert.equal(r.deletes, 1);
});
test('a changed link must be reviewed before replacing the original board selection',async()=>{
  const body={link_ids:['27'],link_urls:{27:'https://example.org/old'}};
  const stale=await save({links:[27],body});
  assert.equal(stale.status,409);
  assert.equal(stale.deletes,0);
  assert.deepEqual(stale.inserts,[]);
  body.link_urls[27]='https://example.org/27';
  assert.equal((await save({links:[27],body})).result.count,1);
});
test('another teacher cannot replace sharing', async () => {
  const r = await save({ user: { id: 2, role: 'teacher' }, body: { link_ids: [27] } });
  assert.equal(r.status, 403);
  assert.equal(r.deletes, 0);
});
test('unauthenticated requests cannot replace sharing', async () => {
  const r = await save({ user: null, body: { link_ids: [27] } });
  assert.equal(r.status, 401);
  assert.equal(r.deletes, 0);
});

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
test('share UI preserves filtered/collapsed selections, bigint IDs and actual saved count', async () => {
  const document=domFixture('<main></main>'),el=document.querySelector('main');
  let submitted;
  const context = {
    api: async (method, path, body) => {
      if (method === 'GET') return { lessons:[{id:2,title:'2차시 · 관찰'}],links: [{ id: '9007199254740993', kind: 'aiapp', label: 'Activity',lesson_id:2 }], files: [{ id: 30, name: 'File', size: 0 }], sharedLinkIds: ['9007199254740993'], sharedFileIds: ['30'] };
      submitted = body;
      return { count: 0 };
    },
    document,esc,KIND_TAG: {},
  };
  vm.createContext(context);
  vm.runInContext(app.slice(app.indexOf('async function loadShareCard('), app.indexOf('/* ---- 제출 현황')), context);
  await context.loadShareCard(el, 16);
  assert.equal(el.querySelector('[data-share="file:30"]').checked,true);
  assert.equal(el.querySelector('[data-share="link:9007199254740993"]').checked,true);
  const filter=el.querySelector('#share-lesson');filter.value='common';filter.onchange({target:filter});
  assert.equal(el.querySelector('[data-share-group="2"]').hidden,true);
  await el.querySelector('#share-save').onclick();
  assert.equal(submitted.link_ids[0], '9007199254740993');
  assert.equal(submitted.file_ids[0],'30');
  const msg=el.querySelector('#share-msg');
  assert.match(msg.textContent, /2개 중 0개/);
  assert.equal(msg.className, 'msg err');
  assert.equal(el.querySelector('#share-save').disabled,false);
});
