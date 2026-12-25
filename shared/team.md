# Team

[CONTEXT.md](../CONTEXT.md) says who owns each stage. This file says how the roles work together. Each role's skills and limits are in its own file in `.claude/agents/`.

## Who is needed when

| Role | When |
|---|---|
| `product-manager`, `ux-designer`, `frontend-engineer`, `qa-engineer` | Every feature |
| `solution-architect` | New data, a new service, or the first release |
| `security-reviewer` | Reviews 03 and 05. Never builds |
| `release-manager` | Any build that leaves this computer |
| `backend-engineer` | Only once 03 chooses a server |
| `data-engineer` | Only once there is a database, or usage to measure |

## How a stage runs

1. The main conversation is the coordinator. It gives the owner the slug and the path to the stage's `CONTEXT.md`.
2. Roles cannot talk to the user. At a checkpoint, the role stops and returns its options. The coordinator asks the user, then sends the answer back to the same role.
3. The role writes the stage output and returns a short summary: what it decided, what is uncertain, what needs the user.
4. Where a contract asks for `security-reviewer`, the coordinator calls it and passes the findings to the stage owner.
5. The coordinator shows the user. The next stage waits for approval.

## Rules for every role

- Write only your own stage's output, plus the code your role owns. If another role's file is wrong, say so and send it back.
- Never report something as tested, checked or approved unless it was.
- Two roles may work at once only if they touch different files. For app and server, agree the requests in 03 first.
- Run one role at a time by default. Each role starts fresh and rereads its files, so more roles means more usage.

## Skills to add when needed

Not installed. Each needs the user's approval first.

| Skill | For | Add when |
|---|---|---|
| `supabase`, `supabase-postgres-best-practices` from supabase/agent-skills (MIT) | Backend, data | 03 chooses Supabase, or Postgres for the second one |
| `metadata-optimization`, `keyword-research`, `screenshot-optimization`, `app-rejection-recovery` from appeeky/aso-skills (MIT, made by a company selling a related service) | Release | Preparing the first store listing |
