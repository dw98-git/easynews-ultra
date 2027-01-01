import test from 'node:test';
import assert from 'node:assert/strict';
import { missingYear, titleForms } from '../src/match.js';
import { toStream } from '../src/streams.js';

const file = (name, more = {}) => ({ hash: 'a', ext: '.avi', farm: 'auto', port: 443, name, label: name, via: 'name', res: '720p', width: 1280, height: 720, size: 1e9, seconds: 5940, posted: 1.7e9, vcodec: 'H264', acodec: 'AC3', languages: ['de', 'en'], subs: ['fre'], ...more });
const hints = (...args) => toStream(file(...args), '', ['de']).behaviorHints;

test('AIOStreams: service, flags, resolution and year', () => {
  const stream = toStream(file('Merlin - S01E09'), '', ['de']);
  assert.equal(stream.behaviorHints.service, 'easynews');
  assert.equal(stream.behaviorHints.cached, true);
  assert.deepEqual(stream.description.match(/[\u{1F1E6}-\u{1F1FF}]{2}/gu), ['🇩🇪', '🇬🇧'], 'audio only, no flag for subtitles');
  assert.equal(stream.behaviorHints.folderName, 'Merlin - S01E09 720p');
  assert.equal(hints('Merlin.S01E09.1080p.WEB').folderName, undefined);
  assert.equal(hints('Merlin.S01E09.DTS-HD.BluRay', { width: 1920, height: 1080, res: '1080p' }).folderName, 'Merlin.S01E09.DTS-HD.BluRay 1080p');
  assert.equal(hints('Merlin - S01E09', { width: 0, height: 0, res: '480p' }).folderName, undefined, 'a guess is not passed on');
  assert.equal(hints('Der Duft von Lavendel (German)', { year: 2004 }).folderName, 'Der Duft von Lavendel (German) 2004 720p');
});

test('the year is only added when the running time fits', () => {
  const film = (title, year, minutes) => ({ type: 'movie', year, seconds: minutes * 60, forms: titleForms([title]) });
  const lavender = film('Der Duft von Lavendel', 2004, 103);
  assert.equal(missingYear('Der Duft von Lavendel (German)', 99 * 60, lavender), 2004);
  assert.equal(missingYear('Der Duft von Lavendel (German)', 0, lavender), undefined);
  assert.equal(missingYear('Der Duft von Lavendel (German)', 60 * 60, lavender), undefined);
  assert.equal(missingYear('Der.Duft.von.Lavendel.2004.German', 99 * 60, lavender), undefined);
  assert.equal(missingYear('1917.German.DL', 119 * 60, film('1917', 2019, 119)), 2019, 'a year in the title does not count');
});
