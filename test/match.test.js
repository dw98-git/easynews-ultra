import test from 'node:test';
import assert from 'node:assert/strict';
import { episodeTag, looseForms, matchFile, titleForms } from '../src/match.js';
import { buildQueries } from '../src/streams.js';

const series = (titles, season, episode, more = {}) => ({ type: 'series', forms: titleForms(titles), season, episode, seconds: 2880, ...more });
const movie = (titles, year, minutes) => ({ type: 'movie', forms: titleForms(titles), year, seconds: minutes * 60 });
const file = (name, subject = '', minutes = 48) => ({ name, subject, seconds: minutes * 60, size: 1e9 });
const all = (want, ok, names) => names.forEach(n => {
  const f = Array.isArray(n) ? file(...n) : file(n, '', (want.seconds ?? 2880) / 60);
  assert.equal(matchFile(f, want).ok, ok, `${ok ? 'should match' : 'should not match'}: ${f.name} | ${f.subject}`);
});

test('reads the usual episode notations', () => {
  const cases = {
    'Show.S01E02.1080p': [1, 2, 2], 'Show S01 E02 x': [1, 2, 2], 'Show.S01.E02.2008': [1, 2, 2], 'Show 1x02 x': [1, 2, 2],
    'Show.S01E02E03.720p': [1, 2, 3], 'Show.S01E02-E04.720p': [1, 2, 4], 'BREAKING_BAD_S5_VOL2_E01': [5, 1, 1],
    'Show Staffel 1 Folge 2': [1, 2, 2], 'Show Season 1 Episode 2': [1, 2, 2], 'misfits-breakingbad1080-s01e02': [1, 2, 2],
  };
  for (const [name, [season, from, to]] of Object.entries(cases)) {
    const t = episodeTag(name);
    assert.deepEqual([t?.season, t?.from, t?.to], [season, from, to], name);
  }
  assert.equal(episodeTag('Film.1920x1080.x264'), null);
});

test('series: right episode of the right show only', () => {
  const want = series(['Breaking Bad'], 1, 2, { year: 2008, endYear: 2013, country: 'us' });
  all(want, true, [
    'Breaking.Bad.S01E02.GERMAN.DUBBED.DL.2160p.WEB.h265-WONDERWOMAN', 'Breaking.Bad.S01.E02.2008.Bluray.1080p',
    'Breaking Bad (2008) S01E02 (2160p AMZN WEB-DL H265)', 'Breaking Bad_S01E02_The Cat\'s in the Bag', '[Group] Breaking Bad - 1x02 - x',
    'airtv-breaking.bad.s01e02.internal.multi.1080p.bluray.x264', 'www.site.com - Breaking.Bad.S01E02.720p',
  ]);
  all(want, false, [
    'Breaking.Bad.S02E01.2160p.WEB-DL', 'Breaking.Bad.S01E03.720p', 'Breaking Bad S02 E01 BluRay 1080p', 'The.Bad.Guys.Breaking.In.S01E02.1080p.WEB.h264',
  ]);
});

test('series: the post subject helps with useless file names', () => {
  const want = series(['Breaking Bad'], 1, 2);
  all(want, true, [
    ['misfits-breakingbad1080-s01e02', '[1/9] - [Breaking.Bad.S01E02.Die.Katze.GERMAN.1080p.BluRay] "x.part1.rar" yEnc'],
    ['BrBa.S01E02.720p.BrRip.x264', '(17/60) - "Breaking.Bad.S01.720p.BrRip.x264.part16.rar" yEnc (1/200)'],
    ['S01E02', 'Breaking Bad S01-S05 German [018/462] - "Breaking Bad.part01.rar"'],
  ]);
  all(want, false, [['Other.Show.S01E02.720p', '"Breaking.Bad.S01E02.part1.rar"'], ['S01E03', 'Breaking Bad S01-S05 German [018/462]']]);
});

test('series: longer titles, other countries and reboots are kept apart', () => {
  all(series(['The Walking Dead'], 1, 1), false, ['Fear.the.Walking.Dead.S01E01.720p', 'The.Walking.Dead.Dead.City.S01E01.1080p']);
  all(series(['Money Heist'], 1, 1), false, ['Money.Heist.Korea.-.Joint.Economic.Area.S01E01.2160p']);
  const us = series(['The Office'], 1, 1, { year: 2005, endYear: 2013, country: 'us' });
  all(us, true, ['The.Office.US.S01E01.720p', 'The.Office.S01E01.720p']);
  all(us, false, ['The.Office.UK.S01E01.720p']);
  const who = series(['Doctor Who'], 1, 1, { year: 2005, endYear: 2022 });
  all(who, true, ['Doctor.Who.2005.S01E01']);
  all(who, false, ['Doctor.Who.1963.S01E01']);
});

test('series: umlauts, ampersands and articles', () => {
  all(series(['Türkisch für Anfänger'], 1, 2), true, ['Tuerkisch.fuer.Anfaenger.S01E02.German', 'Türkisch.für.Anfänger.S01E02', 'Turkisch.fur.Anfanger.S01E02']);
  all(series(['Miraculous: Tales of Ladybug & Cat Noir'], 1, 5, { seconds: 1380 }), true, [
    ['Miraculous.Tales.of.Ladybug.and.Cat.Noir.S01E05.Mr.Pigeon.1080p', '', 23], ['miraculous-tales.of.ladybug.and.cat.noir.s01e05.hdtv.x264-w4f', '', 21]]);
  all(series(["Grey's Anatomy"], 5, 10), true, ['Greys.Anatomy.S05E10.720p', 'Grey.s.Anatomy.S05E10.720p', "Grey's Anatomy 5x10"]);
});

test('anime: numbered through', () => {
  const want = series(['Attack on Titan', 'Shingeki no Kyojin'], 2, 1, { anime: true, absolute: 26, seconds: 1440 });
  all(want, true, [['[HorribleSubs] Shingeki no Kyojin - 26 [1080p]', '', 24], ['Attack.on.Titan.S02E01.1080p', '', 24]]);
  all(want, false, [['[HorribleSubs] Shingeki no Kyojin - 27 [1080p]', '', 24], ['Attack.on.Titan.S01E01.1080p', '', 24]]);
});

test('films: sequels, remakes, samples and halves are sorted out', () => {
  const want = movie(['The Matrix', 'Matrix'], 1999, 136);
  all(want, true, [
    'Matrix (1999)', 'The.Matrix.1999.1080p', 'Matrix.DL.German.DTSD.1080p.Bluray.x264-LameHD', '01-Matrix.German.DL.AC3.1080p.BluRay.x264-QRC',
    'Matrix.AC3D.German.1080p.BluRay', 'Matrix.UHDBD.2160p.HDR10P.HEVC',
    ['darm-matrix1-1080p', '<kere.ws> [1/9] - [Matrix.1999.German.DL.1080p.BluRay.x264] "x"', 136],
  ]);
  all(want, false, [
    ['Matrix.Reloaded.2003.German.DL.2160p', '', 138], ['Matrix Reloaded BDremux 1080p', '', 138], ['A.Glitch.in.the.Matrix.2021.1080p', '', 109],
    ['sundry-matrix.revolutions.german.dl.dv.hdr.2160p.web.h265', '', 129], ['The.Matrix.1999.Sample', '', 1], ['cia-m-xvid-cd1', '- Matrix.German.1999.XviD - [1/7]', 73],
    ['Adele Live At The Royal Albert Hall Mkv 1080p Dts', 'Matrix 1999 [92/99] - "a.rar" yEnc', 99], ['Star.Wars.Episode.I.1999', '', 136],
  ]);
  all(movie(['Blade Runner 2049'], 2017, 164), true, ['Blade.Runner.2049.2017.2160p', 'Blade Runner 2049 (2017)']);
  all(movie(['Blade Runner'], 1982, 117), false, [['Blade.Runner.2049.2017.2160p', '', 164]]);
  all(movie(["Manitou's Shoe", 'Der Schuh des Manitu'], 2001, 85), true, [['tgf_dsdm_extralarge-x264', '<x> - Der.Schuh.des.Manitu.EXTRALARGE.2001.German.AC3.BDRiP - [1/2]', 92]]);
});

test('queries contain nothing that Easynews chokes on', () => {
  // "Dune: Part Two" makes Easynews send an empty answer because of the colon.
  const [first, second] = buildQueries({ type: 'movie', titles: ['Dune: Part Two', 'Rick & Morty!'], year: 2024 });
  assert.equal(first.text, '("Dune Part Two" | "Rick Morty" | "Rick and Morty") 2024');
  assert.equal(second.field, 'fil');
  assert.equal(buildQueries({ type: 'series', titles: ['The Matrix', 'Matrix'], season: 1, episode: 2 })[0].text, '"Matrix" S01E02');
});

test('films: US, UK and local titles, numbered parts and second titles', () => {
  const potter = movie(["Harry Potter and the Sorcerer's Stone", "Harry Potter and the Philosopher's Stone", 'Harry Potter und der Stein der Weisen'], 2001, 152);
  all(potter, true, ['Harry.Potter.and.the.Sorcerers.Stone.2001.MULTi.2160p', "Harry Potter and the Philosopher's Stone (2001) 2160p",
    'Harry.Potter.und.der.Stein.der.Weisen.2001.German.DL.1080p', 'Harry.Potter.1.Der.Stein.der.Weisen.2001.German.1080p']);
  all(potter, false, ['Harry.Potter.and.the.Chamber.of.Secrets.2002.2160p', 'Harry.Potter.2.Und.Die.Kammer.Des.Schreckens.2002.German', 'Harry.Potter.Behind.the.Magic.2001.1080p']);
  const titles = ['A Beautiful Mind', 'A Beautiful Mind – Genie und Wahnsinn'];
  const mind = { ...movie(titles, 2001, 135), loose: looseForms(titles) };
  all(mind, true, ['Genie.und.Wahnsinn.2001.German.1080p', 'A.Beautiful.Mind.2001.2160p']);
  all(mind, false, ['Genie.und.Wahnsinn.German.1080p', ['Genie.und.Wahnsinn.2001.German', '', 45]]);
});

test('series: two shows with the same name are kept apart', () => {
  const mini = { year: 1998, endYear: 1998, seconds: 182 * 60, episodeTitle: 'Episode 1' };
  const bbc = { year: 2008, endYear: 2012, seconds: 45 * 60, episodeTitle: "The Dragon's Call" };
  const old = series(['Merlin'], 1, 1, { ...mini, onlySeason: true, namesakes: [{ ...bbc, hasEpisode: true }] });
  all(old, true, [['Merlin.Episode.1.1998.German.DVDRiP.x264.iNTERNAL-CiA', '', 88], ['Merlin.1998.Part.1.German.DVDRip', '', 88], ['Merlin.S01E01.German.DVDRip', '', 90]]);
  all(old, false, [['Merlin.S01E01.The.Dragons.Call.1080p.BluRay.REMUX', '', 90], ['Merlin.2008.S01E01.720p', '', 45], ['Merlin.S01E01.Ruf.des.Drachen.DL.German', '', 43], ['Merlin.S01E01.720p.2008', '', 45]]);
  const now = series(['Merlin'], 1, 1, { ...bbc, namesakes: [{ ...mini, hasEpisode: true }] });
  all(now, true, ['Merlin.S01E01.The.Dragons.Call.1080p', 'Merlin.S01E01.Ruf.des.Drachen.DL.German', 'Merlin.2008.S01E01.720p', 'Merlin.S01E01.720p']);
  all(now, false, ['Merlin.Episode.1.1998.German.DVDRiP']);
  // A year in an episode title is no reason to drop a file when no namesake is from that year.
  all(series(['Show'], 1, 1, { year: 2010, endYear: 2012, namesakes: [{ year: 1990, endYear: 1991 }] }), true, ['Show.S01E01.1969.720p']);

  assert.equal(buildQueries({ type: 'series', titles: ['Merlin'], season: 1, episode: 1, year: 1998, endYear: 1998, onlySeason: true })[2].text, '"Merlin" 1998 (Episode | Part | Teil | Folge)');
  assert.equal(buildQueries({ type: 'series', titles: ['Merlin'], season: 1, episode: 1, year: 2008, endYear: 2012 }).length, 2);
});
