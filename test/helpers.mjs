import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const YEAR = 2026;
export const RANGE = { fromMs: new Date(YEAR, 0, 1).getTime(), toMs: new Date(YEAR + 1, 0, 1).getTime() };
export const WORKING_FOLDER = '/repos/app';

export function temporaryFolder() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'agent-wrapped-test-'));
}

export function writeTranscript(folder, relativePath, rows) {
  const filePath = path.join(folder, relativePath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, rows.map((row) => JSON.stringify(row)).join('\n') + '\n');
  return filePath;
}

export function minutesAfterNoon(minutes) {
  return new Date(YEAR, 5, 15, 12, minutes).toISOString();
}

export function typedPrompt(uuid, text, timestamp, extra = {}) {
  return {
    type: 'user',
    uuid,
    timestamp,
    cwd: WORKING_FOLDER,
    entrypoint: 'cli',
    origin: { kind: 'human' },
    message: { role: 'user', content: text },
    ...extra,
  };
}

export function reply(uuid, messageId, block, outputTokens, timestamp, extra = {}) {
  return {
    type: 'assistant',
    uuid,
    timestamp,
    cwd: WORKING_FOLDER,
    entrypoint: 'cli',
    message: {
      id: messageId,
      model: 'claude-opus-5-5',
      content: [block],
      usage: { input_tokens: 10, output_tokens: outputTokens, cache_read_input_tokens: 1000, cache_creation_input_tokens: 100 },
    },
    ...extra,
  };
}

export function toolUse(id, name, input) {
  return { type: 'tool_use', id, name, input };
}

export function toolResult(uuid, toolUseId, timestamp, extra = {}) {
  return {
    type: 'user',
    uuid,
    timestamp,
    cwd: WORKING_FOLDER,
    message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: toolUseId, content: 'ok' }] },
    ...extra,
  };
}
