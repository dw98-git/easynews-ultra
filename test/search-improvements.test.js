import test from 'node:test';
import assert from 'node:assert/strict';
import { decode, parseItem } from '../src/easynews.js';
import { pickSeasonTitles, sameShow } from '../src/meta.js';
import { absoluteTag, matchFile, titleForms } from '../src/match.js';
import { buildQueries, languagesOf } from '../src/streams.js';

const series = (titles, season, episode, more = {}) => ({ type: 'series', forms: titleForms(titles), season, episode, seconds: 1440, ...more });
const movie = (titles, year, minutes) => ({ type: 'movie', forms: titleForms(titles), year, seconds: minutes * 60 });
const file = (name, subject = '', minutes = 24) => ({ name, subject, seconds: minutes * 60, size: 500e6 });

test('decodes HTML entities, double-encoded UTF-8 mojibake, and filters non-video items', () => {
  assert.equal(decode('T&Atilde;&frac14;rkisch f&Atilde;&frac14;r Anf&Atilde;&curren;nger'), 'Türkisch für Anfänger');
  assert.equal(decode('Die.Gef&Atilde;&Acirc;&Atilde;&Acirc;&curren;hrten'), 'Die.Gefährten');
  assert.equal(decode('1&ordf; Temporada &#252; &#xfc;'), '1ª Temporada ü ü');

  assert.equal(parseItem({ '0': 'abc1234', '11': '.ezset', '10': 'clip' }), null);
  assert.equal(parseItem({ '0': 'abc1234', '11': '.webp', '10': 'thumb' }), null);
  assert.equal(parseItem({ '0': 'abc1234', '11': '.001', '10': 'Show.mkv' }), null);
  const item = parseItem({ '0': 'abc1234', '11': '.mkv', '10': 'F&uuml;r', '6': 'Subj', alangs: ['ger', 'ARRAY(0x1f57400)'] });
  assert.equal(item.name, 'Für');
  assert.deepEqual(item.audio, ['ger']);
});

test('filters duplicate localized anime IMDb entries from namesakes while keeping true reboots apart', () => {
  const sailorJp = { name: 'Sailor Moon', country: 'Japan', genres: ['Animation'], releaseInfo: '1992–1997', videos: [{ season: 1, episode: 1, tvdb_id: 690201 }] };
  const sailorUs = { name: 'Sailor Moon', country: 'Japan', genres: ['Animation'], releaseInfo: '1995–2000', videos: [{ season: 1, episode: 1, tvdb_id: 690201 }] };
  assert.equal(sameShow(sailorJp, sailorUs, 1, 1), true);

  const dbzJp = { name: 'Dragon Ball Z', country: 'Japan', genres: ['Animation'], releaseInfo: '1989–1996', videos: [{ season: 1, episode: 1, firstAired: '1989-04-26T00:00:00.000Z' }] };
  const dbzUs = { name: 'Dragon Ball Z', country: 'Japan', genres: ['Animation'], releaseInfo: '1996–2003', videos: [{ season: 1, episode: 1, firstAired: '1989-04-26' }] };
  assert.equal(sameShow(dbzJp, dbzUs, 1, 1), true);

  const hxh1999 = { name: 'Hunter x Hunter', country: 'Japan', genres: ['Animation'], releaseInfo: '1999–2001', videos: [{ season: 1, episode: 1, tvdb_id: 101 }] };
  const hxh2011 = { name: 'Hunter x Hunter', country: 'Japan', genres: ['Animation'], releaseInfo: '2011–2014', videos: [{ season: 1, episode: 1, tvdb_id: 202 }] };
  assert.equal(sameShow(hxh1999, hxh2011, 1, 1), false);
});

test('extracts named anime seasons and ignores generic Wikipedia season labels', () => {
  const rows = [
    { title: 'Sailor Moo/Staffel 1', lang: 'de', kind: 'slabel', season: 1 },
    { title: 'Sailor Moon, season 1', lang: 'en', kind: 'slabel', season: 1 },
    { title: 'Trónok harca 1. évad', lang: 'hu', kind: 'slabel', season: 1 },
    { title: 'liste des épisodes de Sailor Moon', lang: 'fr', kind: 'slabel', season: 1 },
    { title: 'Sailor Moon S', lang: 'en', kind: 'slabel', season: 3 },
    { title: 'terza stagione di Sailor Moon', lang: 'it', kind: 'slabel', season: 3 },
    { title: 'Sailor Moon SuperS', lang: 'en', kind: 'slabel', season: 4 },
    { title: 'Pretty Soldier Sailor Moon: Sailor Stars', lang: 'en', kind: 'salias', season: 5 },
  ];
  const titles = ['Sailor Moon', 'Bishoujo Senshi Sailor Moon', 'Pretty Guardian Sailor Moon'];
  assert.deepEqual(pickSeasonTitles('Sailor Moon', titles, rows, 1, ['de', 'en'], true).seasonTitles, []);
  const s3 = pickSeasonTitles('Sailor Moon', titles, rows, 3, ['de', 'en'], true);
  assert.deepEqual(s3.seasonTitles, ['Sailor Moon S']);
  const s4 = pickSeasonTitles('Sailor Moon', titles, rows, 4, ['de', 'en'], true);
  assert.deepEqual(s4.seasonTitles, ['Sailor Moon SuperS', 'Sailor Moon Super S']);

  const wantS3E1 = series(titles, 3, 1, { anime: true, absolute: 90, seasonForms: s3.seasonForms });
  const wantS3E15 = series(titles, 3, 15, { anime: true, absolute: 104, seasonForms: s3.seasonForms });
  const wantS1E15 = series(titles, 1, 15, { anime: true, absolute: 15 });

  assert.equal(matchFile(file('[VKLL]_Sailor_Moon_S_-_090_(VHS_10-bit_H264_AAC)'), wantS3E1).ok, true);
  assert.equal(matchFile(file('sailor.moon.s.s03e01.multi.1080p.web.h264-d4kid'), wantS3E1).ok, true);
  assert.equal(matchFile(file('[SMC] Sailor Moon S Textless Opening 2[105E4E77]', 'Sailor Moon S 90 - 95 ~bY SMC', 1.5), wantS3E1).ok, false);
  assert.equal(matchFile(file('Sailor Moon S - 15 (104) DVDRemux'), wantS3E15).ok, true);
  assert.equal(matchFile(file('[Moozzi2] Bishoujo Senshi Sailor Moon S - 15 [ 104 ] (BD 1440x1080 x.264 Flac)'), wantS3E15).ok, true);
  assert.equal(matchFile(file('Sailor Moon S - 15 (104) DVDRemux'), wantS1E15).ok, false);
  assert.equal(matchFile(file('Sailor Moon - 15'), wantS3E15).ok, false);
});

test('matches dotted/hyphenated anime numbers, AutoUnRAR subjects, and leading pack episode numbers', () => {
  assert.equal(absoluteTag('Sailor.Moon.-.29.-.1080p.BluRay.x264.DHD.mkv')?.number, 29);
  assert.equal(absoluteTag('sailor_moon-15-dvdremux.mkv')?.number, 15);
  assert.equal(absoluteTag('[Leopard-Raws] Sailor Moon - 01 RAW (BSP 1440x1080 x264 AAC)')?.number, 1);
  assert.equal(absoluteTag('Sailor_Moon_001[v3].DVD(h264.AC3)[KAA]')?.number, 1);
  assert.equal(absoluteTag('[SMC] Sailor Moon Stars 167v2 R2 DVD(H264.AC3)')?.number, 167);
  assert.equal(absoluteTag('Sailor Moon S 90 - 95 ~bY SMC'), null);
  assert.equal(absoluteTag('Sailor Moon (10-bit H.264)'), null);
  assert.equal(absoluteTag('Dragonball Z Special 01.mkv'), null);

  const s1e15 = series(['Sailor Moon'], 1, 15, { anime: true, absolute: 15, year: 1992, endYear: 1997 });
  assert.equal(matchFile(file('Sailor Moon German ver S01E15 1080p ADN WEB-DL AAC2.0 x264-Tsundere-Raws'), s1e15).ok, true);
  assert.equal(matchFile(file('S01_E15', 'Sailor Moon (1992).part022.rar (001/421) (S01_E15.mkv AutoUnRAR)'), s1e15).ok, true);
  assert.equal(matchFile(file('S01_E15', 'Sailor Moon Crystal (2014).part022.rar (001/421) (S01_E15.mkv AutoUnRAR)'), s1e15).ok, false);
  assert.equal(matchFile(file('S_M_R_02_VF_Vostfr', 'Sailor moon R S01E01 a E15 patrfa'), s1e15).ok, false);

  const s3e1 = series(['Sailor Moon'], 3, 1, { anime: true, absolute: 90, year: 1992, endYear: 1997 });
  assert.equal(matchFile(file('S03_E01', 'Sailor Moon (1992) - S03 E01 - (German) - Dup By Gsinnicus MP4 H265.part2.rar (001/376) (S03_E01.mp4 AutoUnRAR)'), s3e1).ok, true);
  assert.equal(matchFile(file('S01_E01', 'Sailor Moon (1992).part002.rar (001/421) (S01_E01.mkv AutoUnRAR)'), s3e1).ok, false);

  const s4e1 = series(['Sailor Moon'], 4, 1, { anime: true, absolute: 128, year: 1992, endYear: 1997 });
  assert.equal(matchFile(file('128 Das fremde Zirkuszelt', 'SAILOR MOON - SEASONS 4 UND 5 PLUS FILME - DVD-RIP GERMAN by ICE-T2 128 Das fremde Zirkuszelt.avi (0001/1736)'), s4e1).ok, true);
  assert.equal(matchFile(file('128 Das fremde Zirkuszelt', '(138/239) "Sailor.Moon.1992.ANiME.COMPLETE.GERMAN.Dubbed-FallenAngel.part132.rar" yEnc'), s4e1).ok, true);
  assert.equal(matchFile(file('119 Sailor Saturn', '(128/239) "Sailor.Moon.1992.ANiME.COMPLETE.GERMAN.Dubbed-FallenAngel.part122.rar" yEnc'), s4e1).ok, false);
});

test('matches tmdbid tags, tvarchiv prefixes, stripped umlauts, Part-2 glue names, and Extended Edition runtimes', () => {
  const got = series(['Game of Thrones', 'Juego de Tronos'], 1, 1, { seconds: 3420 });
  assert.equal(matchFile(file('Juego de tronos [tmdbid=1399] - S01E01 - Se acerca el invierno', '', 61), got).ok, true);
  assert.equal(matchFile(file('1x01 - Se acerca el Invierno', 'SERIES - Juego de Tronos 1ª Temporada [63/83] - "Juego de Tronos 1ª Temporada.part61.rar"', 61), got).ok, true);

  const tfa = series(['Türkisch für Anfänger'], 1, 1, { seconds: 1500 });
  assert.equal(matchFile(file('tvarchiv.tuerkisch.fuer.anfaenger.s01e01-1080p', '', 25), tfa).ok, true);
  assert.equal(matchFile(file('Trkisch fr Anfnger - S01E01 - Die, in der ich meine Freiheit verliere', '', 25), tfa).ok, true);

  const dbz = series(['Dragon Ball Z', 'Dragonball Z'], 1, 1, { anime: true, absolute: 1 });
  assert.equal(matchFile(file('Season 1 [1080p h264 AC3]_Dragon Ball Z - S01E01 - Mini Goku'), dbz).ok, true);
  assert.equal(matchFile(file('Dragonball Z Special 01', '', 48), dbz).ok, false);

  const dune2 = movie(['Dune: Part Two'], 2024, 167);
  assert.equal(matchFile(file('pso-dune2-web-1080p', '', 166), dune2).ok, true);

  const lotr1 = movie(['Der Herr der Ringe: Die Gefährten', 'Herr der Ringe: Die Gefährten'], 2001, 178);
  assert.equal(matchFile(file('Herr.der.Ringe.Die.Gefaehrten.SEE.1080p.DTS-ES-6.1', '', 228), lotr1).ok, true);
  assert.equal(matchFile(file('slater-hdr1.extended.1080p', 'Der.Herr.der.Ringe.-.Die.Gefaehrten.Extended.2001.GERMAN.DL.1080p.BluRay.x264-Slater', 228), lotr1).ok, true);
  assert.equal(matchFile(file('slater-hdr2.extended.720p', 'Der.Herr.der.Ringe.-.Die.zwei.Tuerme.Extended.2001.GERMAN.DL.720p.BluRay.x264-Slater', 235), lotr1).ok, false);
  assert.equal(matchFile(file('Herr.der.Ringe.Die.Gefaehrten.1080p', '', 228), lotr1).ok, false);
});

test('builds hyphen spellings, anime/language queries, and guards subtitle tags in language detection', () => {
  const spider = buildQueries({ type: 'movie', titles: ['Spider-Man'], year: 2002 }, ['de']);
  assert.equal(spider[0].text, '("Spider Man" | "SpiderMan") 2002');
  assert.equal(spider.at(-1).text, '("Spider Man" | "SpiderMan") (German | Deutsch)');
  assert.equal(spider.at(-1).extra, true);

  const sailorS3 = buildQueries({ type: 'series', anime: true, titles: ['Sailor Moon'], seasonTitles: ['Sailor Moon S'], season: 3, episode: 1, absolute: 90 }, ['de']);
  assert.ok(sailorS3.some(q => q.field === 'fil' && q.text.includes('090')));
  assert.ok(sailorS3.some(q => q.text.startsWith('"Sailor Moon S"')));
  assert.equal(sailorS3.at(-1).text, '"Sailor Moon" (German | Deutsch)');

  assert.deepEqual(languagesOf({ audio: ['jpn', 'zxx'] }, 'Show.Ep15   german Sub hardcoded'), ['ja']);
  assert.deepEqual(languagesOf({ audio: [] }, 'Movie.Subs: German.1080p'), []);
  assert.deepEqual(languagesOf({ audio: [] }, 'Der.Herr.der.Ringe.German.Englisch.AC3'), ['de', 'en']);
  assert.deepEqual(languagesOf({ audio: [] }, 'Sailor.Moon.1992.ANiME.Staffel-1 Sailor.Moon.S01E01'), ['de']);
});

test('matches movies without Wikidata translations by embedded IMDb ID or prefix + exact year + tight runtime', () => {
  const london = {
    ...movie(['Miraculous World: London, at the Edge of Time'], 2024, 50),
    titles: ['Miraculous World: London, at the Edge of Time'],
    imdb: 'tt13701202',
    prefixTitles: ['Miraculous World'],
    prefixForms: titleForms(['Miraculous World']),
    prefixStem: 'lond',
  };
  assert.equal(matchFile(file('Miraculous World London - Am Rande der Zeit - 2024 - german - der sir', '', 49.9), london).ok, true);
  assert.equal(matchFile(file('Miraculous.World.Londres.La.course.contre.le.temps.2024.FRENCH.1080p.WEB.H264-FW', '', 50), london).ok, true);
  assert.equal(matchFile(file('Miraculous World - Las Aventuras de Ladybug en Londres, la carrera contra el tiempo (2024) [tt13701202]', '', 50), london).ok, true);
  assert.equal(matchFile(file('Miraculous World - Paris 2023 - german', '', 50), london).ok, false);
  assert.equal(matchFile(file('Miraculous World London - Something Else 2024', '', 90), london).ok, false);
  assert.equal(matchFile(file('Miraculous World 2 - 2024', '', 50), london).ok, false);
  assert.equal(matchFile(file('Love Eternal - Auf ewig dein - 2013 - german - der sir', 'Miraculous World London - Am Rande der Zeit - 2024', 97.7), london).ok, false);

  const paris = {
    ...movie(['Miraculous World: Paris, Tales of Shadybug and Claw Noir'], 2024, 50),
    titles: ['Miraculous World: Paris, Tales of Shadybug and Claw Noir'],
    imdb: 'tt29259099',
    prefixTitles: ['Miraculous World'],
    prefixForms: titleForms(['Miraculous World']),
    prefixStem: 'pari',
  };
  assert.equal(matchFile(file('Miraculous World London - Am Rande der Zeit - 2024 - german - der sir', '', 49.9), paris).ok, false);
  assert.equal(matchFile(file('Miraculous.World.London.At.the.Edge.of.Time.2024.1080p.DSNP.WEB-DL', '', 50), paris).ok, false);
  assert.equal(matchFile(file('Miraculous.World.Paris.Les.Aventures.de.Toxinelle.et.Griffe.Noire.2023.FRENCH.720p', '', 50), paris).ok, true);

  const q = buildQueries(london, ['de']);
  assert.ok(q.some(x => x.extra && x.text === '"Miraculous World" 2024'));
});
