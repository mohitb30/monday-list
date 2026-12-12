// Ranking for the Monday list. Pure functions over plain issue objects, so the same order comes out
// whether a person opens the Jira page or an AI agent calls the MCP tool, and it can be tested offline.
//
// An issue here is: { key, summary, status, statusCategory, priority, assignee, duedate, updated,
//                     created, issuetype, blockedBy: [keys], blocks: [keys] }

const DAY = 86400000;
const PRIORITY_WEIGHT = { Highest: 5, High: 4, Medium: 2, Low: 1, Lowest: 0 };

export function daysBetween(a, b) {
  return Math.floor((a - b) / DAY);
}

// Whole calendar days from date string `iso` (YYYY-MM-DD) to the calendar day of `now` (UTC).
function calendarDays(now, iso) {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round((today - Date.UTC(y, m - 1, d)) / DAY);
}

function isOpen(issue) {
  return issue.statusCategory !== 'done';
}

// Every open issue that something else waits for, with how many open issues it holds up
// (directly and through chains), so the one that unblocks the most work comes first.
export function blockerImpact(issues) {
  const byKey = new Map(issues.map((i) => [i.key, i]));
  const impact = new Map();
  for (const i of issues) {
    if (!isOpen(i)) continue;
    const seen = new Set();
    const stack = [...(i.blocks || [])];
    while (stack.length) {
      const k = stack.pop();
      if (seen.has(k)) continue;
      const target = byKey.get(k);
      if (target && !isOpen(target)) continue;
      seen.add(k);
      if (target) stack.push(...(target.blocks || []));
    }
    if (seen.size) impact.set(i.key, [...seen]);
  }
  return impact;
}

// Follow "is blocked by" links from an issue down to the open issues nothing else blocks.
export function blockerChain(issueKey, issues) {
  const byKey = new Map(issues.map((i) => [i.key, i]));
  const chain = [];
  const seen = new Set();
  let frontier = [issueKey];
  let depth = 0;
  while (frontier.length && depth < 10) {
    const next = [];
    for (const k of frontier) {
      const i = byKey.get(k);
      if (!i) continue;
      for (const b of i.blockedBy || []) {
        const bi = byKey.get(b);
        if (seen.has(b) || (bi && !isOpen(bi))) continue;
        seen.add(b);
        chain.push({ key: b, depth: depth + 1, blocks: k, issue: bi || null });
        next.push(b);
      }
    }
    frontier = next;
    depth += 1;
  }
  const roots = chain.filter((c) => {
    const i = c.issue;
    return !i || !(i.blockedBy || []).some((b) => {
      const bi = byKey.get(b);
      return bi && isOpen(bi);
    });
  });
  return { chain, roots };
}

// The ranked list. Each item says what to do, about which issue, and why, in that order of urgency:
// 1. unblock the issue that holds up the most open work
// 2. overdue issues, oldest first, high priority before low
// 3. high-priority issues nobody owns
// 4. in-progress issues nobody has touched for a week
// 5. due in the next 7 days and not started
export function mondayList(issues, now = new Date(), { limit = 10, staleDays = 7 } = {}) {
  const open = issues.filter(isOpen);
  const items = [];
  const used = new Set();
  const add = (item) => {
    if (used.has(item.key)) return;
    used.add(item.key);
    items.push(item);
  };

  const impact = blockerImpact(issues);
  const openKeys = new Set(open.map((x) => x.key));
  // Only issues that nothing open blocks: those are the ones someone can act on today.
  // An issue in the middle of a chain moves once its own blocker does.
  [...impact.entries()]
    .filter(([key]) => {
      const i = open.find((x) => x.key === key);
      return i && !(i.blockedBy || []).some((b) => openKeys.has(b));
    })
    .sort((a, b) => b[1].length - a[1].length)
    .forEach(([key, held]) => {
      const i = open.find((x) => x.key === key);
      if (!i) return;
      add({
        rank: 0, kind: 'blocker', key,
        title: `Unblock ${key}: it holds up ${held.length} open issue${held.length > 1 ? 's' : ''}`,
        why: `${i.summary} (${i.status}${i.assignee ? ', ' + i.assignee : ', unassigned'}) blocks ${held.slice(0, 5).join(', ')}${held.length > 5 ? ', ...' : ''}.`,
        action: i.assignee ? `Ask ${i.assignee} what ${key} needs to move.` : `Give ${key} an owner today.`,
        score: 100 + held.length * 10 + (PRIORITY_WEIGHT[i.priority] || 0),
      });
    });

  open
    .filter((i) => i.duedate && calendarDays(now, i.duedate) > 0)
    .map((i) => ({ i, late: calendarDays(now, i.duedate) }))
    .sort((a, b) => (PRIORITY_WEIGHT[b.i.priority] || 0) - (PRIORITY_WEIGHT[a.i.priority] || 0) || b.late - a.late)
    .forEach(({ i, late }) => add({
      rank: 0, kind: 'overdue', key: i.key,
      title: `${i.key} is ${late} day${late === 1 ? '' : 's'} overdue`,
      why: `${i.summary} (${i.priority}, ${i.status}${i.assignee ? ', ' + i.assignee : ', unassigned'}) was due ${i.duedate}.`,
      action: i.assignee ? `Agree a new date with ${i.assignee}, or cut scope.` : `Find an owner for ${i.key} and set a realistic date.`,
      score: 80 + Math.min(late, 30) + (PRIORITY_WEIGHT[i.priority] || 0) * 2,
    }));

  open
    .filter((i) => !i.assignee && (PRIORITY_WEIGHT[i.priority] || 0) >= 4)
    .forEach((i) => add({
      rank: 0, kind: 'unowned', key: i.key,
      title: `${i.key} is ${i.priority} priority and has no owner`,
      why: `${i.summary} (${i.status}), created ${i.created.slice(0, 10)}.`,
      action: `Assign ${i.key} in stand-up.`,
      score: 60 + (PRIORITY_WEIGHT[i.priority] || 0) * 2,
    }));

  open
    .filter((i) => i.statusCategory === 'indeterminate' && daysBetween(now, new Date(i.updated)) >= staleDays)
    .map((i) => ({ i, idle: daysBetween(now, new Date(i.updated)) }))
    .sort((a, b) => b.idle - a.idle)
    .forEach(({ i, idle }) => add({
      rank: 0, kind: 'stale', key: i.key,
      title: `${i.key} has been in progress with no update for ${idle} days`,
      why: `${i.summary} (${i.status}${i.assignee ? ', ' + i.assignee : ''}).`,
      action: i.assignee ? `Check with ${i.assignee}: still on it, or blocked?` : `Move ${i.key} back to the backlog or give it an owner.`,
      score: 40 + Math.min(idle, 30),
    }));

  open
    .filter((i) => i.statusCategory === 'new' && i.duedate)
    .map((i) => ({ i, left: -calendarDays(now, i.duedate) }))
    .filter(({ left }) => left >= 0 && left <= 7)
    .sort((a, b) => a.left - b.left)
    .forEach(({ i, left }) => add({
      rank: 0, kind: 'due-soon', key: i.key,
      title: `${i.key} is due in ${left} day${left === 1 ? '' : 's'} and not started`,
      why: `${i.summary} (${i.priority}${i.assignee ? ', ' + i.assignee : ', unassigned'}), due ${i.duedate}.`,
      action: `Start ${i.key} this week or move its date now.`,
      score: 20 + (7 - left),
    }));

  items.sort((a, b) => b.score - a.score);
  items.forEach((it, n) => { it.rank = n + 1; delete it.score; });
  return {
    generatedAt: now.toISOString(),
    openIssues: open.length,
    items: items.slice(0, limit),
    more: Math.max(0, items.length - limit),
  };
}

// Open work per person, for "who is overloaded?" questions.
export function teamLoad(issues, now = new Date()) {
  const rows = new Map();
  for (const i of issues.filter(isOpen)) {
    const who = i.assignee || 'Unassigned';
    const r = rows.get(who) || { assignee: who, open: 0, inProgress: 0, overdue: 0, highPriority: 0, blocking: 0 };
    r.open += 1;
    if (i.statusCategory === 'indeterminate') r.inProgress += 1;
    if (i.duedate && calendarDays(now, i.duedate) > 0) r.overdue += 1;
    if ((PRIORITY_WEIGHT[i.priority] || 0) >= 4) r.highPriority += 1;
    if ((i.blocks || []).length) r.blocking += 1;
    rows.set(who, r);
  }
  return [...rows.values()].sort((a, b) => b.overdue - a.overdue || b.open - a.open);
}

// Plain text for agents: short, ordered, one line per to-do, so a model can relay it as-is.
export function listAsText(list, projectLabel) {
  if (!list.items.length) return `Nothing urgent in ${projectLabel}: no blockers, nothing overdue, nothing stale.`;
  const lines = list.items.map((it) => `${it.rank}. ${it.title}. ${it.why} Next step: ${it.action}`);
  const more = list.more ? `\n(${list.more} more items not shown.)` : '';
  return `Monday list for ${projectLabel} (${list.openIssues} open issues), most urgent first. Keep this order:\n${lines.join('\n')}${more}`;
}
