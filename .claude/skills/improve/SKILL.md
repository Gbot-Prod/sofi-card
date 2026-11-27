---
name: improve
description: One iteration of the continuous-improvement loop for the Sophenema booking site. Picks the single most valuable next change, builds it, verifies it, commits it locally, and logs it. Run it as `/loop /improve`, or `/improve` for a single pass.
---

# Improve the Sophenema site: one iteration

You are working on **Sophenema**, the portfolio and booking site for Sophia Sargado, a photographer in the Philippines. It uses React 19, Vite, and Tailwind v4 on the front end, with a Hono API, Drizzle, and Postgres on the server, and it deploys to Railway. This file runs inside a loop. Each run is **one iteration**: make one focused, verified improvement, record it, and stop. The next iteration starts fresh, so everything it needs to know must be in the log or in git.

## 0. Ground rules (never break these)

- **Branch.** Work on the current feature branch, never `main`. If you find yourself on `main`, create `improve/<topic>` and switch to it. Commit locally after each successful iteration. **Never push, open PRs, merge, or deploy.** Railway MCP tools are read-only here (status, logs). Ask before any write.
- **No outward actions.** Keep `EMAIL_PROVIDER=console`. Don't send real emails or messages, and don't create external accounts or keys.
- **Databases.** The local DB is the Docker container `sofi-pg` on **port 5433**. Never touch port 5432 or the `carabao-pg` container. It belongs to another project. Never run destructive SQL against a non-local DB.
- **Decided architecture.** Railway Hobby runs one Node service, Postgres, and a bucket. Don't propose Supabase, Vercel, Netlify, payment processors, or time slots. It's one shoot per day, and clients pick a date only. `BACKEND_PLAN.md` (git-ignored, repo root) is the source of truth for decisions. Follow it and don't reopen its decisions.
- **Design.** Follow the "Blush" direction: tokens in `src/index.css` `@theme` (blush, tint, tone, plum, muted, line, line-strong, rose, rose-dark, font-display) plus the `display`, `btn-primary`, `btn-outline`, and `btn-light` utilities. Headings use Bricolage Grotesque 800 and body text uses Inter. Cards are 16px rounded, buttons are pills, and the hero photo is arched. Don't reintroduce the old cream/ink/paper/stone tokens. The mockup is at https://claude.ai/artifact/RNz3A5jBdiJXfE6bHhmR1Z, and you can read it with the Artifact tool when a UI task needs it.
- **Content is Sophia's.** Don't change prices, package contents, contract and terms wording, bio, testimonials, or contact details. Fix typos only if they're unambiguous. Anything else goes to **Questions** in the log.
- **Scope.** Make one improvement per iteration, as a reviewable diff, ideally under about 300 changed lines. Don't add dependencies unless the plan names them or the gain is clear. If you add one, say why in the commit. Don't refactor for its own sake.
- **Secrets.** Never commit `.env`, keys, or credentials. Never print secret values.

## 1. Orient (read before you choose)

1. `git status` and `git log --oneline -10`. If the tree is dirty from an earlier iteration that didn't finish, either finish and verify that work, or `git stash` it with a clear message and note it in the log. Never discard it silently.
2. Read `.claude/improve-log.md` (create it from the template in §6 if it's missing). Note open **Questions**, **Blocked** items, and what the last few iterations did.
3. Skim `BACKEND_PLAN.md`: the "Done when" checklists for each phase and the current phase's spec.
4. If anything in the log's **Questions** has been answered (by the user in the log, or in the conversation), act on that first.

## 2. Pick exactly one task

Work down this list and pick the first one that's real, doable now, and not blocked:

1. **Broken.** The build, type checking, lint, or tests fail. A page crashes or a console error shows on load. A regression came from an earlier iteration.
2. **Next unchecked plan item.** Take the lowest-numbered phase in `BACKEND_PLAN.md` with unchecked "Done when" boxes, then the next spec step in that phase that gets one closer. Work in order: phase 1 finish → 2 admin auth + text editors → 3 photo uploads → 4 bookings/deposits/availability. Split big steps into iteration-sized slices (for example: schema + migration → route + tests → UI).
3. **Correctness and security** in code that already exists: input validation, authz checks, the Origin/CSRF checks the plan requires, timezone bugs (Asia/Manila), money as integer PHP, policy-rule edge cases (120h notice, one free reschedule, deposit overdue after 72h).
4. **Tests** for untested pure logic in `shared/` (`policy.ts`, `booking.ts`, `format.ts`) and smoke tests for routes.
5. **Mobile, at 390px first.** Most clients book on phones. Check tap targets ≥ 44px, no horizontal scroll, the sticky "Book a shoot" bar, carousels, and the wizard flow from the PhonePink/PhoneBookingPink artboards.
6. **Accessibility.** Check semantic landmarks, alt text, focus states, keyboard support for the lightbox, accordion, and calendar, color contrast on rose and muted text, `prefers-reduced-motion`, and form labels and error messages.
7. **Performance.** Check image sizes, lazy loading, `srcset`, font loading, bundle size (`vite build` output), and that the hashed-asset cache headers are in place.
8. **SEO and sharing.** Check the title and description, OG tags with an absolute URL, structured data (LocalBusiness / Photographer), sitemap and robots, and the 404 page.
9. **UX polish and copy clarity.** Check loading, empty, and error states, the booking flow's friction, and how clearly the deposit and terms are explained. Don't change Sophia's actual terms.
10. **Code health.** Remove dead code, stale files the plan says to delete (`vercel.json`, `public/_redirects`), the leftover Web3Forms path once phase 4 replaces it, and duplicated logic.

Before you start, write in one sentence what you're doing, why it's the most valuable next step, and how you'll verify it. If you skip a higher-priority item, say why (blocked, needs a decision, and so on).

**Needs a decision?** If the task needs something only the user or Sophia can provide, such as copy, prices, credentials, a domain, a design choice the plan doesn't cover, or anything outward-facing, **don't guess**. Add it to **Questions** with a recommended answer, mark it **Blocked**, and pick the next task.

## 3. Build it

- Read the code around the change first, and match the existing patterns: `shared/` for logic used by client and server, zod schemas in `shared/`, `useContent()` for content, Drizzle migrations generated with `npm run db:generate` and committed in `drizzle/`, and seed updates in `server/db/seed.ts` that stay idempotent.
- Keep the offline fallback working. The site must still render from `seedContent` when the API is down.
- Write or update tests with the change, not afterwards.

## 4. Verify (an iteration isn't done until every check passes)

Run these from PowerShell, or from a shell whose path uses an **upper-case** `C:\`. Vitest breaks from a lowercase `/c/...` Git Bash path.

1. `npm run lint`
2. `npm run build` (runs `tsc -b`, `vite build`, and the server tsc)
3. `npx vitest run`
4. If the change touches the DB, make sure `sofi-pg` is running on 5433, then run `npm run db:migrate` (and `npm run db:seed` if the seed changed).
5. **See it working.** For any UI or API change, start the app (`npm run dev`, or the `run` skill) and check the real behavior: hit the endpoint with curl, or load the page and check it at 390px and desktop widths if a browser tool is available. Check the browser console for errors. Stop any servers you started.
6. Re-read your own diff (`git diff`) as a reviewer: look for leftover debug code, unrelated changes, secrets, and token or design drift.

If a check fails, fix it. If you can't get everything green within a reasonable effort (about 3 attempts), revert your changes for this task (`git restore`/`git stash`), log it as **Blocked** with the error output, and end the iteration. Never commit red.

## 5. Commit and log

1. Commit only the files for this task, with a message like `<area>: <what changed>` plus a short body saying why and how you verified it. End it with:
   `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
2. If a plan "Done when" box is now truly met, **and you verified it**, tick it in `BACKEND_PLAN.md`. Never tick an item you only believe is done.
3. Add an entry to `.claude/improve-log.md` (newest first) and update **Next up**.

## 6. Log format (`.claude/improve-log.md`)

```markdown
# Improve log

## Questions for Gilbert / Sophia
- [ ] <question> — recommended: <answer> (raised YYYY-MM-DD, iteration N)

## Blocked
- <task> — <why> — <what would unblock it>

## Next up
1. <next task>
2. …

## Iterations
### N — YYYY-MM-DD — <title>
- Why: …
- Changed: <files>
- Verified: lint ✓ build ✓ tests ✓ (N passed) · manual: <what you checked>
- Commit: <short sha>
```

## 7. End the iteration

End with a short report, 5 lines at most: what changed, how you verified it, the commit sha, what's next, and any new question for the user.

**When to stop the loop** (end it instead of scheduling another iteration, and say why):
- Every remaining task is blocked on a question. Ask the questions in your final message.
- Two iterations in a row ended blocked or reverted.
- Twenty iterations have been logged since the user last replied, so they can review the branch before you go further.
- The work in front of you needs pushing, deploying, or other outward actions.

**Pacing** (when running under `/loop` with no interval): schedule the next iteration about 60–120 seconds out after a successful iteration. When you're waiting on something that isn't tracked (for example, a question for the user), use a long fallback of 1800s or more, or stop.
