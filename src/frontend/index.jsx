import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Heading, Inline, Lozenge, Select, Spinner, Stack, Text, DynamicTable, SectionMessage, Link, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const KIND = {
  blocker: { label: 'Blocker', appearance: 'removed' },
  overdue: { label: 'Overdue', appearance: 'moved' },
  unowned: { label: 'No owner', appearance: 'new' },
  stale: { label: 'Stale', appearance: 'default' },
  'due-soon': { label: 'Due soon', appearance: 'inprogress' },
};

const pickerStyle = xcss({ maxWidth: '360px' });
const cardStyle = xcss({ borderColor: 'color.border', borderWidth: 'border.width', borderStyle: 'solid', borderRadius: 'border.radius' });

const App = () => {
  const [projects, setProjects] = useState([]);
  const [project, setProject] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => { invoke('getProjects').then(setProjects).catch(() => setProjects([])); }, []);

  useEffect(() => {
    setLoading(true);
    setError(null);
    invoke('getList', { projectKey: project ? project.value : undefined })
      .then((d) => { setData(d); setLoading(false); })
      .catch((e) => { setError(String(e.message || e)); setLoading(false); });
  }, [project]);

  const options = [{ label: 'All projects', value: '' }, ...projects.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))];

  return (
    <Stack space="space.200">
      <Text>What to do first this week, ranked by urgency: blockers that hold up the most work, then overdue, unowned, stale and due-soon issues. The same list is available to Rovo agents and MCP clients as a tool.</Text>
      <Box xcss={pickerStyle}>
        <Select inputId="project" placeholder="All projects" options={options} onChange={(o) => setProject(o && o.value ? o : null)} />
      </Box>
      {loading && <Spinner label="Reading issues" />}
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {!loading && data && (
        <Stack space="space.200">
          {data.list.items.length === 0 && (
            <SectionMessage appearance="success"><Text>Nothing urgent: no blockers, nothing overdue, nothing stale.</Text></SectionMessage>
          )}
          {data.list.items.map((it) => (
            <Box key={it.key} padding="space.150" xcss={cardStyle}>
              <Stack space="space.050">
                <Inline space="space.100" alignBlock="center">
                  <Heading as="h4">{it.rank}. {it.title}</Heading>
                  <Lozenge appearance={KIND[it.kind].appearance}>{KIND[it.kind].label}</Lozenge>
                </Inline>
                <Text>{it.why}</Text>
                <Text><Link href={`/browse/${it.key}`}>{it.key}</Link> · Next step: {it.action}</Text>
              </Stack>
            </Box>
          ))}
          {data.list.more > 0 && <Text>{data.list.more} more items not shown.</Text>}
          <Heading as="h3">Open work per person</Heading>
          <DynamicTable
            head={{ cells: ['Person', 'Open', 'In progress', 'Overdue', 'High priority', 'Blocking'].map((c) => ({ key: c, content: c })) }}
            rows={data.load.map((r) => ({
              key: r.assignee,
              cells: [r.assignee, r.open, r.inProgress, r.overdue, r.highPriority, r.blocking].map((v, n) => ({ key: String(n), content: String(v) })),
            }))}
          />
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
