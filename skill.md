---
name: monday-list
description: Plan the week in Jira. Use when someone asks what to work on first, what is blocking a ticket, or who is overloaded, and the Monday List MCP tools are connected.
---

# Monday List

Monday List is a Forge app for Jira. It exposes three read-only tools through the Atlassian MCP server
(`rovo:mcp`). The ranking happens in the app's code, so your job is to pick the tool, pass the right key
and relay the answer in the order you get it.

## Tools

| Tool | Input | Use it for |
|---|---|---|
| `get-monday-list` | `projectKey` (optional), `limit` 1-20 (default 7) | "What should we do first?", weekly planning, stand-up prep |
| `explain-blockers` | `issueKey` (required, like `OPS-5`) | "Why is OPS-5 stuck?", "What do we unblock first for this ticket?" |
| `get-team-load` | `projectKey` (optional) | "Who is overloaded?", "Who has overdue work?" |

## Rules

1. **Keep the order.** `get-monday-list` returns items already ranked: root blockers first (by how much
   open work they hold up), then overdue, unowned high-priority, stale in-progress and due-soon issues.
   Do not re-sort, merge or drop items. Summarise each line if you must shorten, but keep the numbering.
2. **Ask for the project only if you cannot infer it.** If the user names an issue (`OPS-12`), its
   project is `OPS`. Leave `projectKey` empty to cover every project the app can see.
3. **For a stuck ticket, call `explain-blockers`**, then name the issues on its last line ("Start with
   ..."): those are the ones nothing else blocks, so working on them actually moves the ticket.
4. **Combine tools when asked to plan.** For "plan my team's week": call `get-monday-list`, then
   `get-team-load`, and suggest an owner for each unassigned blocker from the person with the least
   overdue work. Say that the owner is a suggestion.
5. **The tools only read.** To change an issue (assign, transition, comment), use the standard Atlassian
   MCP tools such as `editJiraIssue`, and only after the user confirms.

## Example

> **User:** What should the ops team do first on Monday?
>
> Call `get-monday-list` with `{"projectKey": "OPS"}` and reply with the list as returned, for example:
> "1. Unblock OPS-2: it holds up 5 open issues ... Next step: give OPS-2 an owner today."
