import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { readWantedLines } from '../skills/wrapped/scripts/lib/lines.mjs';
import { temporaryFolder } from './helpers.mjs';

const TINY_CHUNK = { chunkBytes: 16 };
const keepAll = () => true;

function fileWith(content) {
  const filePath = path.join(temporaryFolder(), 'lines.jsonl');
  fs.writeFileSync(filePath, content);
  return filePath;
}

test('joins a line that spans many chunks', () => {
  const longLine = `{"text":"${'é'.repeat(200)}"}`;
  const lines = [...readWantedLines(fileWith(`{"a":1}\n${longLine}\n{"b":2}\n`), keepAll, TINY_CHUNK)];
  assert.deepEqual(lines, ['{"a":1}', longLine, '{"b":2}']);
});

test('returns the last line when the file has no final newline', () => {
  const lines = [...readWantedLines(fileWith('{"a":1}\n{"last":true}'), keepAll, TINY_CHUNK)];
  assert.deepEqual(lines, ['{"a":1}', '{"last":true}']);
});

test('skips a rejected line that spans chunks and keeps the lines around it', () => {
  const noise = `{"type":"noise","blob":"${'x'.repeat(500)}"}`;
  const isNotNoise = (head) => !head.startsWith('{"type":"noise"');
  const lines = [...readWantedLines(fileWith(`{"keep":1}\n${noise}\n{"keep":2}\n`), isNotNoise, { chunkBytes: 160 })];
  assert.deepEqual(lines, ['{"keep":1}', '{"keep":2}']);
});

test('decides on the whole line when its head is split across chunks', () => {
  const noise = `{"type":"noise","blob":"${'x'.repeat(40)}"}`;
  const isNotNoise = (head) => !head.startsWith('{"type":"noise"');
  const lines = [...readWantedLines(fileWith(`${noise}\n{"keep":1}\n`), isNotNoise, TINY_CHUNK)];
  assert.deepEqual(lines, ['{"keep":1}']);
});

test('ignores empty lines', () => {
  const lines = [...readWantedLines(fileWith('\n{"a":1}\n\n'), keepAll)];
  assert.deepEqual(lines, ['{"a":1}']);
});
