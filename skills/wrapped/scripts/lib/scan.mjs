import fs from 'node:fs';
import path from 'node:path';

const TRANSCRIPT_EXTENSION = '.jsonl';
const SUBAGENT_FOLDER = 'subagents';
const SUBAGENT_FILE_PREFIX = 'agent-';
const SESSION_PATH_DEPTH = 2;

/**
 * Lists every transcript under a Claude Code projects folder that can hold a
 * row inside the time range. Layout:
 *   <project>/<sessionId>.jsonl                                  a session
 *   <project>/<sessionId>/subagents/**\/agent-<id>.jsonl         a subagent of that session
 */
export function listTranscripts(projectsRoot, range) {
  const transcripts = [];
  const relativePaths = fs.readdirSync(projectsRoot, { recursive: true });

  for (const relativePath of relativePaths) {
    if (!relativePath.endsWith(TRANSCRIPT_EXTENSION)) continue;
    const parts = relativePath.split(path.sep);
    const kind = transcriptKind(parts);
    if (!kind) continue;

    const filePath = path.join(projectsRoot, relativePath);
    const stats = fs.statSync(filePath);
    const wasLastWrittenBeforeRange = stats.mtimeMs < range.fromMs;
    if (wasLastWrittenBeforeRange || stats.size === 0) continue;

    transcripts.push({
      filePath,
      bytes: stats.size,
      projectFolder: parts[0],
      isSubagent: kind === 'subagent',
      sessionId: kind === 'subagent' ? parts[1] : path.basename(parts[1], TRANSCRIPT_EXTENSION),
      subagentMetaPath: kind === 'subagent' ? filePath.replace(/\.jsonl$/, '.meta.json') : null,
    });
  }

  return transcripts;
}

function transcriptKind(parts) {
  if (parts.length === SESSION_PATH_DEPTH) return 'session';
  const fileName = parts[parts.length - 1];
  const isUnderSubagents = parts[2] === SUBAGENT_FOLDER;
  if (isUnderSubagents && fileName.startsWith(SUBAGENT_FILE_PREFIX)) return 'subagent';
  return null;
}
