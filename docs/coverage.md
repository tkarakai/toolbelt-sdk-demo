# Public SDK coverage

`src/scenarios.ts` contains the scenario definitions and exhaustive
`Record<Node['type'], string>` map. Tests compare that map with rendered trees, exercise
field variants and events, and execute both optional-capability branches. Keep this
inventory synchronized with the pinned public SDK.

| SDK feature | Scenario and behavior |
| --- | --- |
| page, stack, card | Gallery and other screens: actions, summary, search/highlight, row/column direction, spacing and semantic tones |
| text, markdown, details, empty | Gallery: monospace, tones, headings/links/code/lists, label/value pairs and intentional empty state |
| stats | Gallery: values, hints, tones and relative timestamps |
| progress | Gallery and Lifecycle: determinate/indeterminate progress, start time and tones |
| list | Gallery icons/hues: title/subtitle, metadata/time, dots, actions and empty content |
| table columns | Tables: grow/minWidth, alignment, monospace, priority/optional visibility, sortable direction |
| table cells | Tables: string/number/null, subtitle, tone, dot, strong text, tags, marks, chips, badge, sparkline, time and icon |
| groups and nested rows | Tables: string/structured/nested groups, branch/tag/summary (column-bound and trailing), muted/icon, expanded children |
| inspector | Tables: sectioned details, copy controls, item actions/actionRow, statistics/trends and tones |
| target chooser | Tables: one action with parent/child fixture targets |
| row/bulk actions | Tables: inline/primary/disabled/group/key/destructive/confirmation patterns, row action subsets and selected rowIds |
| search/filter/sort | Tables: selected filters/counts/dots, highlights and actual filtered/sorted fixture rows, all from the SDK-owned view |
| views | Views: declared search, a multi-select Status filter whose declared start matches `Filter.default` (Ongoing), a sortable table with a declared sort, the Due `choice` control and filters arranged with `filter-arrange` that group rows (`group`, `groupDisabled` at two levels). The page shows `view.instance` and the whole view. `onView` logs changes. Dialogs are kept per instance |
| allowed values (`options`) | Views: Status and label filters and the Due control declare the values they take. An agent's view outside them is refused; a saved view loses them |
| refused views | Views: Lock view makes `onView` return `false` for every change there; the instance keeps its view, the host gets `refused`, and the card lists the refusals |
| sort in a card, clearing a sort | Actions: the fixture items table sits in a card with a declared sort the SDK fills; `sort` with `key: null` (agents, the host) shows items in the order they were added |
| views from data (`declare`) | Views: each active label kind is a declared filter. Add/Remove label filter call `ctx.declare()`; saved arrangements tolerate ids that came or went |
| declarations from data loaded in `start` | Views: label kinds are saved with the counter; `start` loads them and the SDK sends the new declarations before `ready` without a `declare()` call |
| instances | Every screen renders per instance. Tests open `person` and `agent:…` instances and check that an agent's view never changes the person's tree |
| per-instance hooks | Actions: `onOpen`/`onClose` fire for every instance of every surface; the Instances card lists them with their origin and counts opens and closes. A closed Actions copy takes its draft with it |
| action and form declarations (protocol 3) | `src/declarations.ts` declares every action id the trees and toasts use, with its effect (`describe` where the label isn't enough), and every form, including the Forms body's segmented control. Tests check that the fake host rejects nothing and that every declared id is used |
| effects | Actions: Show tip (`view`, this instance only), Add item (`write`), Open the SDK guide (`external` with `confirm`, says what it would open), Clear items (`destructive` with `confirm`) and Restore samples (`write`, `agent: false`) |
| forms | Actions: New item… opens a per-instance dialog with a draft form (`item-draft`, `view`) saved by Save (`write`); each item's row pane has an inline form (`item-pane`, `write`) that saves each field |
| results | Actions: Add item, Add three, Save, Open the SDK guide and bulk Mark done return `data`; Fail on purpose throws (the result's `error`); Decline returns `false` (not handled). The Results card shows the last event's id, surface, origin (with the agent's name), instance and outcome, and the last eight events |
| approval previews (`preview: true`, `onPreview`) | Actions: Raise priority marks the pane's Priority field as a `change` (Normal → High), Add note an `add` on Note, Clear note a `remove` on Note, Delete a `remove` of the whole row; Add three's `add` marks name rows not on screen yet, with `to` and `note`, so ToolBelt lists them under the text. The Approval previews card: Decline to describe returns `{ unavailable }` with a reason, Describe slowly answers after 3 s (past ToolBelt's 2 s, so it shows `describe`), Describe nothing returns `null` (no preview, `describe` shown). Raise priority, Add note and Clear note also decline for a stale payload. Tests use the fake host's `preview()`: text, marks, declines, and that describing sends nothing and changes no state |
| approval summary (`agent.preview-summary`) and what a dialog picked (`agent.summary-choices`) | Actions, Dialogs that ask card: Delete project (`ask-confirm`, `destructive`, `preview: true`) answers `onPreview` with a `summary`: verb Delete, the project as its subject (`#P1`, chips for its 3 items and Fixture, `muted`), no changes, a `scope` line, and one `choice`: the dialog's question, the answer picked with its description and `tone` (`danger` for Delete them too, `change` for Keep them) and the items it reaches with `ref` and `depth`. It's `unavailable` with a reason until the dialog is open with an answer, and once the project is gone. Fallbacks (the SDK's): without `agent.preview-summary` the summary goes as Markdown prose; without `agent.summary-choices` it goes without `choices`. `test/ask.test.ts`, and the clean-archive check |
| person-only field (`fields.<id>.agent: false`) | Actions: the row pane's Priority field (`item-pane`) is the person's, with a `describe` naming Raise priority; agents read it as "person only" and can't fill it, the person edits it as before |
| agent's old values (`agent.field-expect`) | Actions: an agent's change to the row pane's Note carries what it read (`expect`); the SDK checks it against a fresh render before the handler runs and answers a `conflict` (with the value now) once the person changed it since, without calling SDK Explorer. Nothing in the plugin; `test/field-expect.test.ts` |
| host fill marks | Actions: an agent filling the row pane's Title or Note (a `write` form) is asked first, and ToolBelt marks each filled field in View details itself; nothing in the plugin |
| per-record history (`ctx.recorded`) | Actions: item actions report what they changed with the drawer's labels and display text. Raise priority (Priority, Normal → High), Mark done/Reopen and bulk Mark done (State, a record per item), Add/Clear note (Note, — for empty). New share code is `sensitive: true`, so only its `revert` payload keeps the code. Delete and Clear items report `kind: remove`. Add item, Add three, Save and the clear's Undo report `kind: add` with no `revert`, so they can't be reverted. Refusals, unchanged values and `view` actions report nothing. Tests check each record through the fake host |
| revert (`revertible: true`, `onRevert`) | Actions: every action above except the adds is declared `revertible: true` (SDK 0.21.0; the older `revert: true` still works, deprecated). `onRevert` puts a field back while it still holds the record's `to` (the share code is checked through `revert`, since sensitive records come back without `from`/`to`), and puts a deleted item back. It reports what it put back, in the same `revert` shape, so a revert can be reverted. It refuses with `InvalidInput` when the item moved on since ("its Priority is Low now, not High"), is gone, or is back already, and it always refuses Rename… on purpose. An unknown payload is a failed revert. The Per-record history card lists what SDK Explorer answered each revert |
| host-recorded form fields | Actions: the drawer's `item-pane` fields (Title, Priority, Note and the sensitive Share code) report nothing, so ToolBelt records and reverts them itself. The Forms tab's `preferences` fields are recorded too, with no row |
| history node (`ui.history`) | Actions: each fixture item's drawer ends with a History card holding `{ type: "history", row }`. Fallback: a note that row history needs ToolBelt 0.14.0, and the card says so too. Tests check both branches and that the older host rejects nothing |
| snapshot exclusion (`history.exclude`) | `history: { exclude: ["cache"] }`. SDK Explorer rewrites `cache/summary.json` from its state (write-then-rename) at start and after every change and revert, so the exclusion is real. Lifecycle explains it and counts the rewrites. Tests read `fakeHost().history` and the file; the package check runs it from the extracted archive |
| tags and navigation | Toasts, clipboard text and navigation sent while handling carry the event's id; Show on Views calls `ctx.navigate('views', {select: 't2'})` |
| another plugin's screen (`navigate.plugins`, `ctx.navigate(screen, { plugin, select })`) | Actions, Results and navigation card: Show on Views by plugin id calls `ctx.navigate('views', { plugin: 'sdk-demo', select: 't2' })`, naming SDK Explorer by its manifest id as another plugin would, and lands where Show on Views does. Show a missing plugin names `sdk-demo-nobody-has`, which no plugin is, so ToolBelt logs why and nothing moves; a toast says so. The card's details show each call. Fallback (before ToolBelt 0.46.0): both actions are disabled and say they need ToolBelt 0.46.0; an event that still arrives finds `navigate` answering false, sends nothing, toasts what it needs and answers not handled. `test/sdk-0.34.test.ts` (the fake host's `navigations` with `plugin`) and the clean-archive check |
| split button (`ui.split-action`) | Actions: Add item ▾ Add three / New item… on a card; Copy title ▾ Copy id on rows |
| action `input` (`ui.composer`) | Actions: a row's Rename… asks for the new title (without `ui.composer` it isn't offered: the drawer's title renames) |
| row pane (`ui.row-pane`) | Actions: each fixture item edits in the drawer with an inline form whose title is a heading |
| drawers sent when asked (`ui.lazy-panes`, `lazyPane`) | Actions: each fixture item's drawer is a `lazyPane`, so rows carry `lazyPane: true` and only the rows ToolBelt asks for (`panes`: the selected row and those beside it, the rows an agent reads or acts on) get theirs. Fallback: the SDK builds every drawer. Tests ask with the fake host's `panes()` |
| section button (`ui.section-more`) | Tables queue: Done leaves out 12 read-only older fixtures and its **Show 4 older** (`queue-more`, `view`, per instance) adds four at a time until none are left. Fallback: Done lists them all, no button |
| shared value catalogs (`ui.rich-tag-picker`, `ui.catalog-values`) | Forms: Links has two keys (Blocks, Related) naming the page's one `links` catalog (`tagCatalogs`: 12 fixtures in Open and Done groups) with no `values`; Blocks suggests F-3 and can't take F-12. The catalog is sent only on Forms. Fallbacks: without `ui.catalog-values` the SDK lists the catalog's values on each key; without `ui.rich-tag-picker` the keys are plain with their values |
| a catalog the plugin searches (`ui.tag-search`, ToolBelt 0.43.0, optional) | Forms: Links' catalog has `search: true`, and `onTagSearch` (`src/tag-search.ts`) ranks its fixtures by a fixed list of topics: typing "tidy up" (no fixture's words) and pausing shows Tidy the table, Sort the queue, Rename the files and Clear the cache under Related fixtures; "offline" shows the group's note alone. Fallback: without the capability the catalog has no `search` and pickers find by words only |
| choice control (`ui.choice-control`) | Views toolbar: Due with sections and descriptions, applied by the SDK as a page control |
| subject list, choice cards, nothing picked, boxed card (`ui.list-subject`, `ui.choice-cards`, `ui.select-unpicked`, `ui.card-boxed`) | Actions, Dialogs that ask card: Delete project… (`ask-open`, `view`, per instance) opens a dialog whose `list` has `appearance: "subject"` (the project), whose `ask-form` (`view`) asks "What happens to the 3 items under it?" with a `select` of `appearance: "cards"` (Keep them, and Delete them too toned `danger`, each with a `description`) starting at `""` (nothing picked), and a `card` with `boxed: true` tinted `warning`. Delete project stays `disabled` until an answer is picked, and SDK Explorer refuses it with `InvalidInput` without one. Restore fixture puts the project back. Fallbacks: each property is left out without its capability (a plain list, a dropdown of labels only, Keep them picked from the start, the dialog's box). `test/ask.test.ts` |
| already so (`event.unchanged`) | Actions: Mark done on an item that is done already, bulk Mark done on rows all done, and Restore fixture on Dialogs that ask when nothing moved return `{ unchanged: true }`: no records, and the Results card shows "unchanged (already so)". Fallback (the SDK's): plain handled. `test/unchanged-paste.test.ts`, the clean-archive check |
| pasted lists (`ui.composer-lines`) | Actions, Fixture items card: a one-line composer (`single`, Add items) with `lines: true` adds an item per line of a pasted list (at most 20, returning their ids), noting an indented line's indent. Fallbacks: without `ui.composer-lines` the composer takes one line; without `ui.composer` it isn't shown. `test/unchanged-paste.test.ts`, the clean-archive check |
| recurrence field (`ui.recurrence-field`), choices that aren't rules (`ui.recurrence-choices`) | Forms: Repeats is a `recurrence` field counted from Due (`anchor`), with three presets and `none` ("Doesn't repeat"); its description reads the rule with `describeRecurrence` and its next three dates after today with `occurrences`, as the popover lists them. With `ui.recurrence-choices` it offers As soon as I settle it (`settled`) too. A change is checked with `recurrenceProblem` and refused with `InvalidInput` when it's no rule, none or choice. Fallbacks: no `choices` (and `settled` refused); without `ui.recurrence-field`, a plain-text field reading the rule. `test/recurrence.test.ts` |
| field descriptions for agents (`forms.<id>.fields.<id>.describe`, ToolBelt newer than 0.34.0) | Forms: `preferences` declares a `describe` for Labels (what each tag id means) and Repeats (what it takes, `settled` included), fields agents may fill. Older hosts ignore it. `test/recurrence.test.ts`, the clean-archive check |
| text field | Forms: placeholder, description and fake sensitive value |
| select/switch fields | Forms: options, value, description and toggles |
| environment field | Forms: selected and secret entries with editable fixture keys/values |
| rich fields (`ui.rich-fields`) | Forms: live-styled Markdown `textarea`, `datetime` with optional time, theme `color` swatches, freeform `combobox`, and `tags` pills with flag, lookup and freeform keys |
| required tags field (`tags` field `required`) | Forms › Type: one key (Bug, Feature or Chore), starting at Feature, with `required: true`. ToolBelt 0.46.0 draws its pill without ×; clicking it picks another type. Older hosts ignore `required` and show the ×, and SDK Explorer refuses the empty list (and any value outside the three) with `InvalidInput`, keeping the type it had. Its `describe` tells agents it always holds one. `test/sdk-0.34.test.ts` |
| swipe actions (`Action.swipe`, `ui.row-swipe`) | Actions, Swipe actions card: Start, Reopen, Flag and Unflag are `leading`; Done, Snooze, Delete (destructive, `confirm`) and Archive `trailing`, each with an icon and a short label. Each row offers what its state allows, so an inbox row's swipe left reveals Done, Snooze and Delete (Archive, the fourth, stays in the ⋯ menu), and a done row's starts with Delete, which a full swipe only reveals. The rows' Swipe right and Swipe left columns and drawer say what a swipe reveals; the card says swiping is touch-only. A revealed button sends the usual `{ rowId }` event; Restore fixtures resets them. Fallback: older hosts ignore `swipe` and the card says it needs ToolBelt 0.41.0. `test/swipe.test.ts` |
| sections, unread, drag (`ui.row-reorder`, `ui.row-select`) | Tables: a queue fixture with declared sections (empty text, collapsed Done, fixed and refusing sections, drop labels), unread rows cleared by `select`, and `reorder` moves between sections |
| document tables (`appearance: "document"`) | Tables queue: drawn as a document, with no row lines or tinted section headers and rounded hovered and selected rows; the capability table above stays a grid. Older hosts ignore it |
| tag shades (`Tag.shade`, `TagKey.shades`) | Tables queue: each fixture's Effort is an orange tag in one of five shades (Huge 1, Large 0.75, Medium 0.5, Small 0.25, Tiny 0), its drawer naming the shade. Forms: the Labels field's Priority key shades High, Medium and Low (1, 0.5, 0) in its pills and picker. Older hosts ignore them and draw the usual tint |
| modifier keys (`ui.modifier-keys`) | Tables queue: ⌥↑/⌥↓ move fixtures within a section and ⇧U marks one unread |
| option list (`ui.options-field`) | Forms: an `options` field with colors, reorder and fixture counts; edits keep keys/counts, key new items and color them with `leastUsedHue`. Fallback: a plain-text list |
| per-value tag colors, rainbow dots | Forms: a `tags` Status key with `TagKey.colors` and no `color` (rainbow key dot); Gallery hues: a `"rainbow"` dot with `ui.options-field` |
| timeline, composer (`ui.timeline`, `ui.composer`) | Output: dated Markdown notes with delete (X) and in-place edit (E), and a composer that adds a note. Fallback: plain text |
| segmented control | Forms: values and option icons; Tables toolbar: accessible scope label and option hover/focus explanations, its value kept in the view |
| dialog | Toolbar: title/description/children, wide/resizable/maximize behavior, a primary action and ToolBelt's own Cancel (`dialog-close`) |
| log | Output: timestamps, tones, follow, empty state and bounded event history |
| terminal | Output: ANSI fixture lines, append/follow/empty, text zoom and wrapping |
| conversation | Output: all four roles, author/time/Markdown, expandable tool name/input/output, empty and optional fallback |
| floating window (`ui.floating`) | ⌘J or its sidebar item: a `bar` with `suggestions` grouped Continue (`metaAt`) and Try (`meta`), whose composer asks; a `panel` with `subtitle` and icon `actions`, a conversation with a pinned composer, a form (stacked labels, page scroll), a 40-row list, and `busy` (a 3 s timer: sidebar spinner, then a dot). Required: the manifest's `floating` needs it |
| conversation steps (`ui.conversation-steps`) | Floating window, Try → Answer with steps: over 4.4 s a `thought`, `read_screen` and a fixture tool going from `running` to `done`, a note between them, `run_action` `waiting` for approval, then the answer, with `working` until it ends. Fallback: the same messages without thoughts or status, no `working` |
| earlier messages (`ui.conversation-more`) | Floating window chat: Show 4 earlier messages above the first message, once. Fallback: no button |
| context ring (`ui.floating-meter`) | Floating window title bar: a fixture context that fills by 12 points per answer, amber from 40%, red from 65%, circling while a work log plays. Fallback: the subtitle says "context N%" |
| voice (`ui.voice`) | Floating window's microphone: the strip shows the seconds of audio heard (nothing is transcribed or kept), a 0.35 s tone plays back every 3 s of them (`play`, `played`), Mute pauses the count (and flushes a tone), End or a lost device ends it. Fallback: no microphone |
| screen in view (`in-view`, `ctx.inView`, `onInView`) | Floating window, Try → What's in view? or the panel's In view action: the plugin's name and id and the screen's title and id that the main window shows behind the window, or "Nothing in view" (Settings, History, no window), kept by `onInView`; the bar suggestion's `meta` says the same. The last six changes are listed newest first with their time, so switching away and back shows. Optional in the manifest. Fallback: the page says the host doesn't tell and the suggestion's `meta` is "Not offered". `test/in-view.test.ts` uses the fake host's `inView()` |
| assets/icons | Gallery and Tables: lucide names, declared namespaced SVG |
| keyboard | Declared screen shortcuts, table P/T action keys, page toolbar keys (I for Count event, D for Open dialog, shown on their buttons; the Gallery's welcome card says so) and host navigation/menu/dialog patterns |
| badge/toast/clipboard | Toolbar and Lifecycle: number/string/null badge, toast action/payload, undo and fixture copy; Actions: Clear items' toast with Undo and a ⌘Z key (`ui.toast-key`, optional) |
| lifecycle | Startup/ready, preparation defer/retry, shutdown persistence and schema-1 initialization |
| data/package/payload | Managed counter, immutable packageRoot, payload text resolution and declared asset |
| main surfaces | Nine screens and the floating window sharing the same runtime/counter. There is no `quick` surface since ToolBelt 0.20.0 |
| screen roles (manifest `screens[].role`, `SCREEN_ROLES`) | Every screen is `role: "content"`, a tab: each is a scenario, not a setting of SDK Explorer, so there's no settings screen and Gallery stays the default, all nine keeping their shortcuts. Packaging (`validatePackage`, `packagePlugin`) refuses a screen without a role; `test/sdk-0.34.test.ts` checks the manifest passes and one without roles doesn't. ToolBelt before 0.46.0 ignores `role` |
| lines (`ui.lines`, `ctx.lines`) | Lines: Send sample lines pushes eight fixture lines, each with its row's id and `screen: "lines"`: all four urgencies with and without `at` (one `soon` line due 90 s after sending, so it turns late), a tag, a note, facts, and one, two and three buttons. Done answers in place with a toast and Undo; Snooze in place without a toast; Review… and Answer… are `leaves` buttons that navigate to the row and open a dialog; Delete backup is declared `destructive`, so ToolBelt drops it. Clear lines sends an empty set, Restore fixtures reopens every row. Nothing is sent until asked. Fallback: a plain-text explanation, Send and Clear disabled. Tests use the fake host's `lines` and `line()` |
| services (`services`, manifest `services`, `ctx.services`, `definePlugin({ services })`, `onServiceState`) | Services tab: SDK Explorer provides `echo` 1.0.0 and uses it (`echo` 1.0) with no permission, so `ctx.services.state("echo")` reads `available` with SDK Explorer as provider. Call echo sends the text field's `{ text }` and shows the answer with the `caller` ToolBelt set. `explorer-missing` 1.0, which nobody provides, reads `unavailable` with ToolBelt's reason, and calling it fails so. Error buttons: `busy` (echo throws `ServiceCallError`), `invalid` (`InvalidInput` for `{ text: 42 }`), `too-large` (params over 1 MiB, refused by the SDK), `unknown` (method `shout`) and `undeclared` (`explorer-undeclared`, not in `services.uses`); the Calls list shows each code. What echo keeps: each caller's count and last text by repository and plugin; `forget` deletes it and the tab lists "Forgotten: …". `unauthorized`, Settings → Plugins → Services and Stop (or switch) with "also delete" are explained for a second plugin. Fallback: every call fails as `unavailable` and the tab says it needs ToolBelt 0.41.0. `test/services.test.ts` (both sides through the fake host) and the clean-archive check |
| optional native handoff | Lifecycle's declared counter action, supported-host behavior and safe fallback |
| sandbox mode (`ctx.sandbox`, `TOOLBELT_SANDBOX=1`) | Lifecycle's Sandbox mode row, from `ctx.sandbox` at start |
| agent access (manifest `agent.access`) | Manifest declares `act`; Lifecycle shows it. Agents read every screen and act in copies of their own, the person approving as each effect requires. The Forms text field marked `sensitive` stays masked and isn't offered to them, nor is Restore samples (`agent: false`) |

The `ui.conversation` fallback uses plain text when negotiated support is absent.
The option list, rainbow dot and notes stay optional. A host that doesn't negotiate them gets a
plain-text list, no rainbow entry and plain-text notes.
Without `ui.lines` the Lines tab explains the fallback and keeps its rows; `ctx.lines` sends nothing.
The `native.handoff` fallback still counts the fixture event and explains the missing
handoff support. Capability tests advertise every required manifest capability and vary
only optional support. The demo does not perform external terminal focus or real updates.

For a new SDK feature, add its manifest declaration if needed, a visible scenario, event
handling/fallback and meaningful tests. Verify the extracted release archive and open it in
ToolBelt's plugin development mode for layout, keyboard, appearance and the popover's lines.

## Not covered yet

The pinned SDK is 0.34.0. These public additions have no scenario here:

- Declared mode (SDK 0.25.0, `agent.declared-map`): `declarePlugin` with `purpose`, `surfaces`,
  facts, `dialogs`, `vocabularies` and the builders. Its follow-ups depend on it: a list of rules
  as `when` (SDK 0.26.0), lists on a row (`agent.lists`, `adds`, `items:<list>`, SDK 0.27.0), a
  declared recurrence field's `choices` (SDK 0.29.0) and `required` fields (`agent.required-fields`,
  SDK 0.30.0; the host refuses an agent's submit only for a declared plugin). A plugin in declared
  mode declares every screen of its manifest and can't mix with protocol 3's `actions` and
  `forms`, so showing it means moving the whole Explorer to declared mode. The Dialogs that ask
  card does what such a plugin does without it: Delete project stays disabled until the question
  is answered, and SDK Explorer refuses it on submit.
- SDK 0.11.0: `ui.tag-create` (a `tags` field's `create` action).
- SDK 0.13.0: `Field.indent`, list items' `current`, `planned` and `number`, cards on a row pane's rail, `Manifest.tabs`.
- SDK 0.13.1: `ui.cell-suffix`.
- SDK 0.14.0: `ui.card-segments`, `ui.list-rail-dot`, `ui.tag-add-only`, `ui.focus-tag-key`, `{ list, item }` on a pane list item's action.
- SDK 0.15.0: `ui.card-pinned`, `ui.card-description-at`, `ui.history-created`, `ui.tag-add-button`.
- SDK 0.16.0: `move-on` (`ctx.moveOn`).
- Section pills (`ui.section-pill`, `Section.pill`).

SDK 0.32.0's packaging change for plugins that declare `secrets` changes nothing a plugin shows;
SDK Explorer declares no secrets.

Lines need ToolBelt 0.20.0 and SDK 0.17.0, which SDK Explorer now requires; `ui.lines` itself stays optional.
Per-record history, revert and the `history` node need ToolBelt 0.14.0 and SDK 0.10.0. They're optional: older
hosts ignore records, `revertible`/`revert` and `history`, and get the fallback note in place of the node.
ToolBelt 0.11.0 and SDK 0.8.0 brought approval previews and person-only fields,
and ToolBelt 0.10.0 (plugin protocol 3) and SDK 0.7.0 brought action and form declarations, results, event tags, per-instance hooks, refused views, allowed values and clearing a
sort. ToolBelt 0.6.0 and SDK 0.4.0 brought views, instances, grouping filters and the choice control.
Toolbar controls require Toolbelt 0.3.1 or newer and the published SDK containing page controls.
Rich fields, sections, unread rows, drag-to-reorder, select events and modifier keys require
Toolbelt 0.3.9 or newer and SDK 0.3.5. The option list and rainbow dots need Toolbelt 0.3.16
(SDK 0.3.11); the timeline and composer need a host advertising `ui.timeline` and `ui.composer`.
