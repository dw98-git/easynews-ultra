import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQueries } from '../src/streams.js';

test('titles with an apostrophe are searched in both spellings', () => {
  const [query] = buildQueries({ type: 'movie', titles: ["Don't Look Up"], year: 2021 });
  assert.equal(query.text, '("Dont Look Up" | "Don t Look Up") 2021');
});

test('a possessive s is also found when it is posted on its own', () => {
  const [query] = buildQueries({ type: 'movie', titles: ["Schindler's List"] });
  assert.equal(query.text, '("Schindlers List" | "Schindler s List")');
});
