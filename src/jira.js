// Reads open issues from Jira and turns them into the plain objects rank.js expects.
import api, { route } from '@forge/api';

const FIELDS = ['summary', 'status', 'priority', 'assignee', 'duedate', 'updated', 'created', 'issuetype', 'issuelinks'];

function toIssue(raw) {
  const f = raw.fields || {};
  const blockedBy = [];
  const blocks = [];
  for (const l of f.issuelinks || []) {
    const name = (l.type && l.type.name || '').toLowerCase();
    if (name !== 'blocks') continue;
    // On issue A, a link with outwardIssue B means "A blocks B"; inwardIssue B means "B blocks A".
    if (l.inwardIssue) blockedBy.push(l.inwardIssue.key);
    if (l.outwardIssue) blocks.push(l.outwardIssue.key);
  }
  return {
    key: raw.key,
    summary: f.summary || '',
    status: f.status ? f.status.name : '',
    statusCategory: f.status && f.status.statusCategory ? f.status.statusCategory.key : 'new',
    priority: f.priority ? f.priority.name : 'Medium',
    assignee: f.assignee ? f.assignee.displayName : null,
    duedate: f.duedate || null,
    updated: f.updated || f.created,
    created: f.created || '',
    issuetype: f.issuetype ? f.issuetype.name : '',
    blockedBy,
    blocks,
  };
}

// Open issues of one project (or every project the caller can see), plus recently finished ones so links
// to done issues can be told apart from links to issues outside the result. Capped at 500 issues.
export async function loadIssues({ projectKey, asUser = false } = {}) {
  const scope = projectKey ? `project = "${projectKey.replace(/"/g, '')}" AND ` : '';
  const jql = `${scope}(statusCategory != Done OR resolved >= -14d) ORDER BY updated DESC`;
  const requester = asUser ? api.asUser() : api.asApp();
  const issues = [];
  let nextPageToken;
  do {
    const res = await requester.requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ jql, fields: FIELDS, maxResults: 100, ...(nextPageToken ? { nextPageToken } : {}) }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Jira search failed (${res.status}): ${text.slice(0, 200)}`);
    }
    const body = await res.json();
    issues.push(...(body.issues || []).map(toIssue));
    nextPageToken = body.nextPageToken;
  } while (nextPageToken && issues.length < 500);
  return issues;
}

export async function listProjects({ asUser = false } = {}) {
  const requester = asUser ? api.asUser() : api.asApp();
  const res = await requester.requestJira(route`/rest/api/3/project/search?maxResults=50&orderBy=name`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return [];
  const body = await res.json();
  return (body.values || []).map((p) => ({ key: p.key, name: p.name }));
}
