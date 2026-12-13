# Monday List for Jira

**What to do first this week, ranked by urgency, for people and for AI agents.**

Monday List reads a Jira project and returns a short, ordered to-do list:

1. **Blockers** that hold up the most open work (it follows "is blocked by" chains, not just direct links)
2. **Overdue** issues, high priority first
3. **High-priority issues with no owner**
4. **Stale** issues: in progress, untouched for a week
5. **Due in the next 7 days** and not started

Each item says what to do, about which issue, and why ("Unblock OPS-9: it holds up 4 open issues ... Next step: give OPS-9 an owner today").

**Demo video (under 2 minutes):** https://youtu.be/nqXlk4zXSmM

![get-monday-list output on a live Jira project](docs/monday-list-tool.jpg)

It ships two ways from one Forge app:

- **A Jira page** (Apps > Monday List) with the ranked list and open work per person.
- **Three MCP tools** through the Forge `rovo:mcp` module, for Rovo agents and MCP-compatible AI clients:
  - `get-monday-list` (project key, optional limit)
  - `explain-blockers` (issue key: follows the chain down to the issue to start with)
  - `get-team-load` (open, overdue, high-priority and blocking issues per person)

## Agent skill

[`skill.md`](skill.md) is an open-source skill file for third-party agents (Claude, Cursor and others). It tells the agent when to call each tool, to keep the ranked order, and how to combine the tools to plan a week.

## Why the ranking is in code

When an agent gets raw issues and is asked "what's most urgent?", it ranks by whatever the user mentioned last, misses blocker chains and changes its mind between runs. Monday List does the ranking deterministically in `src/rank.js` and hands the agent an ordered list with the instruction to keep the order. The model does what it is good at (choosing the tool, phrasing the answer) and the order of the list stays correct and testable.

## Install

Use the installation link on the Devpost page, or deploy it yourself:

```bash
npm install
forge register          # first time only
forge deploy
forge install --product jira --site <your-site>.atlassian.net
```

To use the tools in Rovo: Ask Rovo > Create agent > Tools > add **Monday List**. For third-party MCP clients, an admin enables the tools under Atlassian Administration > Apps > Sites > Connected apps.

## Tests

```bash
npm test
```

## Privacy

Read-only (`read:jira-work`, `read:jira-user`). Nothing is stored; nothing leaves Atlassian. No Forge LLM calls.

## License

MIT, Mohit Babel.
