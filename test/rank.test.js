import test from 'node:test';
import assert from 'node:assert';
import { mondayList, blockerChain, teamLoad, listAsText } from '../src/rank.js';

const now = new Date('2026-12-14T08:00:00Z');
const base = { statusCategory: 'new', status: 'To Do', priority: 'Medium', assignee: 'Ana', duedate: null,
  updated: '2026-12-13T10:00:00Z', created: '2026-12-01T10:00:00Z', issuetype: 'Task', blockedBy: [], blocks: [] };
const I = (o) => ({ ...base, ...o });
const issues = [
  I({ key: 'OPS-1', summary: 'Supplier contract', status: 'In Progress', statusCategory: 'indeterminate', blocks: ['OPS-2'], blockedBy: ['OPS-9'] }),
  I({ key: 'OPS-2', summary: 'Ship holiday baskets', blockedBy: ['OPS-1'], blocks: ['OPS-3', 'OPS-4'] }),
  I({ key: 'OPS-3', summary: 'Store A delivery', blockedBy: ['OPS-2'] }),
  I({ key: 'OPS-4', summary: 'Store B delivery', blockedBy: ['OPS-2'] }),
  I({ key: 'OPS-9', summary: 'Legal review', assignee: null, priority: 'High', blocks: ['OPS-1'] }),
  I({ key: 'OPS-5', summary: 'Update price list', duedate: '2026-12-09', priority: 'High' }),
  I({ key: 'OPS-6', summary: 'Fix scanner', priority: 'Highest', assignee: null }),
  I({ key: 'OPS-7', summary: 'Inventory count', status: 'In Progress', statusCategory: 'indeterminate', updated: '2026-12-01T10:00:00Z' }),
  I({ key: 'OPS-8', summary: 'Plan January', duedate: '2026-12-17' }),
  I({ key: 'OPS-10', summary: 'Done thing', statusCategory: 'done', status: 'Done', blocks: ['OPS-3'] }),
];

test('the issue that holds up the most work comes first', () => {
  const l = mondayList(issues, now);
  assert.equal(l.items[0].key, 'OPS-9');
  assert.match(l.items[0].title, /holds up 4 open issues/);
  // OPS-1 and OPS-2 are blockers too, but they wait on OPS-9, so only OPS-9 is listed as one to unblock.
  assert.equal(l.items.filter((i) => i.kind === 'blocker').length, 1);
});

test('every kind shows up, each issue once', () => {
  const l = mondayList(issues, now, { limit: 20 });
  const keys = l.items.map((i) => i.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const k of ['overdue', 'unowned', 'stale', 'due-soon']) assert.ok(l.items.some((i) => i.kind === k), k);
  assert.ok(!keys.includes('OPS-10'));
});

test('blocker chain finds the root', () => {
  const { chain, roots } = blockerChain('OPS-3', issues);
  assert.deepEqual(chain.map((c) => c.key), ['OPS-2', 'OPS-1', 'OPS-9']);
  assert.deepEqual(roots.map((r) => r.key), ['OPS-9']);
});

test('team load counts per person', () => {
  const rows = teamLoad(issues, now);
  const ana = rows.find((r) => r.assignee === 'Ana');
  assert.equal(ana.overdue, 1);
  assert.ok(rows.find((r) => r.assignee === 'Unassigned'));
});

test('text output keeps the order', () => {
  const t = listAsText(mondayList(issues, now, { limit: 3 }), 'OPS');
  assert.match(t, /^Monday list for OPS/);
  assert.match(t, /\n1\. Unblock OPS-9/);
});
