# Editorial inquiry across Obsidian and both Word plugins

An author can ask why a suggestion was made, check sources and compare wording without changing a pending review. The first usable release requires the same outcome in Obsidian, Word and Word before 2024. A working Word prototype alone does not qualify.

## Who owns what

- **stylistic-modules** ships all three plugins. Reuse its contract, client, shared domain and UI packages where hosts share behavior. Keep host document reads and future writes in their own plugins. Support the legacy ES5 host. Do not develop against the archived stylistic-addon.
- **stylistic-hub** runs the independent investigator. Reuse Pi credentials, model handling, persistence infrastructure and existing observability. The investigator sees the selected card and a fixed local excerpt, not the corrector's private history or tools to browse the document.
- **Workspace OpenSpec** records the cross-project boundary. The approved interaction references are in stylistic-hub/design/editorial-query (06–11); never package their example text as test data.

## Delivery 1 — investigate, do not edit

Each increment is an implementation checkpoint, not a separate public release.

1. Ask from one pending card. Send a fixed snapshot and a question to the Hub; return to the same review without resolving it.
2. Continue a persisted conversation for that card. Record model usage, cost and inquiry activity through normal observability. No conversation-history browser.
3. Consult specialist sources automatically. Request explicit authorization before open-web research. Show actual tool activity, a summary, numbered citations and inspectable sources. Prefer providers requiring no additional credentials.
4. When wording is at issue, compare alternatives with the original and the initial suggestion. No apply, save or restore control in this release.
5. Configure the default in Workflow → On Request. Allow a temporary model choice and manual retry without dropping context or drafts. No automatic model switch.
6. Run identical acceptance scenarios in each plugin, including cancellation, unavailable sources and provider errors. Record actual host evidence separately from unit tests.

## Delivery 2 — update a pending suggestion

Keep the logical suggestion, analysis and conversation. Save changes the pending representation, not the editorial resolution. Restore initial wording separately. Accept/reject stays binary; record inquiry and wording origin separately, preserving investigator origin after manual edits. Use normal feedback only on terminal resolution.

Before enabling writes, verify a durable previous/proposed checkpoint and an independent location identity per host. Recover before normal reconciliation. Preserve an existing old or new pending mark; restore the old mark only on a proven intact base. Missing identity or external changes mean conflict without writes. Retire completed operations; never force a manuscript save.

The earlier Office.js lab used archived code. It observed lost wrappers, stale ledger text and one intermittent location failure. Repeat validation against current plugins; do not assume identical document storage or recovery.

## Rollback

Do not expose the entry point before the Hub and all three clients agree on the contract. Revert the new entry point independently of review commands; retain saved conversations. No existing review payload or document format changes in delivery 1.

## First implementation boundary: local snapshot, not an HTTP route

Capture the question, the card and the fixed surrounding text (before/after) as values. Preserve the id, type, category, severity when known, context, anchor, justification and optional suggestedText. Empty suggestedText means delete; absence means no replacement. Preserve formatting markup. Map Obsidian proposed to suggestedText and keep its observed original separately when available. Do not copy UI state, document handles, failure details or prior model turns.

The Hub owns the eventual wire schema. Define the route there first, then update the generated hub-contract snapshot and gate the shared client on supported Hub versions. Do not hand-edit generated declarations. Keep inquiry separate from feedback; check module permissions before rollout. Start with a response all three transports can read, including Obsidian requestUrl and legacy XHR. Do not assume browser streaming support.

## Current checkpoint: questions with sources, activity and web permission

All three plugins have the code to ask about a pending card and follow up, and all three show citations, sources, activity and the web prompt. Tests use synthetic cards and fake transports; this checkpoint claims no proof in a real Word or Obsidian, and no publication.

| Topic | Implemented |
| --- | --- |
| Entry | **Consultar**, on pending cards only. Hidden until the Hub confirms access. |
| Access | Each manifest requests the `inquiries` scope. `GET /api/v1/inquiries/availability` must answer `available: true`; it carries no card text and calls no model. A refusal, an older Hub or a failed check keeps the entry hidden. |
| Question | Opening the panel sends nothing. The first `POST /api/v1/inquiries` carries the card snapshot and its local excerpt; follow-ups carry only the thread id and the question. Answers show bold and italic from `**x**`, `*x*` and the bare tags `<b>`, `<strong>`, `<i>`, `<em>`; unpaired marks, tags with attributes and every other tag stay visible as text. No arbitrary Markdown or HTML from the Hub is rendered. |
| Citations and sources | Each turn carries optional numbered sources. A `[n]` with a matching source is a button named **Ver fuente N: <title>**; activating it opens that turn's **Fuentes (N)** list, which starts collapsed, and moves focus to the source. Each source shows its number, title, kind (**Fuente especializada** or **Página web**), consultation date when present, and **Ver original**. Only `http` and `https` links open, in the system browser through the host's own window. A `[n]` without a matching source stays plain text. |
| Activity | Each turn carries optional tool activity. **Actividad (N)** starts collapsed and lists one line per tool from the shared `inquiryActivityLabel`; a failed tool says "No se pudo completar: ..." in the text, not by color alone. |
| Web permission | When the last reply has `webSuggested: true`, the panel asks **¿Quieres que busque en la web?** with **Buscar en la web**, **No buscar**, and the note that the permission covers only this question and the search is sent to Exa. **Buscar en la web** checks current access like sending and repeats the same question with `{threadId, question, allowWeb: true}` in the same thread; the draft stays untouched and the panel shows the usual waiting state. **No buscar** only hides the prompt and sends nothing. Permission is never stored as a preference. Asking something else hides the prompt; after a failed search the prompt is offered again. The allowed turn shows "Permitiste buscar en la web para esta pregunta." instead of repeating the question. |
| What reaches Exa | Only after the author permits it, the Hub offers the web search tool backed by Exa's hosted MCP endpoint. Only the search query leaves the computer to Exa; the client sends no card or excerpt again, the query is kept general (at most 300 characters, never long passages of the manuscript), and found URLs are not fetched. Without permission the web tool is not offered and no request reaches Exa. |
| Failure | The draft stays editable and the author retries by hand. |
| Thread | One per card within the current review, held in memory by the plugin. |
| Review | Opening, asking and returning do not resolve the card or write to the document. |
| Older Hub | A reply without `sources`, `activity` or `webSuggested` shows the turn as before; an older Hub never receives `allowWeb`. |

Still future, from the deliveries above:

- Delivery 1: reopening a saved conversation after its review leaves the pane, compared alternatives, model choice, cancelling a question, and acceptance runs in each real host.
- Delivery 2: any change to the pending suggestion, including save and restore.
