import test from 'node:test';
import assert from 'node:assert/strict';

process.env.CHECK_MS = '0';

const movie = (n, lang) => ({ 0: `${lang}${n}`, 10: `Alpha.Beta.und.Gamma.2001.1080p.${lang}.${n}`, 11: '.mkv', type: 'VIDEO', rawSize: 4e9 + n, runtime: 6000, alangs: [lang] });
const queries = [];
let files = [];
const events = [];

globalThis.fetch = async input => {
  const url = new URL(input);
  if (url.hostname === 'members.easynews.com') {
    queries.push(url.searchParams.get('gps') ?? url.searchParams.get('fil'));
    return Response.json({ results: files.length, numPages: 1, data: files });
  }
  if (url.hostname === 'query.wikidata.org') {
    await new Promise(r => setTimeout(r, 50));
    events.push('translations answered');
    return Response.json({ results: { bindings: [{ t: { value: 'Norsk Tittel' }, l: { value: 'nb' }, k: { value: 'label' } }] } });
  }
  if (url.pathname.includes('/catalog/')) {
    events.push('namesakes asked');
    return Response.json({ metas: [] });
  }
  const series = url.pathname.includes('/series/');
  return Response.json({ meta: series
    ? { name: 'Test Show', releaseInfo: '2020-', videos: [{ season: 1, episode: 1 }] }
    : { name: 'Alpha Beta und Gamma', releaseInfo: '2001', runtime: '100 min' } });
};

const { findFiles } = await import('../src/streams.js');
const { lookup } = await import('../src/meta.js');
const { normalizeConfig } = await import('../src/config.js');
const config = name => normalizeConfig({ username: name, password: 'x', languages: ['de', 'en'] });
const loose = 'Alpha Beta Gamma';

test('extra searches are skipped with enough files in the first language', async () => {
  queries.length = 0;
  files = Array.from({ length: 20 }, (_, i) => movie(i, 'ger'));
  const { files: shown } = await findFiles(config('a'), 'movie', 'tt0000001');
  assert.equal(shown.length, 20);
  assert.ok(!queries.includes(loose));
});

test('many files in another language do not stop the extra searches', async () => {
  queries.length = 0;
  files = [...Array.from({ length: 30 }, (_, i) => movie(i, 'eng')), movie(99, 'ger')];
  await findFiles(config('b'), 'movie', 'tt0000001');
  assert.ok(queries.includes(loose));
});

test('series with the same name are looked up without waiting for translated titles', async () => {
  events.length = 0;
  const want = await lookup('series', 'tt0000002:1:1', ['no']);
  assert.deepEqual(events, ['namesakes asked', 'translations answered']);
  assert.ok(want.titles.includes('Norsk Tittel'), 'Norwegian Bokmål (nb) matches chosen language no');
});
