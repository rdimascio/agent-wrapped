import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CLAUDE_WORKTREE_MARKER = `${path.sep}.claude${path.sep}worktrees${path.sep}`;
const GIT_WORKTREE_POINTER = /^gitdir:\s*(.+?)[\\/]\.git[\\/]worktrees[\\/]/;
const SIBLING_WORKTREE_NAME = /^(.+?)-wt(?:-.+)?$/;
const HOME_LABEL = '~';

const rootByWorkingFolder = new Map();

/**
 * Names the project a session ran in. A session inside a git worktree is
 * counted under the repository the worktree belongs to, so ten worktrees of
 * one repo read as one project.
 */
export function projectNameForWorkingFolder(workingFolder) {
  if (!workingFolder) return null;
  const root = projectRootFor(workingFolder);
  if (root === os.homedir()) return HOME_LABEL;
  return path.basename(root) || root;
}

function projectRootFor(workingFolder) {
  const cached = rootByWorkingFolder.get(workingFolder);
  if (cached) return cached;
  const root =
    rootFromClaudeWorktreePath(workingFolder) ??
    rootFromGitMetadata(workingFolder) ??
    rootFromSiblingWorktreeName(workingFolder) ??
    workingFolder;
  rootByWorkingFolder.set(workingFolder, root);
  return root;
}

// A deleted worktree leaves no git metadata to read, so its folder name is the only clue left.
function rootFromSiblingWorktreeName(workingFolder) {
  for (const folder of [workingFolder, path.dirname(workingFolder)]) {
    const repositoryName = SIBLING_WORKTREE_NAME.exec(path.basename(folder))?.[1];
    if (repositoryName) return path.join(path.dirname(folder), repositoryName);
  }
  return null;
}

function rootFromClaudeWorktreePath(workingFolder) {
  const markerAt = workingFolder.indexOf(CLAUDE_WORKTREE_MARKER);
  return markerAt === -1 ? null : workingFolder.slice(0, markerAt);
}

function rootFromGitMetadata(workingFolder) {
  const stopAt = new Set([os.homedir(), path.parse(workingFolder).root]);
  let folder = workingFolder;

  while (!stopAt.has(folder)) {
    const gitPath = path.join(folder, '.git');
    const gitStats = fs.statSync(gitPath, { throwIfNoEntry: false });
    if (gitStats?.isDirectory()) return folder;
    if (gitStats?.isFile()) return mainRepositoryOfWorktree(gitPath) ?? folder;
    const parent = path.dirname(folder);
    if (parent === folder) break;
    folder = parent;
  }
  return null;
}

function mainRepositoryOfWorktree(gitPointerFile) {
  const pointer = fs.readFileSync(gitPointerFile, 'utf8');
  return GIT_WORKTREE_POINTER.exec(pointer)?.[1] ?? null;
}
