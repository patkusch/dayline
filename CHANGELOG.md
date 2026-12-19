# Changelog

All notable changes to this project are listed here, newest first.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- `dayline --version` prints the version.
- Tests for every kind of secret the redactor hides.

### Fixed
- For `password = "two words"` only the first word was hidden, and `"password": "..."` in JSON was not hidden at all. The whole value is now hidden.
- Google keys, GitLab tokens and "Bearer" tokens were shown as they were. They are now hidden.
- `--summarize` on a day with nothing recorded asked the model for a standup anyway. It now just says nothing was recorded.
- With `OLLAMA_HOST` set the way Ollama documents it, such as `127.0.0.1:11434`, `--summarize` could never reach the model.
- In `--week`, a whole day was left out if any request that day had the words "Nothing recorded" in it.
- On the day the clocks go back, work after 11 at night was left out, and in spring the first hour of the next day was counted twice. Days are now as long as they really are.
- A mistyped `--root` said "Nothing recorded for this period". It now says there is no such folder.
- `--week --day 2026-10-06` ignored the day and showed the last 7 days. The two together are now refused.
- A day that does not exist, such as 2026-02-30, said "Nothing recorded", or quietly showed another day. It is now refused.
- `--day`, `--project`, `--author` or `--root` with nothing after it was ignored, so you got today, or every project. It is now refused.
- A long request is cut at 160 characters. A key sitting on that cut could be shown in part. Keys are now hidden before the cut.
- Keys were hidden in requests and commit messages but not in session titles. They are now hidden there too.
- `--summarize` without a model name, or together with `--week` or `--json`, was silently ignored. It now says what to change.

## [0.1.0] - 2026-10-06

First version. It writes up your day from your Claude Code sessions and git commits, on your own machine.

- `--project` to look at one project, and `--json` for machine-readable output.
- Tokens used per project.
- A week view with one section per day and a weekly total.
- Fixed: a comparison inside code is no longer read as a written file.
