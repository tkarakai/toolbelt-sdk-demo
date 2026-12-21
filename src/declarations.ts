// Protocol 3 declarations: every action id SDK Explorer's trees and toasts use, and every form, with
// what it does. ToolBelt refuses a render that uses anything undeclared, journals `write`, `external`
// and `destructive` events (and fields of `write` forms), and asks the person before an agent runs
// anything but `view`. Every effect here is harmless: data is in memory or the demo's counter file.
// `revertible: true`: the action's records can be reverted later (`onRevert`, per-record history).
import type {ActionDeclaration,FormDeclaration} from '@toolbelt/sdk';

export const ACTIONS={
 // Shared toolbar and the fixture dialog.
 increment:{effect:'write',describe:'Adds one to the demo counter and the sidebar badge'},
 'open-dialog':{effect:'view'},
 copy:{effect:'view',describe:'Copies a fixed fixture text'},
 toast:{effect:'view',describe:'Shows a toast with an Undo button'},
 undo:{effect:'write',describe:'Puts the counter back to what it was when the toast was shown'},
 'save-dialog':{effect:'view',describe:'Closes the fixture dialog; nothing is saved'},
 // Tables.
 inspect:{effect:'view',describe:'Shows a toast naming the row'},
 'choose-target':{effect:'view',describe:'Shows a toast naming the chosen target'},
 destructive:{effect:'destructive',describe:'Pretends to reset the fixture; nothing changes'},
 disabled:{effect:'view'},
 bulk:{effect:'view',describe:'Shows a toast naming the checked rows'},
 'queue-up':{effect:'write'},
 'queue-down':{effect:'write'},
 'queue-unread':{effect:'write'},
 // Tables › Bills: the overdue bill's drawer buttons (fixtures: nothing is paid or scheduled).
 'bill-pay':{effect:'write',describe:'Marks Mobile phone, the overdue bill, paid. A fixture: nothing is paid'},
 'bill-unpay':{effect:'write',describe:'Marks Mobile phone unpaid again, so it is overdue'},
 'bill-remind':{effect:'write',describe:'Sets a fixture reminder for Mobile phone tomorrow, or cancels the one set; nothing is scheduled'},
 'bill-transfer':{effect:'view',describe:'Copies a fixture account number to pay Mobile phone by bank transfer; nothing is paid'},
 'queue-more':{effect:'view',describe:'The Done section’s Show older button: shows 4 more older done fixtures, in this copy of the screen only.'},
 // Views.
 'add-label':{effect:'write',describe:'Adds the next label kind as a filter (saved with the counter)'},
 'remove-label':{effect:'write',describe:'Removes the last label filter'},
 'lock-view':{effect:'write',describe:'Locks or unlocks the Views tab: while locked, every view change there is refused'},
 // Output.
 append:{effect:'write'},
 'add-note':{effect:'write'},
 'edit-note':{effect:'write'},
 'delete-note':{effect:'destructive'},
 // Lifecycle.
 'handoff-count':{effect:'write',describe:'Counts an event; never focuses another app'},
 defer:{effect:'write',describe:'Makes upgrade preparation report not ready, or ready again'},
 'clear-badge':{effect:'write'},
 'string-badge':{effect:'write'},
 // Actions: one of every effect, a split button, a draft dialog, rows with a pane, results.
 'toggle-tip':{effect:'view',describe:'Shows or hides a tip in this instance only'},
 'add-item':{effect:'write',describe:'Adds a fixture item and returns its id'},
 'add-three':{effect:'write',describe:'Adds three fixture items and returns their ids',preview:true},
 'new-item':{effect:'view',describe:'Opens the New item dialog in this instance'},
 'save-item':{effect:'write',describe:'Adds the dialog’s item and returns its id'},
 'open-guide':{effect:'external',describe:'Says which page of the SDK guide it would open; opens nothing'},
 'clear-items':{effect:'destructive',describe:'Removes every fixture item (Undo in the toast restores them)',revertible:true},
 'undo-clear':{effect:'write'},
 'restore-samples':{effect:'write',agent:false},
 'item-done':{effect:'write',revertible:true},
 'item-reopen':{effect:'write',revertible:true},
 // Declared revertible so its records offer Revert, which SDK Explorer always refuses (a demo).
 'item-rename':{effect:'write',describe:'Renames the item to the text given',revertible:true},
 'item-copy':{effect:'view',describe:'Copies the item’s title'},
 'item-copy-id':{effect:'view',describe:'Copies the item’s id'},
 'item-delete':{effect:'destructive',preview:true,revertible:true},
 'item-new-code':{effect:'write',describe:'Gives the item a new fixture share code (sensitive: history shows it masked)',revertible:true},
 // Approval previews (`onPreview`): marks on the pane's fields, and every way a preview falls back.
 'item-raise':{effect:'write',describe:'Raises the item’s priority one step (Low → Normal → High)',preview:true,revertible:true},
 'item-add-note':{effect:'write',describe:'Gives an item without a note the fixture note “A fixture note.”',preview:true,revertible:true},
 'item-clear-note':{effect:'write',describe:'Clears the item’s note',preview:true,revertible:true},
 'preview-decline':{effect:'write',describe:'Counts a run in the Approval previews card; its preview declines with a reason',preview:true},
 'preview-slow':{effect:'write',describe:'Counts a run in the Approval previews card. Its preview takes 3 s, so ToolBelt shows this line instead',preview:true},
 'preview-none':{effect:'write',describe:'Counts a run in the Approval previews card. Its preview returns null, so ToolBelt shows this line',preview:true},
 'items-done':{effect:'write',revertible:true},
 'add-lines':{effect:'write',describe:'Adds an item per line of the text (a pasted list: at most 20) and returns their ids'},
 // Dialogs that ask: a question with no default before a delete, and an approval that shows the answer.
 'ask-open':{effect:'view',describe:'Opens the Delete project dialog in this instance'},
 'ask-confirm':{effect:'destructive',describe:'Deletes the fixture project, and its items too when the dialog says so',preview:true},
 'ask-restore':{effect:'write',describe:'Puts the fixture project and its items back as they started'},
 'go-views':{effect:'view',describe:'Shows the Views tab with an overdue task selected'},
 // Another plugin's screen (`navigate.plugins`, optional): by SDK Explorer's own id, and by an id nobody has.
 'go-views-plugin':{effect:'view',describe:'Shows the Views tab with an overdue task selected, naming SDK Explorer by its plugin id as another plugin would'},
 'go-missing-plugin':{effect:'view',describe:'Asks ToolBelt to show a screen of a plugin nobody has; ToolBelt logs why and nothing moves'},
 'fail-on-purpose':{effect:'view',describe:'Fails with an error; nothing changes'},
 decline:{effect:'view',describe:'Answers not handled; nothing changes'},
 // Lines (`ui.lines`): the tab's controls, and the buttons its sample lines carry. A line's button must be
 // declared and not destructive: ToolBelt drops Delete backup (`line-delete`) from the line that names it.
 'lines-send':{effect:'write',describe:'Sends the sample lines to the menu bar popover (fixtures; a restart clears them)'},
 'lines-clear':{effect:'write',describe:'Clears SDK Explorer’s lines from the popover'},
 'lines-restore':{effect:'write',describe:'Puts every Lines fixture back to open'},
 'line-done':{effect:'write',describe:'Marks the Lines fixture done, which ends its line; the toast’s Undo reopens it'},
 'line-snooze':{effect:'write',describe:'Snoozes the Lines fixture, which ends its line'},
 'line-undo':{effect:'write',describe:'Reopens the fixture Done just closed'},
 'line-review':{effect:'view',describe:'Shows the Lines tab with the fixture selected and its Review dialog open'},
 'line-delete':{effect:'destructive',describe:'Removes the Lines fixture from the table until Restore fixtures'},
 // Actions, Swipe actions card (`ui.row-swipe`): row actions a swipe reveals on touch screens; each is also in the row's menu.
 'swipe-start':{effect:'write',describe:'Moves the swipe fixture to Working'},
 'swipe-reopen':{effect:'write',describe:'Moves the done swipe fixture back to the Inbox'},
 'swipe-flag':{effect:'write',describe:'Flags the swipe fixture'},
 'swipe-unflag':{effect:'write',describe:'Removes the swipe fixture’s flag'},
 'swipe-done':{effect:'write',describe:'Marks the swipe fixture done'},
 'swipe-snooze':{effect:'write',describe:'Snoozes the swipe fixture'},
 'swipe-delete':{effect:'destructive',describe:'Removes the swipe fixture from the table until Restore fixtures'},
 'swipe-archive':{effect:'write',describe:'Archives the swipe fixture, which leaves the table until Restore fixtures'},
 'swipe-restore':{effect:'write',describe:'Puts every swipe fixture back as it started'},
 // Services (`services`): each calls a service through ToolBelt and lists the outcome on the tab.
 // Echo is SDK Explorer's own; nothing leaves SDK Explorer.
 'services-echo':{effect:'write',describe:'Calls SDK Explorer’s own echo service with the Text to send; echo counts the call for its caller'},
 'services-busy':{effect:'write',describe:'Calls echo with busy: true, which echo refuses as busy'},
 'services-invalid':{effect:'write',describe:'Calls echo with { text: 42 }, which echo refuses as invalid'},
 'services-large':{effect:'write',describe:'Calls echo with params over 1 MiB, which are refused as too-large'},
 'services-unknown':{effect:'write',describe:'Calls a method echo doesn’t have (shout), which fails as unknown'},
 'services-undeclared':{effect:'write',describe:'Calls a service the manifest doesn’t list in services.uses, which ToolBelt refuses as undeclared'},
 'services-missing':{effect:'write',describe:'Calls explorer-missing, which no plugin provides, so it fails as unavailable'},
 // Change signals (`services.changes`): SDK Explorer, as echo's provider, tells echo's consumers (itself among them) that fixture ids changed.
 'services-notify':{effect:'write',describe:'Tells echo’s consumers that fixture-1 and fixture-2 changed (a change signal with fixture ids)'},
 'services-notify-all':{effect:'write',describe:'Tells echo’s consumers that anything may have changed (a change signal without ids)'},
 'services-notify-twice':{effect:'write',describe:'Sends two change signals at once, which ToolBelt merges into one change for each consumer'},
 // Records (record facets): moves of the records service's fixtures, each notifying records' consumers. Nothing leaves SDK Explorer.
 'facet-open':{effect:'write',describe:'Sets the fixture record’s status to open (the payment was reversed or is owed again)'},
 'facet-succeed':{effect:'write',describe:'Sets the fixture record’s status to succeeded (paid)'},
 'facet-fail':{effect:'write',describe:'Sets the fixture record’s status to failed (written off)'},
 'facet-cancel':{effect:'write',describe:'Sets the fixture record’s status to canceled (no longer owed)'},
 'facet-upcoming':{effect:'write',describe:'Sets the fixture record’s phase to upcoming'},
 'facet-active':{effect:'write',describe:'Sets the fixture record’s phase to active'},
 'facet-ended':{effect:'write',describe:'Sets the fixture record’s phase to ended'},
 'facet-on':{effect:'write',describe:'Turns the car fixture’s Service due condition on'},
 'facet-off':{effect:'write',describe:'Turns the car fixture’s Service due condition off (serviced)'},
 'facet-unknown':{effect:'write',describe:'Makes the car fixture’s Service due condition unknown (no odometer reading)'},
 'facet-later':{effect:'write',describe:'Moves the fixture record’s date a week later'},
 'facet-earlier':{effect:'write',describe:'Moves the fixture record’s date a week earlier'},
 'facet-archive':{effect:'write',describe:'Archives the fixture record'},
 'facet-unarchive':{effect:'write',describe:'Brings the archived fixture record back'},
 'facet-delete':{effect:'destructive',describe:'Deletes the fixture record: records.get answers null for it until Restore'},
 'facet-restore':{effect:'write',describe:'Brings the deleted fixture record back'},
 'facets-reset':{effect:'write',describe:'Puts every fixture record back as it started'},
 'linked-reread':{effect:'write',describe:'Reads the linked record again and reconciles the linked item with it'},
 'linked-missed':{effect:'write',describe:'Turns Missed signals on or off: while on, change signals are ignored until the next Re-read'},
 'linked-reset':{effect:'write',describe:'Starts the link over: a fresh item, the record’s default policy and an empty memory'},
 // Forms, Dialogs and the keyboard card: two fixture dialogs, each instance's draft saved only in memory.
 'kbd-payment-open':{effect:'view',describe:'Opens the Edit payment dialog in this instance'},
 'kbd-payment-save':{effect:'write',describe:'Keeps the Edit payment dialog’s fixture payment (name, payee, category, note) in memory'},
 'kbd-labels-open':{effect:'view',describe:'Opens the Label fixture dialog in this instance, its Labels field focused'},
 'kbd-labels-save':{effect:'write',describe:'Keeps the Label fixture dialog’s fixture labels in memory'},
 // Formats (Language & region): the formatted line in the menu bar popover.
 'formats-line':{effect:'write',describe:'Sends or clears a line written with formatMoney and formatDateTime, sent again when the preferences change'},
 // Floating window: agents act on screens only, so these are the person's (`agent: false` keeps
 // them out of agents' lists of each screen's actions).
 'floating-ask':{effect:'view',agent:false},
 'floating-new':{effect:'view',agent:false},
 'floating-page-form':{effect:'view',agent:false},
 'floating-page-list':{effect:'view',agent:false},
 'floating-page-view':{effect:'view',agent:false},
 'floating-busy':{effect:'view',agent:false},
 'floating-steps':{effect:'view',agent:false},
 'floating-earlier':{effect:'view',agent:false},
 'floating-pick':{effect:'view',agent:false},
 'floating-recent-1':{effect:'view',agent:false},
 'floating-recent-2':{effect:'view',agent:false},
} satisfies Record<string,ActionDeclaration>;

export const FORMS={
 /** Forms: every field saves as it changes. */
 preferences:{effect:'write',fields:{
  // What a label doesn't say, for agents (ToolBelt newer than 0.34.0 gives it in the map), by tag ids.
  labels:{describe:'Tags: priority (High, Medium or Low), area (Docs or any text), flag (no value: marks it flagged), status (Todo, Doing or Done). Fixtures only.'},
  type:{describe:'Tag type: Bug, Feature or Chore. Always exactly one: change it, never clear it. Fixtures only.'},
  repeat:{describe:'A repeat rule as text ("every 2 weeks on Monday"), or settled: a new one each time the last is settled. Fixtures only.'},
 }},
 /** The Forms body's segmented control: plugin state, not a view control. */
 mode:{effect:'write'},
 /** The fixture dialog's note: a draft nothing saves. */
 'dialog-form':{effect:'view'},
 /** The New item dialog's draft, per instance until Save. */
 'item-draft':{effect:'view'},
 /** A fixture item's row pane: each field saves as it changes. Priority is the person's: agents use Raise priority. */
 'item-pane':{effect:'write',fields:{priority:{agent:false,describe:'Use Raise priority (item-raise), which shows a preview before you allow it.'}}},
 'floating-form':{effect:'write'},
 /** The Services tab's text for Call echo: a draft only the next call reads. */
 'echo-form':{effect:'view'},
 /** The Records tab's link policy: each rule saves as it changes, and the item reconciles at once. */
 'link-policy':{effect:'write',fields:{
  record:{describe:'Which fixture record the item is linked to: rent, passport, birthday, car, lease or broken. Changing it starts a new link.'},
  outcomes:{describe:'Tags outcome: succeeded, failed, canceled. The item follows the record’s status when it is one of these.'},
  cancel:{describe:'Tags when: archived, deleted, ended. The item is dropped when the record is archived, deleted or its phase ended.'},
 }},
 /** The Records tab's linked item, changed by hand: the policy leaves such changes alone. */
 'linked-item':{effect:'write',fields:{outcome:{describe:'open, succeeded (Done), failed or canceled (Dropped), set by hand'},due:{describe:'A date, YYYY-MM-DD, set by hand; empty clears it'}}},
 /** The Formats tab's money and number fields: fixtures, kept in memory. */
 'formats-form':{effect:'write',fields:{amount:{describe:'An amount and currency (EUR, USD, GBP, JPY, HUF or KWD), such as "1234.50 EUR". Fixture only.'},distance:{describe:'A distance in km, 0 to 1000, one decimal. Fixture only.'}}},
 /** The Edit payment and Label fixture dialogs' drafts, per instance until Save. */
 'kbd-payment-form':{effect:'view'},
 'kbd-labels-form':{effect:'view'},
 /** The Delete project dialog's question: a draft until Delete project. */
 'ask-form':{effect:'view'},
} satisfies Record<string,FormDeclaration>;

export type ActionId=keyof typeof ACTIONS;
