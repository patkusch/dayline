#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import { readSessions, defaultRoot } from '../src/sessions.js';
import { digest, localDay } from '../src/digest.js';
import { render } from '../src/render.js';
import { summarize } from '../src/ollama.js';

const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--help' || a === '-h') opt.help = true;
  else if (a === '--version') {
    console.log(`dayline ${JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version}`);
    process.exit(0);
  }
  else if (a === '--week') opt.week = true;
  else if (a === '--no-git') opt.noGit = true;
  else if (a === '--json') opt.json = true;
  else if (a === '--summarize') {
    opt.model = args[++i];
    if (!opt.model || opt.model.startsWith('--')) { console.error('--summarize needs the name of a model, for example --summarize gemma3.'); process.exit(1); }
  }
  else if (['--day', '--root', '--author', '--project'].includes(a)) {
    const value = args[++i];
    if (!value || value.startsWith('--')) { console.error(`${a} needs a value. Try --help.`); process.exit(1); }
    opt[a.slice(2)] = value;
  }
  else { console.error(`Unknown option ${a}. Try --help.`); process.exit(1); }
}
if (opt.help) {
  console.log(`dayline: your day, written up from Claude Code sessions and git commits

  dayline                     today
  dayline --day 2026-10-06    one day
  dayline --week              the last 7 days, today included
  dayline --author "Name"     only commits by this git author
  dayline --project NAME      only projects whose folder name contains NAME
  dayline --json              machine-readable output
  dayline --no-git            leave out commits
  dayline --summarize MODEL   ask a local Ollama model for a short standup
  dayline --root DIR          where Claude Code keeps sessions (default ~/.claude/projects)`);
  process.exit(0);
}
if (opt.model && (opt.week || opt.json)) { console.error('--summarize works on one day as text. Leave out --week and --json.'); process.exit(1); }
if (opt.week && opt.day) { console.error('--week is always the last 7 days, today included. Leave out --day, or leave out --week.'); process.exit(1); }
if (opt.root && !existsSync(opt.root)) { console.error(`No folder at ${opt.root}.`); process.exit(1); }
const today = localDay(Date.now());
const shift = (day, n) => localDay(new Date(`${day}T12:00:00`).getTime() + n * 86400000);
const from = opt.week ? shift(today, -6) : opt.day || today;
const to = opt.week ? today : opt.day || today;
if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) { console.error('Use a day like 2026-10-06.'); process.exit(1); }
if (shift(from, 0) !== from) { console.error(`There is no ${from} in the calendar.`); process.exit(1); }

try {
  const sessions = readSessions(opt.root || defaultRoot());
  if (opt.week && !opt.json) {
    const days = [];
    for (let n = 6; n >= 0; n--) days.push(shift(today, -n));
    const parts = days.map((day) => digest(sessions, { from: day, author: opt.author, withGit: !opt.noGit, project: opt.project }))
      .filter((d) => d.projects.length).map(render);
    const all = digest(sessions, { from, to, author: opt.author, withGit: false, project: opt.project });
    const head = `# Week ${from} to ${to}\n\n${all.projects.length} project${all.projects.length === 1 ? '' : 's'}, about ${Math.floor(all.totalMinutes / 60)} h ${all.totalMinutes % 60} min of active work.\n`;
    console.log([head, ...parts.map((t) => t.replace(/^# /, '### '))].join('\n'));
    process.exit(0);
  }
  const d = digest(sessions, { from, to, author: opt.author, withGit: !opt.noGit, project: opt.project });
  if (opt.json) { console.log(JSON.stringify(d, null, 2)); process.exit(0); }
  const text = render(d);
  console.log(opt.model && d.projects.length ? await summarize(text, { model: opt.model }) : text);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
