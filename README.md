# Agent Wrapped

Your year in Claude Code, as a tap-through story with share cards.

It reads the transcripts Claude Code already keeps on your machine and writes one HTML file. Nothing is uploaded. An unofficial community project, not affiliated with Anthropic or Spotify.

## Get yours

**In Claude Code** (2.1.275 or later):

```
/plugin install agent-wrapped --marketplace rdimascio/agent-wrapped
```

Then say `wrapped`, or run `/agent-wrapped:wrapped`.

**Without the plugin** (Node 20 or newer, no dependencies):

```bash
npx github:rdimascio/agent-wrapped --open
```

**Just looking?** `--demo` builds the page from invented data and reads none of your files.

## What you get

16 slides: prompts, session hours, tokens, top tools, projects, your day hour by hour, your longest streak, your longest session, subagents and parallel sessions, skills, lines written, how polite you were, your model of the year, a persona, and a summary.

## Share it

**Share** is on every slide. It draws an image card in two shapes, story 9:16 and square 1:1, and gives you:

- Save image and Copy image
- Copy caption
- Post on X and Post on LinkedIn, with the caption filled in and the image copied to your clipboard where the browser allows it
- The system share sheet, where the browser has one

**A share card holds numbers and built-in tool names only.** It is built from a redacted copy of your data, so a project, repository, session title, skill, slash command, MCP server or prompt word can never reach an image you post. A test enforces this.

The full page does show those names. To show the whole page to other people, add `--redact`.

## Options

| Flag | What it does |
|---|---|
| `--year 2026` | Year to wrap. Default: the current year. |
| `--redact` | Hide every name you or your tools chose. Counts stay. |
| `--demo` | Build the page from invented data. |
| `--dir <path>` | Claude Code projects folder. Default: `$CLAUDE_CONFIG_DIR/projects` or `~/.claude/projects`. |
| `--out <file>` | Output file. Default: `./claude-code-wrapped-<year>.html`. |
| `--json` | Print the report as JSON and write no page. |
| `--report <file>` | Build the page from a saved `--json` report, without a new scan. |
| `--fragment` | Write a page fragment instead of a full HTML document. |
| `--open` | Open the page in your browser. |

## What it counts

- **Prompts**: messages a person typed. Hook text, skill text, task notifications and scripted prompts are left out.
- **Replies and tokens**: one count per API reply, from the usage Claude Code saves with it. Background calls (session titles, recaps) are not saved in transcripts, so the true token total is higher.
- **Session hours**: the time a session was busy. A pause longer than 5 minutes does not count. Parallel sessions add up.
- **Lines**: added and removed lines from the patch Claude Code saves with each edit.
- **Subagents**: one per subagent transcript, or per Agent tool call on older versions.
- **Projects**: the repository a session ran in. Git worktrees count under their repository.

A forked or resumed session repeats rows of the session it came from. Each row and each reply is counted once.

The tool makes no network request. The page loads two typefaces from Google Fonts when you open it online; your data is not part of that request, and the page falls back to system fonts offline.

## Layout

```
.claude-plugin/                 plugin and marketplace manifests
skills/wrapped/SKILL.md         the skill
skills/wrapped/scripts/         wrapped.mjs (CLI) and lib/
test/                           node --test
```

The skill folder stands alone: copy `skills/wrapped` into `~/.claude/skills/` and it works without the plugin.

```bash
npm test
npm run demo
```

MIT
