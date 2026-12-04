<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- No login, by the owner's explicit choice. Tables have no anon/authenticated access; all reads/writes go through validated server functions in src/lib/sheet.functions.ts (service role).
- Passwords are stored in plain text in accounts.password, visible and copyable per cell, by the owner's explicit choice (single user).
- Exports and bulk copies include only number, name, username, email (src/lib/sheet.ts) — never credentials.
- Initial 14 models are seeded once for the whole sheet via ensure_initial_models() guarded by owner_bootstrap.
- Manual per-account flags (connection, running) are booleans on each account and use the existing debounced save queue, so they persist and retry alongside cell edits.
- Sheet load is a POST server fn with Cache-Control: no-store — a cached GET showed stale checkbox states after reload.
- Patch schemas use plain .optional() booleans, never .default(): zod v4 applies defaults inside optional, which reset untouched flags.
