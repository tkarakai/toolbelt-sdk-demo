# Changelog

## Unreleased

## 0.20.1 — 2026-12-30
- Rebuilt with updated development dependencies (Bun types 1.5, TypeScript 7.1). What SDK Explorer does is unchanged.

## 0.20.0 — 2026-12-21
- Built with ToolBelt SDK 0.40.0 (was 0.39.0); the minimum ToolBelt version is still 0.20.0, and the new capability `ui.section-button-label` is optional.
- The Tables tab's **Bills** has an overdue **Mobile phone** bill. Its Due date is red, and on ToolBelt 0.51.0 stays red when a phone moves it under the bill's name. Its details have buttons that show their names: **Pay now** (filled; then **Mark unpaid**), **Remind me** (outlined; then **Cancel reminder**) and **Pay by bank transfer instead**, which copies a fixture account number and, on a phone, moves under its section's title. Nothing is paid or scheduled. Older ToolBelt shows the icons alone.
- On a phone, Bills uses the full width: it has no expand arrows or unread dots, so ToolBelt 0.51.0 starts its rows at the edge, while the queue above keeps room for its unread dot.

## 0.19.0 — 2026-12-21
- Built with ToolBelt SDK 0.39.0 (was 0.38.0); the minimum ToolBelt version is still 0.20.0, and the new capabilities `ui.segmented-field` and `ui.date-styles` are optional.
- The Forms tab's **Size** is a segmented control (ToolBelt 0.50.0): Small, Medium or Large, picked with a click or the arrow keys. Older ToolBelt shows a dropdown.
- A new **Dialogs and the keyboard** card on the Forms tab: **Edit payment…** has a long title, a one-line Name where Return saves, a Payee you can type to search or fill in yourself, a fixed Category and a Note where Return starts a new line; **Label fixture…** puts the keyboard on its Labels field.
- The Formats tab shows dates without the year, with the weekday and as a month alone, and a **Today, in your time zone** card with the SDK's date formatters. The Amount field keeps a currency you pick before typing an amount.
- The Tables tab ends with **Bills**: on a phone, Due moves under the bill's name, each group's total sits beside its long name, and a bill's three to five figures fill its details, also for Water, which has only figures. The Gallery has **A table in a card**, a ledger that fills its card.
- Paths, ids and JSON in list subtitles are set in monospace (ToolBelt 0.50.0 sets other subtitles in the body font). The Linked item's reason lines write dates your way, such as "Due 31 Dec 2026" in Germany.

## 0.18.0 — 2026-12-21
- Built with ToolBelt SDK 0.38.0 (was 0.35.0); the minimum ToolBelt version is still 0.20.0. With eleven screens, SDK Explorer lists its tabs in a sidebar (`tabs: "sidebar"`), a list on a phone.
- A new **Records** tab (⌘R) shows record facets (SDK 0.37.0). SDK Explorer provides a `records` service whose fixture records carry facets: a payment with a status and a due date, a passport with a phase and an expiry date, a yearly birthday, a car with a Service due condition and odometer progress, and a lease that can be archived. Each row's menu moves its record between states (Mark succeeded, Move to ended, Archive, Delete…), and SDK Explorer tells the service's consumers which record changed. A deleted record answers null; a broken fixture shows why its facets are refused. The **Linked item** card is SDK Explorer's own item, linked to one record as a task to a payment: on every change signal and each Re-read it runs the SDK's `reconcile` with an editable link policy and shows what the item became, its reason lines and notes, and the memory it stores. Change the outcome or due date by hand and the policy leaves it alone and says so. **Missed signals** ignores change signals, to show that one Re-read lands where following each would have.
- A new **Formats** tab (⌘N) shows typed values (ToolBelt 0.49.0, `preferences` and `ui.typed-values`, both optional): money in several currencies (a negative amount, yen, the Kuwaiti dinar's three decimals), dates and times in each style, numbers and quantities converted to your units, in table cells, rows, group totals, lists, stats, details and the page summary. Change your region in Settings → Language & region and the tab redraws. A money field and a number field read what you type by your region, and a toast says the exact value SDK Explorer received. **Send a formatted line** writes a line with `formatMoney` and `formatDateTime`, sent again when your preferences change. Older ToolBelt gets the same screen formatted by SDK Explorer, with text fields for the amount and distance.

## 0.17.0 — 2026-12-20
- Built with ToolBelt SDK 0.35.0 (was 0.34.0); the minimum ToolBelt version is still 0.20.0.
- The Services tab has a **When echo’s data changes** card (ToolBelt 0.47.0, `services.changes`, optional). **Send a change signal** tells echo’s users that two fixture ids changed, **Anything changed** sends no ids, and **Send two quickly** sends two signals at once, which ToolBelt delivers as one change with both ids. SDK Explorer also uses echo, so it lists the last five changes it heard. Echo now tells the caller whose record a call changed, so after **Call echo** a change marked *yours* appears. Echo’s API is 1.1.0. On older ToolBelt the buttons are disabled and say they need 0.47.0.

## 0.16.0 — 2026-12-20
- Built with ToolBelt SDK 0.34.0 (was 0.33.0); the minimum ToolBelt version is still 0.20.0. Every SDK Explorer screen says it's a tab (`role: "content"`), so ToolBelt 0.46.0 keeps all nine as tabs; none is a settings page.
- The Actions tab's Results and navigation card has **Show on Views by plugin id**, which opens the Views tab with an overdue task selected by naming SDK Explorer as another plugin would, and **Show a missing plugin**, which names a plugin nobody has: ToolBelt ignores it and logs why, and a toast says so (ToolBelt 0.46.0). On older ToolBelt both are disabled and say they need 0.46.0.
- The Forms tab has a **Type** field (Bug, Feature or Chore) that always holds a type: on ToolBelt 0.46.0 its pill has no ×, and clicking it picks another. Older ToolBelt shows the ×, and SDK Explorer refuses to leave Type empty.

## 0.15.0 — 2026-12-17
- The Tables tab's queue is drawn as a document: no lines between rows or tinted section headers, and rounded hovered and selected rows. Each queue fixture shows its effort as an orange tag in one of five shades, from Huge (the full color) to Tiny (the lightest). The Forms tab's Labels field shades its Priority values the same way (High, Medium, Low). The Gallery says that **I** and **D** count an event and open the dialog, as their toolbar buttons show. Older ToolBelt draws the usual table and tags.

- The Actions tab has a **Dialogs that ask** card (ToolBelt 0.38.0 to 0.40.0, each part optional). **Delete project…** opens a dialog about a fixture project: the project stands out at the top, the question "What happens to the 3 items under it?" offers two cards, Keep them and Delete them too (in red), with nothing picked yet, and a framed warning says nothing real is deleted. Delete project stays off until you pick an answer. When an AI agent deletes it, ToolBelt's approval shows the answer it picked and the items that answer reaches. **Restore fixture** brings it all back. Older ToolBelt shows a dropdown with Keep them picked and an ordinary list and card.
- Mark done on an item that's done already (or on rows that all are) now answers "already so" instead of reporting a change, so ToolBelt tells an agent nothing changed and records nothing (ToolBelt 0.37.0). The Results card shows it.
- The Actions tab's Fixture items card has a one-line box that adds an item; paste a list into it and each line becomes an item (ToolBelt 0.41.0). Older ToolBelt takes one line.
- The Forms tab has a **Repeats** field: a repeat rule counted from the Due date, with quick picks, "Doesn't repeat" and "As soon as I settle it", an answer that isn't a rule (ToolBelt 0.39.0). Its description reads the rule and its next three dates. Older ToolBelt gets a plain-text field.
- AI agents reading the Forms tab learn what each Labels tag means and what Repeats takes.

## 0.14.0 — 2026-12-17
- Forms › Links' pickers find fixtures by topic too (ToolBelt 0.43.0, `ui.tag-search`, optional): type “tidy up” and pause, and the cleaning fixtures follow under **Related fixtures**, though no fixture has those words; “offline” shows the group's note alone. Older ToolBelt finds by words only, as before.

## 0.13.0 — 2026-12-17
- Built with ToolBelt SDK 0.31.0 (was 0.21.0); the minimum ToolBelt version is still 0.20.0.
- The Actions tab has a **Swipe actions** card (ToolBelt 0.41.0, `ui.row-swipe`, optional). On a touch screen, swiping a fixture row right reveals its next step (Start, Reopen, Flag) and swiping left finishing or putting it off (Done, Snooze, Delete), at most three a side: inbox rows also offer Archive, which only the row's ⋯ menu has. Pulling a row all the way runs the side's first action, except on a done row, where Delete comes first and only shows. Each row says what a swipe reveals; on older ToolBelt the card says swiping needs 0.41.0.
- A new **Services** tab (⌘S; ToolBelt 0.41.0, `services`, optional) shows plugins providing services to each other. SDK Explorer provides an `echo` service and calls it itself, which needs no permission: **Call echo** shows the answer and the caller ToolBelt named. The tab also shows a service no plugin provides, with ToolBelt's reason, and buttons that make a call fail each way (busy, invalid, too large, unknown method, undeclared service). Echo keeps how many calls each plugin made, in memory, and shows "Forgotten: …" when ToolBelt asks it to delete what it keeps for one. The tab explains how a second plugin sees "not allowed yet", Settings → Plugins → Services and Stop with "also delete". On older ToolBelt the tab says what it needs.
- The floating window (⌘J) has an **In view** page, also under Try as **What's in view?**: it shows live which plugin and screen the main window has open behind the window (name and id of each, or "Nothing in view" on Settings, History or with no window open) and lists the last six changes, so switching away and back shows. It needs ToolBelt 0.34.0 (`in-view`, optional); on older versions the page says so. The minimum ToolBelt version is unchanged.

## 0.12.0 — 2026-12-13
- Built with ToolBelt SDK 0.21.0 (was 0.19.0). The Actions tab's revertible actions are declared `revertible: true`, the SDK's new spelling (`revert: true` still works, deprecated), and the coverage list and Per-record history card say so.

## 0.11.0 — 2026-12-12
- Built with ToolBelt SDK 0.19.0 (was 0.18.0). An agent's change to a field (such as an Actions item's Note) is refused, instead of overwriting it, when the field changed since the agent read it (with ToolBelt 0.27.0); the coverage list and a test show it.

## 0.10.0 — 2026-12-09
- Uses SDK 0.18.0 and shows ToolBelt 0.23.0's long-list features, each optional so older hosts are unaffected:
  - On the Actions tab, a fixture item's drawer is sent only when you select the item (or the one beside it) or an agent reads it.
  - On the Tables tab, the queue's Done section has **Show 4 older**, which brings in older done fixtures four at a time.
  - On the Forms tab, a new **Links** field has two keys (Blocks and Related) that pick from one shared list of fixtures instead of each listing them. Blocks suggests one and can't take another.

## 0.9.0 — 2026-12-07
- Requires ToolBelt 0.20.0 (SDK 0.17.0). The menu bar quick view is gone: ToolBelt's popover now shows lines.
- A new **Lines** tab (⌘I) explains lines and sends samples on request. **Send sample lines** puts eight fixture lines in the menu bar popover (and under "For you" on paired devices): waiting, late, soon and later, each with and without a time, one of them due 90 seconds later so you can watch it turn late. They carry a tag, a note, facts and one to three buttons. **Done** (or **Approve**) closes the fixture in place and its toast offers **Undo**; **Snooze** closes it in place without a toast; **Review…** and **Answer…** open the Lines tab with the row selected and a dialog. One line also names a **Delete backup** button, which ToolBelt drops because its action is destructive. The tab lists the same fixtures as rows, with **Clear lines** and **Restore fixtures**. SDK Explorer sends no lines until you ask, and a restart clears them.
- Lifecycle's Sandbox mode row reads the SDK's `ctx.sandbox` instead of the environment variable itself.

## 0.8.0 — 2026-12-01
- Per-record history (ToolBelt 0.14.0, SDK 0.10.0; optional, so older hosts are unaffected): the Actions tab's item actions say what each change did. That covers Priority, State and Note from → to, a new **share code** (sensitive, so history masks it) and items added or removed. A fixture item's drawer ends with its **History**, and Revert puts a change back. SDK Explorer refuses a revert when the item moved on since or is gone, and always refuses a **Rename…**, to show a refusal. Drawer field edits are recorded by ToolBelt itself. A new Per-record history card explains each case and lists the last reverts with what SDK Explorer answered. Older hosts get a note in the drawer instead of the history.
- ToolBelt's snapshots leave out a `cache/` folder, where SDK Explorer rebuilds a summary after every change. Lifecycle shows it.
- Clear note's and Delete's approval previews say that history can revert them, where the host has it.

## 0.7.0 — 2026-12-01
- The floating window shows ToolBelt 0.13.0's additions, each optional: **Answer with steps** plays a work log (a thought, tool calls going from running to done, a wait for approval, then the answer), **Show 4 earlier messages** loads older ones above the chat, a **context ring** in the title bar fills with each answer and turns amber, then red, and a **microphone** starts a fixture voice that shows how much audio it heard and plays a tone back every 3 seconds. Nothing is transcribed, kept or sent.
- The Lifecycle tab shows **Sandbox mode**: on when ToolBelt runs SDK Explorer with `TOOLBELT_SANDBOX=1` (a sandboxed plugin development profile or the browser preview), off otherwise.

## 0.6.0 — 2026-11-29
- Requires ToolBelt 0.11.0 (SDK 0.8.0).
- Approval previews: before you allow an AI agent's change on the Actions tab, ToolBelt shows what SDK Explorer says it does, and **View details** marks it. New row actions show each kind of mark: Raise priority (the drawer's Priority changes, Normal → High), Add note (the Note added) and Clear note (the Note removed); Delete marks the whole row, and Add three lists the rows it would add under the text. A new Approval previews card has actions that decline with a reason, answer too late (after 3 s, so ToolBelt shows the action's description) and describe nothing. Describing never changes anything.
- A fixture item's Priority in the drawer is yours: agents see it as person only and use Raise priority instead. They can still fill Title and Note, and ToolBelt marks each field they fill.

## 0.5.0 — 2026-11-28
- Requires ToolBelt 0.10.0: SDK Explorer speaks plugin protocol 3 with SDK 0.7.0, declares every action and form with what it does, and lets AI agents act on it (`agent.access: act`) as well as read it. Everything an agent can do here is harmless: the data is fixtures in memory and the demo counter, and the external action only says what it would open.
- Add an Actions tab (`a`): one action of every effect (a tip only your instance shows, Add item as a split button with Add three and New item…, Open the SDK guide with a confirmation that opens nothing, Clear items with a confirmation and a toast whose Undo (⌘Z) brings them back, and Restore samples, which agents never see). Fixture items sit in a sortable table in a card: select one to edit it in the drawer (each field saves), rename it from its menu, copy its title or id (a split menu), delete it with a confirmation, or mark several done. New item… opens a draft dialog only your instance shows. Show on Views navigates to an overdue task, Fail on purpose and Decline show an error and an unhandled result, and panels show the last events (id, origin, instance and outcome, with the data an action returned) and every open instance, the person's and each agent's.
- Views tab: Lock view makes the plugin refuse every view change there (the screen keeps its view and agents are told), and the Status and label filters and the Due choice declare the values they allow. Label filters you add are saved and come back after a restart.

## 0.4.0 — 2026-11-27
- Requires ToolBelt 0.7.1 (SDK 0.5.1). Add a floating window (⌘J, or its item at the bottom of the sidebar): an ask bar with recent chats under Continue (with when they were used) and things to try, which grows into a panel with canned answers, a form, a long list, and simulated work that spins the sidebar item while the window is minimized and leaves a dot when done. Nothing is sent anywhere.

## 0.3.0 — 2026-11-26
- Requires ToolBelt 0.6.0: SDK Explorer speaks plugin protocol 2 with SDK 0.4.0. Searches, filters, sorts and toolbar controls are now views kept by the SDK and saved by ToolBelt, so the person's choices come back after a restart, and AI agents read through views of their own that never change what you see. Dialogs show only for whoever opened them.
- Add a Views tab (`v`) that shows which view each screen is drawn for (yours or an agent's) and everything in it. It has a search, a Status filter that starts at Ongoing, filters that group the table (drag them, or use Group by, up to two levels), a sortable table with a starting sort and a Due choice control. Add label filter and Remove label filter change the declared filters, which demonstrates view controls that come from data.
- Declare agent access (`agent.access: read`): on Toolbelt with the agent interface, AI agents may read SDK Explorer's screens, with the Forms token masked. Lifecycle shows the setting. Older Toolbelt ignores it.

## 0.2.1 — 2026-11-24
- SDK Explorer is now a portable plugin with no macOS dependency. Its icon examples use lucide icons instead of Finder icons.

## 0.2.0 — 2026-11-23
- Demonstrate SDK 0.3.5: Markdown, date/time, color, combobox and tag-pill form fields, and a queue table with sections, unread rows cleared on selection, drag between sections and ⌥↑/⌥↓ moves. Requires Toolbelt 0.3.9.
- Demonstrate SDK 0.3.11 on hosts that support it, with plain-text fallbacks elsewhere: an editable option list (rename in place, add, paste several, drag or ⌥↑ ⌥↓, remove, a color per item) on Forms, a Status tag key coloring each value, a rainbow dot in the Gallery's hues, and a notes timeline with an add-note composer and in-place editing on Output. Still runs on Toolbelt 0.3.9.

## 0.1.1 — 2026-11-12
- Require Toolbelt 0.3.1 for explained toolbar controls and adopt source-pinned release retries with serialized publication.

- Demonstrate segmented toolbar choices with accessible labels and option explanations.

- Demonstrate column-bound group summaries alongside trailing nested-group summaries using SDK 0.3.1 (Toolbelt 0.2.2+).

## 0.1.0 — 2026-11-11
- Non-interactive release PR preparation and verified CI publication through the shared SDK release tooling.

- Add the removable SDK Explorer with all public UI nodes, field types, decorated tables,
  dialogs, quick view, packaged assets and lifecycle preparation examples.
- Produce self-contained verified release packages and a machine-checked coverage inventory.
- Demonstrate negotiated optional-capability fallback, opaque payload/path APIs, and retry-safe managed data initialization through a declared migration.
- Add an optional native handoff counter scenario and executable fallback using the public SDK dev.4 contract.
