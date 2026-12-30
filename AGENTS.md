<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project security notes

- The web app is local-first: it has no backend or account system, and student records are stored in browser `localStorage`. Treat stored data as readable by any script executing on the app origin.
- Never route IRAS credentials, cookies, or tokens through the web app or a server. The optional unofficial Bridge extension handles the user's own credentials in memory for local direct sync to IRAS only. Written IUB permission has not been received; see `IRAS_BRIDGE.md`.
- Keep imported-data parsing and extension message handling bounded and whitelist-based. Do not add a permissive CSP without first accounting for the fixed inline theme bootstrap and Next.js runtime requirements.
