// Forge actions exposed as MCP tools through the rovo:mcp module. Each returns short plain text that an
// agent can relay as-is. The ranking happens here, in code, not in the model: the agent's job is to call
// the tool and keep the order.
import { loadIssues } from './jira';
import { mondayList, listAsText, blockerChain, teamLoad } from './rank';

function projectOf(payload) {
  const p = payload && (payload.projectKey || (payload.context && payload.context.jira && payload.context.jira.projectKey));
  return p ? String(p).trim().toUpperCase() : undefined;
}

export async function getMondayList(payload) {
  const projectKey = projectOf(payload);
  try {
    const issues = await loadIssues({ projectKey });
    const limit = Math.min(Math.max(parseInt(payload && payload.limit, 10) || 7, 1), 20);
    return listAsText(mondayList(issues, new Date(), { limit }), projectKey || 'all projects');
  } catch (e) {
    return `Could not build the Monday list: ${e.message}`;
  }
}

export async function explainBlockers(payload) {
  const key = String((payload && payload.issueKey) || '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]+-\d+$/.test(key)) return 'Give an issue key like PROJ-123.';
  try {
    const issues = await loadIssues({ projectKey: key.split('-')[0] });
    const target = issues.find((i) => i.key === key);
    if (!target) return `${key} is not an open or recently finished issue I can see.`;
    const { chain, roots } = blockerChain(key, issues);
    if (!chain.length) return `${key} (${target.summary}) is not blocked by any open issue.`;
    const lines = chain.map((c) => {
      const i = c.issue;
      const who = i ? (i.assignee || 'unassigned') : 'in another project';
      return `${'  '.repeat(c.depth - 1)}- ${c.key} blocks ${c.blocks}${i ? `: ${i.summary} (${i.status}, ${who})` : ''}`;
    });
    const fix = roots.map((r) => r.key).join(', ');
    return `${key} (${target.summary}) waits on ${chain.length} open issue${chain.length > 1 ? 's' : ''}:\n${lines.join('\n')}\nStart with ${fix}: nothing else blocks ${roots.length > 1 ? 'them' : 'it'}.`;
  } catch (e) {
    return `Could not follow the blockers of ${key}: ${e.message}`;
  }
}

export async function getTeamLoad(payload) {
  const projectKey = projectOf(payload);
  try {
    const rows = teamLoad(await loadIssues({ projectKey }));
    if (!rows.length) return `No open issues in ${projectKey || 'any project'}.`;
    const lines = rows.slice(0, 15).map((r) =>
      `- ${r.assignee}: ${r.open} open (${r.inProgress} in progress), ${r.overdue} overdue, ${r.highPriority} high priority, blocking ${r.blocking}`);
    return `Open work per person in ${projectKey || 'all projects'}, most overdue first:\n${lines.join('\n')}`;
  } catch (e) {
    return `Could not read the team's work: ${e.message}`;
  }
}
