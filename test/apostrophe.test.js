import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQueries, details, languagesOf } from '../src/streams.js';

test('titles with an apostrophe are searched in both spellings', () => {
  const [query] = buildQueries({ type: 'movie', titles: ["Don't Look Up"], year: 2021 });
  assert.equal(query.text, '("Dont Look Up" | "Don t Look Up") 2021');
});

test('a possessive s is also found when it is posted on its own', () => {
  const [query] = buildQueries({ type: 'movie', titles: ["Schindler's List"] });
  assert.equal(query.text, '("Schindlers List" | "Schindler s List")');
});

test('duplicate spellings from aliases do not waste title slots', () => {
  const [query] = buildQueries({ type: 'movie', titles: ["Don't Look Up", 'dont look up'] });
  assert.equal(query.text, '("Dont Look Up" | "Don t Look Up")');
});

test('apostrophe titles containing language words do not count as audio languages', () => {
  assert.deepEqual(languagesOf({ audio: [] }, 'The.Kings.English.2020.1080p', ["The King's English"]), []);
  assert.deepEqual(languagesOf({ audio: [] }, "The.King's.English.2020.1080p", ["The King's English"]), []);
});

test('recognises UHDBD, UHDRemux, HDR10P and HLG tags', () => {
  assert.deepEqual(details('Film.2024.GERMAN.DL.2160p.UHDBD.DV.HDR10P.HEVC', { vcodec: 'HEVC', acodec: 'EAC3' }), {
    source: 'BluRay', hdr: 'DV/HDR10+', video: 'HEVC', audio: 'DD+',
  });
  assert.deepEqual(details('Show.S01E01.2160p.UHDRemux.HLG', { vcodec: 'HEVC', acodec: 'DCA' }), {
    source: 'REMUX', hdr: 'HLG', video: 'HEVC', audio: 'DTS',
  });
});
