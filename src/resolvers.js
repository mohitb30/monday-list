// Backend for the Jira page. The page shows the same ranked list the MCP tool returns.
import Resolver from '@forge/resolver';
import { loadIssues, listProjects } from './jira';
import { mondayList, teamLoad } from './rank';

const resolver = new Resolver();

resolver.define('getProjects', async () => listProjects({ asUser: true }));

resolver.define('getList', async ({ payload }) => {
  const projectKey = payload && payload.projectKey ? payload.projectKey : undefined;
  const issues = await loadIssues({ projectKey, asUser: true });
  return { list: mondayList(issues, new Date(), { limit: 15 }), load: teamLoad(issues) };
});

export const handler = resolver.getDefinitions();
