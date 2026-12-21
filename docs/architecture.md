# SDK Explorer architecture

SDK Explorer is a normal independently packaged Toolbelt plugin. It demonstrates the
public SDK using declarative nodes rendered by Toolbelt's shared components. This
repository owns scenarios, state, migration, assets, payload and tests. Toolbelt owns
installation, process lifecycle, rendering and native surfaces.

## Source and package layout

| Path | Responsibility |
| --- | --- |
| `src/index.ts` | Entry point: runs the definition over the SDK transport |
| `src/plugin.ts` | SDK definition: declarations, startup/readiness, persistence, preparation, shutdown, per-instance hooks and event results |
| `src/declarations.ts` | Every action id and form with its effect (protocol 3) |
| `src/actions.ts` | The Actions screen: effects, forms, results, the events and instances panels, their fixture items, and the items' records, reverts (`actionsRevert`) and history node |
| `src/views.ts` | View declarations (from data), the Views screen and its fixture tasks |
| `src/lines.ts` | The Lines screen: the sample lines (`ui.lines`), their fixtures as rows, the buttons' events and the Review dialog |
| `src/ask.ts` | The Actions tab's Dialogs that ask card: the fixture project, the Delete project dialog per instance (subject list, choice cards, boxed card), its events and its approval summary with what was picked (`askPreview`) |
| `src/swipe.ts` | The Actions tab's Swipe actions card (`ui.row-swipe`): its fixtures, the row actions with their sides, what a swipe reveals and the events |
| `src/services.ts` | The Services screen (`services`): the echo service SDK Explorer provides, its calls to it and to services it can't use, what echo keeps per caller, and the change signals it sends and hears (`services.changes`) |
| `src/records.ts` | The Records screen (record facets): the `records` service and its fixtures, the moves between states, the linked item's link policy, `reconcile` and memory, and its timeline |
| `src/formats.ts` | The Formats screen (`preferences`, `ui.typed-values`): typed values in each place, the money and number fields, the preferences card and its formatted line |
| `src/bills.ts` | The Tables tab's Bills table (a folding column, group totals, 3–5 row stats, a stats-only row, an overdue row whose drawer has labelled section buttons and whose buttons it handles) and the Gallery's ledger card (a table in a card with no growing column) |
| `src/keyboard.ts` | The Forms tab's Dialogs and the keyboard card: the Edit payment and Label fixture dialogs, their per-instance drafts and events |
| `src/scenarios.ts` | Scenario trees, fixture state, event handling and exhaustive node map |
| `src/migrate.ts` | Retry-safe schema-1 data initialization |
| `toolbelt.json` | Stable identity, compatibility, capabilities, screens, assets and migration |
| `assets/badge.svg` | Declared packaged icon |
| `payload/example.txt` | Harmless opaque payload resolved through SDK path APIs |
| `scripts/build.ts` | Bundle plugin/migration code and copy package files |
| `scripts/package.ts` | ustar archive, checksum and source-bound release descriptor |
| `scripts/verify-package.ts` | Execute an extracted archive in an isolated environment |
| `test/` | Coverage, events, sorting, migration and capability fallback tests |

The public `@toolbelt/sdk` dependency is pinned in `package.json` and `bun.lock`.
There are no source-relative imports from Toolbelt. The build bundles the SDK into the
plugin's JavaScript; consumers install a ready-to-run package without dependency resolution.

The archive root contains `toolbelt.json`, `index.js`, `migrate.js`, `NOTICE`, `assets/`
and `payload/`. `toolbelt-release.json` identifies the exact source commit, target archive,
size and SHA-256. Target compatibility is declared as `portable`: plain JavaScript, no macOS dependency. Toolbelt validates
metadata and bytes, then starts code only after execution approval. Plugin code has the
user's privileges; process/profile isolation is not a security sandbox.

## Runtime and data

The SDK performs the protocol 3 handshake, sending the declarations (views, actions and forms),
sends them again after `start` if they changed, and reports readiness.
Startup creates the managed data directory, reads the counter and the saved label kinds from
`demo.json`, obtains
negotiated host capabilities, records `ctx.sandbox` (sandbox mode: ToolBelt set `TOOLBELT_SANDBOX=1`) and loads
the text fixture through `payload()`. Package-root, payload and sandbox information are shown by the
Lifecycle scenario.

Render functions cover `screen:gallery`, `screen:table`, `screen:views`, `screen:actions`, `screen:lines`, `screen:services`, `screen:forms`,
`screen:output`, `screen:lifecycle` and `floating`. There is no `quick` render: ToolBelt 0.20.0 shows lines in the popover. Event handlers update fixture state and
invalidate open surfaces. `src/floating.ts` owns the floating window: its tree, its events (routed
by surface in `src/plugin.ts`), its in-memory state and the fixture voice (`floatingVoice`); its busy flag
and the work log are timers. `onInView` hands the screen in view to `floatingInView`, which keeps it and
its last six changes for the In view page, and invalidates `floating`. The event log retains up to 50 entries, including `onView` changes.
Forms, dialogs, fixture items, output and deferral are in-memory fixtures; the counter and the
label kinds are persisted. Every event, revert and shutdown writes them. Each write also rebuilds
`cache/summary.json` from the state (write-then-rename), as does start. The definition declares
`history: { exclude: ["cache"] }`, so ToolBelt's snapshots leave that folder out.

## Per-record history

Item actions on the Actions tab report what they changed with `ctx.recorded` after making the
change. `setField` records one field with its drawer label, display text before and after (the
share code `sensitive`) and a `revert` of `{ op: "set", field, value, now }`. Deletes record `kind:
remove` with the whole item (`{ op: "restore", item }`), and adds record `kind: add` without `revert`.
Field events of `item-pane` report nothing, because ToolBelt records `write` form fields itself.
`onRevert` (`src/plugin.ts`) calls `actionsRevert`. It refuses with `InvalidInput` when the field no
longer holds `now`, the item is gone or back already, or the record is a Rename, which it always
refuses on purpose. Otherwise it puts the change back through the same helpers, so the revert's
records have the same shape and can be reverted in turn. `revertAnswered` keeps the last five
answers for the Per-record history card. Records keep the action's name across reverts, because
ToolBelt sends a revert's records back under the original action id.

## Lines

`sampleLines` (`src/lines.ts`) builds the lines from the Lines fixtures: none until Send sample lines,
then one per open fixture, with the fixture's row id, `screen: "lines"` and `at` counted from the
moment they were sent. `src/plugin.ts` pushes them with `ctx.lines` at start (an empty set) and after
every event, only when the set differs from the last push. Nothing is persisted, so a restart clears
them, and SDK Explorer, which ToolBelt can ship as its seed, never puts fixture lines in the popover
unasked.

A line's button arrives as an event with surface `"lines"` and `{ rowId }`, and `linesEvent` handles it
like the same action from a row. `line-done` closes the fixture and sends a toast with Undo
(`line-undo`, which arrives with surface `"toast"`). `line-snooze` closes it without a toast.
`line-review` is the `leaves` button: it calls `ctx.navigate("lines", { select })` and opens the Review
dialog for the instance that sent the event; the dialog's buttons act on the fixture it shows.
`line-delete` is declared `destructive`: one sample line names it so that ToolBelt drops the button,
and only the row offers it, with a confirmation. `ui.lines` is optional: without it the tab says so,
disables Send and Clear, and `ctx.lines` sends nothing.

## Swipe actions

The Actions tab's Swipe actions card (`src/swipe.ts`), after the fixture items, draws a fixture table whose row actions carry `swipe`:
Start, Reopen, Flag and Unflag `leading`; Done, Snooze, Delete (destructive, with `confirm`) and
Archive `trailing`, in that order. Each row's `actions` are what its state offers (`offers`), so an
inbox row offers four trailing actions and a swipe reveals three, and a done row's first trailing
action is Delete, which a full swipe only reveals. `revealed` applies ToolBelt's rules (the offered
swipe actions in the table's order, enabled and not switches, at most three a side; the first runs on
a full swipe unless destructive) to write what a swipe reveals into the rows' cells and drawer, for
mouse and keyboard users and older hosts. A revealed button sends the row action's usual
`{ rowId }` event; `swipeEvent` acts only when the row still offers that action. The fixtures are
in memory. `ui.row-swipe` is optional: older hosts ignore `swipe`, and the card says what it needs.

## Services

SDK Explorer provides `echo` (manifest `services.provides`, API 1.1.0) and uses it, with
`explorer-missing`, which no plugin provides (`services.uses`). `echoService` (`src/services.ts`) is
the provider: `echo` checks its params (`{ text: string }`, at most 500 characters, else
`InvalidInput`), throws `ServiceCallError("busy")` when they say `busy: true`, and answers `{ text,
caller, calls }`. It keeps each caller's count and last text by repository and plugin id, in memory;
`forget` deletes a caller's record and logs "Forgotten: …" for the tab.

As a consumer, `start` reads `ctx.services.state` for both services it uses (unavailable until
ToolBelt says) and `onServiceState` keeps them current. The tab's buttons are `servicesEvent`:
`onEvent` awaits the call, which ToolBelt passes back to SDK Explorer's own echo (a plugin may use a
service it provides itself without a permission); the SDK runs service calls outside the event
queue, so an event can wait on its own provider. Each button makes one call fail its own way:
`busy`, `invalid`, `too-large` (the SDK refuses params over `LIMITS.serviceBytes` before sending),
`unknown` (no method `shout`), `undeclared` (`explorer-undeclared` isn't in `services.uses`) and
`unavailable` (`explorer-missing`). A failed call is still a handled event whose `data` carries the
code; the tab lists the last eight calls. `unauthorized` and the Settings section need a second
plugin, so the tab explains them. `services` is optional: without it every call fails as
`unavailable` in the SDK and the tab says so. The clean-archive check calls echo as another plugin,
asks it to forget that caller and relays SDK Explorer's own call back to it.

Change signals (`services.changes`, ToolBelt 0.47.0, optional) work on both sides. As the provider,
`echo` calls `ctx.services.notify("echo", { ids: ["<repo>/<plugin>"] }, { caller })` once it has
counted a call: only that caller hears it (echo keeps callers apart), with the id of its record
(the What echo keeps row; "anything" when the id is over `LIMITS.serviceChangeIdLength`). Being sent
inside the method, the SDK tags it with the call it answers, so ToolBelt marks it `yours` for that
caller. Echo's API went to 1.1.0 when it started to notify. The card's buttons
(`services-notify`, `services-notify-all`, `services-notify-twice`) notify from an event, with no
caller: fixture ids, none, or two signals at once that ToolBelt merges over `LIMITS.serviceChangeMs`.
They answer `{ sent }` and the card shows the last one sent. As a consumer, `onServiceChange`
(`serviceChanged`) records each change for echo (ids or `all`, `yours`, a time) and redraws: it isn't
an event, so it doesn't toast. A real consumer would ask again for what isn't `yours`; echo's records
are SDK Explorer's own, so it only lists them. Without the capability the buttons are disabled with
what they need, `notify` returns false (an event that arrives anyway answers `{ sent: false }`) and
echo answers as before. The clean-archive check sends fixture ids, sees echo's own signal tagged
with SDK Explorer's relayed call and hears it back as `yours`.

## Records

SDK Explorer provides `records` (API 1.0.0) and uses it itself. `recordsService` (`src/records.ts`)
answers `get({ id })` with `{ id, title, facets }`, or null once the fixture is deleted, and `list()`
with every record still there; bad params are `InvalidInput`. `facetsOf` computes each fixture's
facets now: its status or phase, dates, condition, progress, existence and a summary formatted by
`ctx.preferences`, so a change of region redraws them. The broken fixture's date has a kind facets
don't have, so `facetsProblem` refuses it. Row actions (`facet-*`) move a fixture; a row offers only
the moves that change it (a deleted one only Restore), and each move notifies `records` with the
fixture's id (`{ unchanged: true }` otherwise).

The Linked item is SDK Explorer's own item, with a `LinkPolicy` and the `LinkMemory` reconcile
returns. `reread` reads the record (through the service, or the fixtures directly without
`services`), treats null as `existence: "deleted"`, logs a note once when the facets are refused,
and otherwise calls `reconcile(facets, policy, memory, item, { title, source, today })` and applies
the outcome, due date, notes and memory. It runs when `records` becomes available, on each change
signal for the linked record (`onServiceChange`), on Re-read and after each policy change; with
Missed signals on, signals are only counted. Reconcile is level-triggered, so one read lands where
following each signal would have, except that a due date doesn't move while the item is closed:
it catches up when the item reopens. A change made in the Change it by hand form sets the item's
`manual` flags, which the policy leaves alone and notes; the next automatic change clears them.

## Formats

`formatsPage` (`src/formats.ts`) puts typed values (`typed.money`, `date`, `dateTime`, `number`,
`quantity`, `text`) in each place the SDK takes them: table cells and their `sub`, row stats and
details, a group summary, a list's subtitle and meta, stats, details, a text node and the page
summary. With `ui.typed-values` ToolBelt formats them by the person's preferences; without it the
SDK formats them by `ctx.preferences` before sending. The preferences card reads `ctx.preferences`
and counts `onPreferences`, which stores the new preferences and re-sends the formatted line (built
with `formatMoney` and `formatDateTime`); the SDK redraws open screens itself. The money and number
fields need `ui.typed-values`; without it they are text fields that `formatsEvent` reads with
`parseMoney` and `parseNumber` by `ctx.preferences`. Both refuse values out of range with
`InvalidInput` and toast the exact value received. When the person picks a currency beside an empty
amount, the `field` event carries it as `currency` (ToolBelt 0.50.0); `formatsEvent` keeps it in
`FormatsState.currency` and renders the field with it.

Renders take the context: `screen()` dates its fixtures with `ctx.today()`, the person's today in
`preferences.timeZone` (tests without a context use `localToday()`). The Today card shows it and the
SDK's date formatters by the preferences. Typed dates in the `day`, `weekday` and `month` styles need
`ui.date-styles`; the SDK writes them as text for older hosts. `reconcile` gets `prefs` from the
records state, which `start` and `onPreferences` keep, so reason lines write dates the person's way.

## Views and instances

Every search, filter, filter arrangement, sort and page control is declared in `views`
(`src/views.ts`) and owned by the SDK: it applies those events itself (they reach `onView`,
not `onEvent`), fills the tree's view controls and calls `render(ctx, view)` once per open
instance. Screens filter and sort their fixture rows from `view`; the plugin keeps no view
state and never persists it, because the host saves the person's view. Events with
undeclared ids, such as form fields and the Forms body segmented control, still reach `onEvent`.

Every person's screen shares the `person` instance; agents get `agent:…` instances. Dialogs
are kept per instance, so only the instance that opened one shows it. Fixture timestamps
count from plugin start, so an unchanged tree is identical and the SDK doesn't resend it to
other instances.

`views` is a function of the label kinds. Add label filter and Remove label filter change
them and call `ctx.declare()`. The SDK sends the new declarations and drops each
instance's state for removed filters. A saved arrangement can still name a removed filter,
or lack a new one, so `arrangement()` drops unknown ids, appends new ones and keeps at most
two grouping levels. The function is read at the handshake, before `start`, and again after
`start` has loaded the saved label kinds: the SDK sends the declarations again by itself, before
`ready`, so the plugin calls `declare()` only when they change later.

The Views declaration lists the values its filters and Due control allow (`options`): the SDK
refuses an agent's view outside them and drops them from the person's saved view. Lock view makes
`onView` return `false` for that screen, so every change is refused and reported to the host.

## Actions, results and instances

`src/declarations.ts` declares every action id the trees and toasts use, with its effect, and every
form (including the Forms body's segmented control, which isn't a view control). ToolBelt refuses a
render that uses anything undeclared, journals `write`, `external` and `destructive` events, and
asks the person before an agent's change. The manifest's `agent.access` is `act`: every effect is
harmless, and Open the SDK guide only says what it would open.

`onEvent` returns each event's result: nothing, `false` (not handled) or `{ data }` (new item ids,
the guide's address); a thrown error is the result's error. The plugin records each event's id,
surface, instance, origin (with the agent's client name) and outcome for the Actions tab, newest
first, at most eight. Agents' events are handled as the person's. `onOpen`/`onClose` fire for every
instance; the Instances card lists them, and a closed Actions copy drops its draft and tip. Drafts
(the New item dialog) and the tip are kept per instance, items per plugin.

Approval previews: `onPreview` (`actionsPreview`) describes an agent's run of the actions declared
`preview: true` before the person allows it, reading state only. Raise priority, Add note, Clear note
and Delete mark the row pane's fields (or the whole row) as a change, an addition or a removal; Add
three's marks name rows that don't exist yet, so they carry text and are listed under the prose.
The Approval previews card's actions show each fallback: a decline with a reason, an answer after
3 s (`slowPreviewMs`; ToolBelt waits 2 s and shows `describe`) and `null`. Running those only counts
the run. The row pane's Priority field is declared `agent: false` with a `describe` pointing to Raise
priority; Title and Note stay open to agents, and ToolBelt marks the fields an agent fills.

Dialogs that ask (`src/ask.ts`): Delete project… opens a per-instance dialog whose question has no
default, and `onPreview` routes `ask-confirm` to `askPreview`, which answers a structured `summary`
whose `choices` carry the instance's picked answer and the items it reaches. The SDK turns the
summary into prose, or drops its choices, for hosts without the capabilities. Events that find
nothing to do (Mark done on done items, Restore fixture when nothing moved) return `{ unchanged:
true }`. SDK Explorer stays on protocol 3 declarations rather than declared mode (`declarePlugin`),
which can't be mixed with them; required dialog fields, rule lists and lists on a row are declared
mode only.

Preparation normally returns ready. The Defer switch makes it return `ready: false` with
a readable reason, demonstrating a safe retry boundary without external work. Shutdown
persists the counter and has no external resource to stop.

Schema 1's declared migration accepts initialization or the same schema. It writes a
zero counter only when `demo.json` is absent, preserving existing data when retried. It
reports progress and completion over the migration protocol. The host runs it on staged
managed data and owns transaction promotion/recovery; the migration does not alter files
or services outside that directory. Same-schema package updates are an explicit no-op.

## Capability negotiation

Required capabilities are `ui.core`, `ui.action-key`, `ui.terminal`, `assets`,
`lifecycle`, the SDK 0.3.5 interaction capabilities, `ui.filter-group`, `ui.choice-control`,
`ui.floating`, `ui.split-action`, `navigate` and `ui.row-pane`.
`ui.filter-group` and `ui.choice-control` draw the Views tab's grouping filters, `Filter.default` and the Due choice. Unknown/missing required support must reject activation before disturbing
an installed compatible package.

`ui.conversation` is optional. Output renders the conversation node when
`Context.capabilities` includes it and a plain-text explanation otherwise. Both branches
use actual scenario code and are tested with host capability sets that satisfy all
required manifest capabilities.

`ui.conversation-steps`, `ui.conversation-more`, `ui.floating-meter` and `ui.voice` are optional,
all in the floating window (`floating(state, capabilities)`): without them the chat gets no
thoughts, tool status or `working`, no earlier-messages button, the context in the subtitle
instead of a ring, and no microphone. The fixture voice keeps nothing: it counts samples and
plays a generated tone.

`ui.lines` is optional: the Lines tab shows a plain-text explanation and its rows without it.

`ui.row-swipe` and `services` (ToolBelt 0.41.0) are optional. Older hosts ignore an action's `swipe`
and the manifest's `services`, so neither raises the minimum ToolBelt. `services.changes` (ToolBelt
0.47.0) is optional beside `services`.

`navigate.plugins` (ToolBelt 0.46.0) is optional. The Results and navigation card's Show on Views by plugin id
calls `ctx.navigate` with `plugin` set to SDK Explorer's own manifest id (`PLUGIN_ID`), and Show a missing plugin
with an id nobody has (`MISSING_PLUGIN`), which ToolBelt ignores and logs. Without the capability both actions are
disabled, and if an event arrives anyway `navigate` answers false and sends nothing: the handler toasts that it needs
ToolBelt 0.46.0 and answers not handled.

Forms › Type is a `tags` field with `required: true` (ToolBelt 0.46.0; no capability, older hosts ignore it):
`setType` (`src/scenarios.ts`) accepts one of Bug, Feature or Chore and refuses the empty list an older host sends
with `InvalidInput`.

Every manifest screen has `role: "content"`: each is a scenario tab, and none is a settings page. SDK packaging
refuses a screen without a role.

`in-view` (ToolBelt 0.34.0) is optional. ToolBelt tells only plugins whose manifest declares it which
screen the main window shows. Without it `onInView` never runs, the floating window's In view page
says so and the bar's suggestion reads "Not offered".

The long-list capabilities (ToolBelt 0.23.0) are optional:

- `ui.lazy-panes`: the Actions items' drawers are built with `lazyPane`, so only the rows ToolBelt
  asks for carry one. Without it the SDK builds every drawer.
- `ui.section-more`: the Tables queue's Done section leaves out 12 read-only older fixtures and
  offers them four at a time (`queue-more`, a `view` action, so per instance). Without it Done
  lists them all.
- `ui.rich-tag-picker` and `ui.catalog-values`: the Forms Links field's two keys name the page's
  one `links` catalog and list no values. Without `ui.catalog-values` the SDK lists the catalog's
  values on each key; without `ui.rich-tag-picker` the keys are plain and list their values.

The dialog, approval and field capabilities of ToolBelt 0.38.0–0.41.0 are optional, and the trees leave
each property out without its capability:

- `ui.list-subject`, `ui.choice-cards`, `ui.select-unpicked` and `ui.card-boxed`: the Delete project
  dialog's subject list, cards with descriptions and tones, nothing picked (else Keep them), and the
  boxed warning card.
- `agent.preview-summary` and `agent.summary-choices`: the SDK sends the summary as prose, or without
  its choices.
- `event.unchanged`: the SDK sends it as plain handled.
- `ui.composer-lines`: the Fixture items composer takes one line; without `ui.composer` it's left out.
- `ui.recurrence-field` and `ui.recurrence-choices`: Forms › Repeats is a plain-text field without the
  first and offers no As soon as I settle it without the second.

`native.handoff` is optional. The manifest declares the harmless `handoff-count` action.
A supporting native host can dismiss the popover before delivery; the plugin increments a
counter and shows a toast. Without support, the same action still counts safely and shows
an explicit fallback message. It never focuses a terminal or controls another process.

## Maintaining scenarios and authoring plugins

[coverage.md](coverage.md) is the current SDK-to-scenario inventory. `COVERAGE` is an
exhaustive `Record<Node['type'], string>` and tests traverse rendered trees to confirm every
node kind has a scenario. Adding a public node requires adding its scenario and inventory
entry. Changes to optional properties, fields, action patterns and capabilities need
corresponding fixtures and tests as well.

Use this authoring pattern:

1. Depend on a pinned public SDK package and declare a complete manifest with stable ids,
   compatibility, capabilities, assets, schema and screens.
2. Compute declarative trees inside the plugin process. Keep browser components and native
   behavior in the host; do not inject browser JavaScript/HTML/React.
3. Handle events through the SDK context and invalidate affected surfaces. Keep fixture
   resources and persisted data separate from host-owned renderer selection/scroll state.
4. Require capabilities whose absence prevents useful operation. Gate optional nodes and
   actions on negotiated support and implement a real fallback.
5. Make startup/probes and migrations safe to repeat. Declare data transitions explicitly;
   let the host stage/promote data, and defer preparation when work cannot safely stop.
6. Bundle dependencies and required payloads. Produce a complete archive with matching
   descriptor/checksums, then execute the extracted package without a source checkout.

Run typecheck, unit tests and clean-archive verification after changes. The archive check
speaks protocol 3. It opens all nine screens and the floating window (asking from its bar must
grow it into a panel) for `person` and the Views
screen for an agent instance, and checks the declarations in hello, a result for every event, an agent's write returning data,
navigation tagged with its event, lines (an empty set at start, the eight samples once sent, a `leaves`
button from surface `lines` navigating to its row), echo answering another plugin and forgetting it, SDK Explorer's
call to its own echo, change signals (fixture ids sent, echo's own tagged with the relayed call and heard back as `yours`), the screen in view named by the floating bar after an `in-view` message, an agent's SDK-applied search, a redeclaration, preparation
deferral/retry and shutdown. `test/views.test.ts`, `test/actions.test.ts`, `test/lines.test.ts`, `test/swipe.test.ts`, `test/services.test.ts` and `test/sdk-0.35.test.ts` drive the real
definition through the SDK's `fakeHost` (`test/host.ts`), which rejects undeclared ids as ToolBelt does. Its `close()`
runs SDK Explorer's `stop`, which saves into the test's data folder, and resolves after it: await it, so the folder
is removed only then and no `stop` writes into the next test's folder. Unit tests
cover node/field inventory, event behavior, row ordering, idempotent initialization and
both optional-capability branches. Use ToolBelt's plugin development mode for real rendering, mouse,
keyboard, dialogs, themes, zoom, narrow layouts, assets and the menu bar popover's lines. Every
scenario must remain safe with disposable resources.

## Releases

Follow the [release procedure](releases.md). Local builds create files only; merging a validated release PR authorizes CI publication. Published bytes are immutable; corrections require a new version.

SDK Explorer requires ToolBelt 0.20.0 or newer (plugin protocol 3, SDK 0.18.0). Its long-list
scenarios need ToolBelt 0.23.0, its In view page ToolBelt 0.34.0, and its swipe actions and Services
tab ToolBelt 0.41.0, and its change signals ToolBelt 0.47.0; all fall back on older hosts.
