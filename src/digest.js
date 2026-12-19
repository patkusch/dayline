import { basename } from 'node:path';
import { commits } from './git.js';
import { redact } from './redact.js';

const IDLE_MS = 15 * 60 * 1000; // a gap longer than this is a break, not work

export const localDay = (t) => new Date(t).toLocaleDateString('sv'); // YYYY-MM-DD in the local time zone

function dayRange(day) {
  const start = new Date(`${day}T00:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 1); // not "plus 24 hours": a day is 23 or 25 hours long when the clocks change
  return [start.getTime(), end.getTime()];
}

// Active time: add up the gaps between events, ignoring breaks.
function activeMs(times) {
  let total = 0;
  for (let i = 1; i < times.length; i++) if (times[i] - times[i - 1] <= IDLE_MS) total += times[i] - times[i - 1];
  return total;
}

export function digest(sessions, { from, to = from, author, withGit = true, maxPrompts = 6, project } = {}) {
  const [start] = dayRange(from);
  const [, end] = dayRange(to);
  const byProject = new Map();
  for (const s of sessions) {
    if (project && !basename(s.cwd).toLowerCase().includes(project.toLowerCase())) continue;
    const events = s.events.filter((e) => e.t >= start && e.t < end);
    if (!events.length) continue;
    const name = basename(s.cwd);
    const p = byProject.get(s.cwd) || { name, cwd: s.cwd, sessions: 0, times: [], prompts: [], files: new Set(), shell: new Set(), tokens: 0, titles: [] };
    p.sessions++;
    if (s.title) p.titles.push(s.title);
    for (const e of events) {
      p.times.push(e.t);
      if (e.prompt) p.prompts.push({ t: e.t, text: e.prompt });
      e.files.forEach((f) => p.files.add(f));
      e.shell.forEach((f) => p.shell.add(f));
      if (e.tokens) p.tokens += e.tokens.input + e.tokens.output;
    }
    byProject.set(s.cwd, p);
  }
  const projects = [...byProject.values()].map((p) => {
    p.times.sort((a, b) => a - b);
    p.prompts.sort((a, b) => a.t - b.t);
    return {
      name: p.name,
      cwd: p.cwd,
      sessions: p.sessions,
      titles: [...new Set(p.titles.map(redact))],
      firstAt: p.times[0],
      lastAt: p.times.at(-1),
      activeMinutes: Math.round(activeMs(p.times) / 60000),
      requests: p.prompts.slice(0, maxPrompts).map((q) => redact(q.text.replace(/\s+/g, ' ')).slice(0, 160)),
      requestCount: p.prompts.length,
      tokens: p.tokens,
      filesChanged: p.files.size,
      shellFiles: [...p.shell].filter((f) => !p.files.has(f)).length,
      commits: withGit ? commits(p.cwd, start, end, author).map((c) => ({ ...c, subject: redact(c.subject) })) : [],
    };
  }).sort((a, b) => b.activeMinutes - a.activeMinutes);
  return { from, to, projects, totalMinutes: projects.reduce((n, p) => n + p.activeMinutes, 0) };
}
