---
name: wrapped
description: >
  Build the user's Claude Code Wrapped: a year-in-review story page with share
  cards, made from the Claude Code transcripts on this machine. Use when the
  user says "wrapped", "my Claude Code wrapped", "year in review", "my year in
  Claude Code", "how much did I use Claude Code this year", or asks for a
  shareable card of their Claude Code stats. Distinct from usage and cost
  commands (/usage, /cost, /stats), which report the current session or the
  billing window: this skill builds one page for a whole calendar year.
license: MIT
---

# Claude Code Wrapped

One job: run the bundled script, open the page it writes, and tell the user what it found.

The script reads the local transcript folder and writes one HTML file. It makes no network request. Never upload a transcript, the report, or the page for the user.

## Run it

`<skill-folder>` is the folder that holds this file.

```bash
node <skill-folder>/scripts/wrapped.mjs --open
```

Needs Node 20 or newer. A large history (10 GB) takes about 20 seconds; tell the user it is reading before you start.

| The user wants | Add |
|---|---|
| A different year ("my 2025") | `--year 2025` |
| To see it before running on real data | `--demo` |
| A page that is safe to show on a call or send to someone | `--redact` |
| The file in a specific place | `--out <file>` |
| Raw numbers for their own analysis | `--json` |

In January, ask which year they mean: the year that just ended is the usual answer.

## Report back

The script prints the output path and a one-line summary. Give the user:

1. The path of the page (it is open in their browser already).
2. The summary line, as printed. Do not add numbers the script did not print.
3. How to share: **Share** is on every slide. It makes an image card (story 9:16 or square 1:1), with Save image, Copy image, Copy caption, Post on X and Post on LinkedIn.

## Privacy rules

- A share card holds numbers and built-in tool names only. It never holds a project, repository, session title, skill, command, MCP server or prompt word. The script enforces this; do not build a card by hand.
- The full page does show those names. Before the user shows the whole page to other people, run again with `--redact`.
- Do not paste transcript content into the conversation to "explain" a number.

## If it fails

| Message | Do this |
|---|---|
| `No Claude Code transcripts found at …` | Ask where their Claude Code config folder is, then pass `--dir <folder>/projects`. |
| `No Claude Code activity found for <year>` | Offer `--year <year - 1>`, or `--demo` to preview the page. |
| `node: command not found`, or a syntax error on start | Node is missing or older than 20. Say so; do not try to install it without asking. |

## What the numbers mean

Read this only when the user asks why a number looks high or low.

- **Prompts** count messages a person typed. Hook text, skill text, task notifications and scripted prompts are left out.
- **Tokens** count the replies saved in transcripts. Background calls (session titles, recaps) are not saved, so the true total is higher.
- **Session hours** count busy time. A pause longer than 5 minutes does not count. Parallel sessions add up, so the total can exceed the hours in the period.
- **Lines** come from the patch saved with each edit.
- A forked or resumed session repeats rows of the session it came from. Each row is counted once.

## When NOT to use

- Cost or quota for the current session or billing window: use the built-in usage commands.
- Stats for one project or one week: this page is a whole-year view. Use `--json` and filter the report.
