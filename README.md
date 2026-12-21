# Toolbelt SDK Explorer

SDK Explorer is a removable [Toolbelt](https://github.com/tkarakai/toolbelt) plugin showing
how to build declarative plugin interfaces with the public SDK. Its screens use the
production host and renderer. All resources are fixtures: it does not run shell commands,
update software, control user processes or change dotfiles.

## Install and use

In Toolbelt Settings → Plugins, enter `tkarakai/toolbelt-sdk-demo`, select a release and
approve execution. Enable prereleases when selecting a prerelease. You can also open the
built archive in ToolBelt's plugin development mode. Toolbelt can include this same prebuilt package
as its removable seed; the host preserves disable/removal choices across app upgrades.

The Gallery, Tables, Views, Actions, Lines, Services, Records, Forms, Formats, Output and Lifecycle tabs have
`g`, `t`, `v`, `a`, `i`, `s`, `r`, `f`, `n`, `o` and `l` shortcuts, respectively, listed in a sidebar
(`tabs: "sidebar"`). ⌘J opens its floating window: an ask bar that grows into a panel
over any screen, with canned answers. Its **In view** page (and the bar's "What's in view?") shows
live which plugin and screen the main window has open behind it, with the last six changes
(`in-view`, ToolBelt 0.34.0 or newer; older hosts get an explanation). SDK Explorer needs ToolBelt 0.20.0 or newer (plugin
protocol 3).
Use host settings and controls for themes, zoom, resizing, keyboard navigation and reduced
motion. [Coverage](docs/coverage.md) maps public SDK features to their scenarios.

Every search, filter, sort and toolbar control is a *view* that the SDK keeps and ToolBelt
saves. The Views tab shows the instance it is drawn for (`person` for every person's screen,
`agent:…` for an AI agent's own view) and the whole view. Its label filters come from data:
adding or removing one declares the views again, and the ones you add are saved. Lock view makes the
plugin refuse every view change on that tab.

Every action and form is declared with what it does (`view`, `write`, `external` or
`destructive`), and AI agents may act on SDK Explorer (`agent.access: act`) in copies of their own,
with ToolBelt asking you before changes. The Actions tab has one action of every effect, a draft
dialog and rows edited in the drawer, and shows each event's id, origin (you or an agent),
instance and outcome, and every open instance. Before you allow an agent's change, SDK Explorer
describes it in ToolBelt's approval and marks what changes in View details (a field changing,
added or removed, a whole row, rows not on screen yet); the Approval previews card shows each way
a description can be missing. A fixture item's Priority is yours: agents change it with Raise
priority. Item actions also say what they changed, row by row, so ToolBelt 0.14.0's per-record
history can list them. A fixture item's drawer ends with its history, and Revert puts a change back.
SDK Explorer refuses when the item moved on since, and always refuses a Rename, to show a refusal.
Mark done on an item that's done already says so (`event.unchanged`) instead of reporting a change,
and the Fixture items card's one-line box takes a pasted list, an item per line (`ui.composer-lines`).
The **Dialogs that ask** card's Delete project… asks what happens to the fixture project's items,
with no answer picked (choice cards, a subject list and a boxed warning, ToolBelt 0.38.0–0.40.0). When an
agent deletes it, ToolBelt's approval shows the answer picked and the items it reaches
(`agent.summary-choices`).
The share code is sensitive, so history masks it. Snapshots leave out a rebuildable `cache/` folder
(Lifecycle explains it). Nothing an agent can do here reaches outside the
plugin: its data is in-memory fixtures and the counter, and Open the SDK guide only says which
page it would open.

The Lines tab explains lines, what a plugin has for you right now, which ToolBelt lists in the menu
bar popover and under "For you" on paired devices. **Send sample lines** pushes eight fixture lines:
every urgency with and without a time (one due 90 seconds later, so you can watch it turn late), a
tag, a note, facts and one to three buttons. Done answers in place with a toast and Undo, Snooze in
place without a toast, and Review… opens the Lines tab with the row selected and a dialog. One line
names a Delete backup button whose action is destructive, so ToolBelt drops it. The tab lists the
same fixtures as rows with the same ids. SDK Explorer sends no lines until you ask, **Clear lines**
removes them, and a restart clears them too.

The Actions tab's **Swipe actions** card shows swipe actions (`ui.row-swipe`, ToolBelt 0.41.0 or newer):
on a touch screen, such as ToolBelt on a phone, swiping a fixture row right reveals its next step and
left finishing or putting it off, at most three a side. Pulling all the way runs the first, unless
it's destructive: on a done row Delete comes first and only shows. Every action stays in the row's ⋯
menu, and the rows say what a swipe would reveal.

The **Services** tab shows plugins providing services to each other (`services`, ToolBelt 0.41.0 or
newer). SDK Explorer provides `echo` and calls it itself, which needs no permission: the tab shows the
answer with the `caller` ToolBelt set, a service nobody provides (`unavailable` with the reason), and a
call failing each way (`busy`, `invalid`, `too-large`, `unknown`, `undeclared`). Echo keeps each
caller's call count in memory and shows "Forgotten: …" when ToolBelt asks it to delete one. The tab
explains how a second plugin sees `unauthorized`, the Settings → Plugins → Services section and Stop
with "also delete". On older ToolBelt both say what they need.

Its **When echo's data changes** card shows change signals (`services.changes`, ToolBelt 0.47.0): as
echo's provider SDK Explorer tells echo's consumers which ids changed (fixture ids, none for "anything",
or two signals at once, which ToolBelt merges within 250 ms into one change with both ids), and as
echo's consumer it lists the last changes it heard. Echo tells the caller whose record a call changed,
from inside the call, so after **Call echo** the change reads *yours*. Older ToolBelt disables the
buttons and says what they need.

The **Records** tab shows record facets (SDK 0.37.0): SDK Explorer provides a `records` service whose
fixtures carry a status, phase, dates, a condition, progress and existence, and moves them between
states from each row's menu, telling consumers which record changed. Its **Linked item** card links
SDK Explorer's own item to one record with an editable link policy and runs the SDK's `reconcile` on
every change signal and Re-read, showing the outcome and due date it gives the item, its reason lines
and notes, and the memory it keeps. Changes by hand win; **Missed signals** shows that a Re-read
catches up. It works on any ToolBelt; without services the card reads the fixtures directly.

The **Formats** tab shows typed values (`preferences` and `ui.typed-values`, ToolBelt 0.49.0): money,
dates, numbers and quantities that ToolBelt formats by Settings → Language & region, a money field and a
number field, and a line formatted with the SDK's `formatMoney` and `formatDateTime` that SDK Explorer
sends again when the preferences change. Older ToolBelt gets text SDK Explorer formatted.
Its dates also come without the year, with the weekday, or as a month alone (`ui.date-styles`,
ToolBelt 0.50.0), and its **Today, in your time zone** card shows `ctx.today()` and the SDK's date
formatters (`formatMonthDay`, `formatWeekdayDate`, `formatMonth`, `formatTimeOfDay`, `formatDay`,
`formatStamp`) by your preferences. The money field keeps a currency you pick beside an empty amount.

ToolBelt 0.50.0's phone layouts and keyboard have scenarios of their own. The Tables tab is a screen of
only tables, ending in **Bills**: its Due column folds under the bill's name when a phone hides it, its
groups have long names with a total, and its rows carry three to five figures (Water only figures). The
Gallery's **A table in a card** has no growing column, and a list item's path is set in monospace
(`subtitleMono`). The Forms tab's **Size** is a segmented control (`ui.segmented-field`; older ToolBelt
gets a dropdown), and its **Dialogs and the keyboard** card opens Edit payment…, whose long title a
phone shortens, with a one-line field where Return saves and a free-form and a fixed combobox, and Label
fixture…, which puts the keyboard on its labels field.

ToolBelt 0.51.0's additions are in **Bills** too. **Mobile phone** is overdue: its Due date is red, and
stays red when a phone folds it under the name. Its details drawer has buttons that write their names
(`showLabel`, `ui.section-button-label`; older ToolBelt shows the icons alone): **Pay now**, filled as
its section's main action, and **Remind me**, outlined, both beside their section titles on a phone, and
**Pay by bank transfer instead**, long enough to move under its title there. Bills has no expand arrows
or unread dots, so a phone draws its rows at full width, beside the queue that keeps room for its unread
dot. The tests await the fake host's `close()`, which runs SDK Explorer's `stop` before the next test.

The Actions tab's Results and navigation card also opens a screen by plugin id (`navigate.plugins`, ToolBelt
0.46.0): **Show on Views by plugin id** names SDK Explorer itself, as another plugin would, and **Show a missing
plugin** names a plugin nobody has, so ToolBelt logs why and nothing moves. Older ToolBelt disables both.

The Forms tab's **Type** field always holds a type (a required `tags` field, ToolBelt 0.46.0): its pill has no ×
and clicking it picks another. Older ToolBelt shows the ×, and SDK Explorer refuses the empty list.
Every screen is a tab (`role: "content"`); SDK Explorer has no settings screen.

The Forms tab's **Repeats** field is a repeat rule counted from Due, with presets and As soon as I
settle it, an answer that isn't a rule (`ui.recurrence-field`, `ui.recurrence-choices`). Agents read
what each Labels tag and Repeats take from the map (`describe`). Older ToolBelt gets a plain-text field.

Lifecycle's Defer switch simulates an unsafe operation. Preparation reports a reason until
you turn it off, allowing authors to inspect the host's deferred-upgrade behavior. The
handoff counter is harmless: it counts an event rather than focusing an external app.
Lifecycle also shows **Sandbox mode**: on when ToolBelt runs the plugin with `TOOLBELT_SANDBOX=1`
(a sandboxed development profile, the browser preview), when plugins must use fakes. SDK Explorer
reads the variable directly, so it works with its pinned SDK, and uses only fixtures either way.

## Develop and verify

Use Bun 1.4.4 and run from the repository root:

```sh
bun install --frozen-lockfile
bun run typecheck
bun test
bun run package
bun scripts/verify-package.ts
```

The SDK dependency is pinned by public package URL and lockfile. No sibling Toolbelt
source checkout is required. See [architecture and authoring](docs/architecture.md) and
the shared [Toolbelt plugin authoring and update guide](https://github.com/tkarakai/toolbelt/blob/main/docs/plugins.md).
Use isolated tester profiles and disposable fixture data for visual and keyboard work.

`bun run build` writes `dist/package` with bundled plugin/migration JavaScript, manifest,
SVG asset, NOTICE and an opaque text payload. `bun run package` emits these files under
`artifacts/`:

- `toolbelt-sdk-demo-<version>-portable.tar.gz`
- the archive's `.sha256` file
- `toolbelt-release.json`, binding repository, source commit, version, target, archive,
  byte size and SHA-256

## Publish and update

Follow the [release procedure](docs/releases.md). Local builds create files only; merging a validated release PR authorizes CI publication. Published bytes are immutable; corrections require a new version.

Toolbelt downloads the prebuilt package and installs updates only after approval. It owns
compatibility checks, startup probes, snapshots and rollback; this plugin owns schema and
migration behavior. Schema 1 persists a counter and the Views tab's label filters in its managed
data directory.

When updating the SDK, pin the public asset URL, confirm the lockfile resolves that URL,
then update scenarios, coverage and tests for the changed API. Required capabilities must
be available before activation; optional features need an executable fallback based on
`Context.capabilities`. The host builds no source from this repository.
