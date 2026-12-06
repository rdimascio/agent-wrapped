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

Up to 21 slides you tap through like a story, each with its own generative pixel art and a "Share this story" button, plus a chiptune soundtrack made in your browser that builds as the story goes on:

- your first prompt of the year, typed out
- a quick guess: how many hours did you spend?
- hours with Claude Code, with parallel sessions counted once
- prompts, tokens, top tools, projects, your day hour by hour, your streak, your longest session
- subagents and parallel sessions, skills, lines written, your words of the year
- **the receipt**: please, thank you, "absolutely right", Esc presses, pushback, commits, pushes, and the total at API list prices
- what your year would cost at API list prices, by model
- your model of the year
- **your persona** and a four-letter code, each letter one measured habit
- a summary

Numbers roll like a slot machine, slides change with a pixel wipe, and the whole thing respects reduced motion.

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
| `--redact` | Hide your name, your first prompt, and every name you or your tools chose. Counts stay. |
| `--name Sam` | First name for the cover. Default: the first word of your git `user.name`. |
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
- **Hours**: time when at least one session was busy, so parallel sessions count once. A pause longer than 5 minutes does not count. **Session hours** add every session up.
- **At API list prices**: each saved reply's token usage at [Anthropic's list prices](https://platform.claude.com/docs/en/about-claude/pricing), including cache reads, 5-minute and 1-hour cache writes, fast mode, US-only inference and web searches. It is not what you paid on a subscription. Checked against the cost Claude Code records per session: equal to the cent for Opus 5.5, Fable 5.2, Fable 5.1, Opus 4.8 and Haiku; Claude Code charges Sonnet 5.5 cache reads at $0.20 per million where the price page says $0.10, and this tool follows the price page.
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
