// قواعد العدّ العربي: 0 مفيش، 1 واحدة، 2 مثنى، 3-10 جمع، 11+ مفرد
import test from 'node:test';
import assert from 'node:assert/strict';
import { countPhrase, countNoun, subjectsCount, lecturesCount, pagesCount } from '../lib/count.js';

test('zero uses the "nothing" form', () => {
  assert.equal(subjectsCount(0), 'مفيش مواد');
  assert.equal(lecturesCount(0), 'مفيش محاضرات');
  assert.equal(pagesCount(0), 'مفيش صفحات');
});

test('one uses واحدة', () => {
  assert.equal(subjectsCount(1), 'مادة واحدة');
  assert.equal(lecturesCount(1), 'محاضرة واحدة');
  assert.equal(pagesCount(1), 'صفحة واحدة');
});

test('two uses the dual', () => {
  assert.equal(subjectsCount(2), 'مادتين');
  assert.equal(lecturesCount(2), 'محاضلتين');
  assert.equal(pagesCount(2), 'صفحتين');
});

test('three to ten take the plural', () => {
  assert.equal(subjectsCount(4), '4 مواد');
  assert.equal(lecturesCount(3), '3 محاضرات');
  assert.equal(lecturesCount(5), '5 محاضرات');
  assert.equal(pagesCount(7), '7 صفحات');
  assert.equal(pagesCount(10), '10 صفحات');
});

test('eleven and up take the singular', () => {
  assert.equal(subjectsCount(11), '11 مادة');
  assert.equal(pagesCount(100), '100 صفحة');
  assert.equal(pagesCount(101), '101 صفحة');
  assert.equal(lecturesCount(23), '23 محاضرة');
});

test('the hundreds rule follows the last two digits', () => {
  assert.equal(pagesCount(103), '103 صفحات');
  assert.equal(pagesCount(200), '200 صفحة');
});

test('junk input falls back to zero', () => {
  assert.equal(countPhrase(null, 'page'), 'مفيش صفحات');
  assert.equal(countPhrase('abc', 'lecture'), 'مفيش محاضرات');
});

test('the standalone noun matches the number form', () => {
  assert.equal(countNoun(0, 'page'), 'صفحات');
  assert.equal(countNoun(4, 'subject'), 'مواد');
  assert.equal(countNoun(5, 'lecture'), 'محاضرات');
  assert.equal(countNoun(114, 'page'), 'صفحة');
  assert.equal(countNoun(11, 'lecture'), 'محاضرة');
});
