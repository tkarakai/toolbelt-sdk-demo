const archive =
  "artifacts/toolbelt-sdk-demo-" +
  JSON.parse(await Bun.file("toolbelt.json").text()).version +
  "-portable.tar.gz";
import { $ } from "bun";
import { existsSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parsePackageManifest } from "@toolbelt/sdk/package";
const root = mkdtempSync(join(tmpdir(), "sdk-demo-package-"));
try {
  const pkg = join(root, "package"),
    data = join(root, "data");
  mkdirSync(pkg);
  mkdirSync(data);
  await $`tar -xzf ${archive} -C ${pkg}`;
  const m = parsePackageManifest(
    await Bun.file(join(pkg, "toolbelt.json")).json(),
  );
  const proc = Bun.spawn([process.execPath, join(pkg, "index.js")], {
    cwd: root,
    env: {
      PATH: "/usr/bin:/bin",
      HOME: root,
      TOOLBELT_PLUGIN: m.id,
      TOOLBELT_PLUGIN_VERSION: m.version,
      TOOLBELT_DATA_DIR: data,
      TOOLBELT_PACKAGE_ROOT: pkg,
    },
    stdin: "pipe",
    stdout: "pipe",
    stderr: "inherit",
    timeout: 10000,
  });
  const send = (m: unknown) => proc.stdin.write(JSON.stringify(m) + "\n");
  send({
    type: "hello",
    protocol: 3,
    plugin: { id: m.id },
    host: { name: "Clean package check", version: "0.20.0" },
    capabilities: [...m.capabilities.required, ...m.capabilities.optional],
  });
  let ids = 0;
  /** Sends an event; protocol 3 events carry an id and say who sent them. */
  const event = (surface: string, instance: string, name: string, payload?: unknown) => {
    const id = `check-${++ids}-${name}`;
    send({ type: "event", id, surface, instance, name, ...(payload !== undefined ? { payload } : {}), origin: instance === "person" ? "person" : "agent", ...(instance === "person" ? {} : { agent: "Package check" }) });
    return id;
  };
  let buffer = "",
    ready = false,
    deferred = false,
    prepared = false,
    declared = false,
    redeclared = false,
    agentView = false,
    floatingPanel = false,
    inView = false,
    agentData = false,
    navigated = false,
    pluginNavigated = false,
    previewed = false,
    recorded = false,
    reverted = false,
    linesCleared = false,
    linesSent = false,
    lineLeft = false,
    served = false,
    forgotten = false,
    selfCalled = false,
    notified = false,
    yoursTagged = false,
    changeHeard = false,
    summarized = false,
    alreadySo = false,
    pasted = false,
    recordsServed = false;
  /** Services: SDK Explorer's own calls to echo, relayed back to it as ToolBelt does (ToolBelt's id → its id). */
  const relayed = new Map<string, string>();
  let echoId = "";
  const results = new Map<string, { handled: boolean; error?: string; data?: unknown }>();
  let addId = "", goId = "", goPluginId = "", raiseId = "", reviewId = "", unchangedId = "", pasteId = "";
  const surfaces = m.screens.length + 1;
  const rendered = new Set<string>();
  const agent = "agent:package-check";
  for await (const bytes of proc.stdout) {
    buffer += new TextDecoder().decode(bytes);
    let at;
    while ((at = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, at);
      buffer = buffer.slice(at + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      // Protocol 3: declarations (views, actions, forms) arrive in hello; every event gets a result.
      if (msg.type === "hello")
        declared = msg.protocol === 3 && "screen:views" in (msg.declarations?.views ?? {}) && msg.declarations?.actions?.["add-item"]?.effect === "write" && msg.declarations?.forms?.["item-pane"]?.effect === "write" &&
          msg.declarations?.actions?.["item-raise"]?.preview === true && msg.declarations?.forms?.["item-pane"]?.fields?.priority?.agent === false &&
          // Per-record history: a revertible action, and the snapshot exclusion.
          msg.declarations?.actions?.["item-raise"]?.revert === true && msg.declarations?.history?.exclude?.[0] === "cache" &&
          // Dialogs that ask: a previewed destructive submit; a field agents read a description of.
          msg.declarations?.actions?.["ask-confirm"]?.preview === true && typeof msg.declarations?.forms?.preferences?.fields?.labels?.describe === "string";
      if (msg.type === "ready") {
        ready = true;
        // The screen in view (`in-view`): the floating bar's suggestion names it.
        send({ type: "in-view", view: { plugin: "package-check", name: "Package check", screen: "main", title: "Main" } });
        for (const s of m.screens)
          send({ type: "open", surface: `screen:${s.id}`, instance: "person" });
        send({ type: "open", surface: "floating", instance: "person" });
        send({ type: "open", surface: "screen:views", instance: agent });
        send({ type: "open", surface: "screen:actions", instance: agent });
        // Services: another plugin calls echo, then ToolBelt asks echo to forget it.
        send({ type: "service-call", id: "check-echo", service: "echo", method: "echo", params: { text: "Hi" }, caller: { plugin: "package-check", name: "Package check", repo: "example/package-check" } });
        // Record facets: another plugin reads a fixture record.
        send({ type: "service-call", id: "check-records", service: "records", method: "get", params: { id: "rent" }, caller: { plugin: "package-check", name: "Package check", repo: "example/package-check" } });
      }
      // SDK Explorer uses its own echo: ToolBelt passes the call back to it, naming it as the caller.
      if (msg.type === "service-call") {
        const id = `relay-${msg.id}`;
        relayed.set(id, msg.id);
        send({ type: "service-call", id, service: msg.service, method: msg.method, params: msg.params, caller: { plugin: m.id, name: m.name, repo: m.repo } });
      }
      // Change signals (services.changes): echo tells its caller, from inside the call it answers
      // (tagged with that call: yours); ToolBelt passes it back to SDK Explorer as echo's consumer.
      if (msg.type === "service-notify") {
        if (msg.call && relayed.has(msg.call) && msg.caller?.plugin === m.id && msg.ids?.length === 1) {
          yoursTagged = true;
          send({ type: "service-change", service: "echo", ids: msg.ids, yours: true });
        }
        if (msg.call === undefined && msg.caller === undefined && msg.ids?.join() === "fixture-1,fixture-2") notified = true;
      }
      if (msg.type === "service-result") {
        if (relayed.has(msg.id)) send({ ...msg, id: relayed.get(msg.id) });
        if (msg.id === "check-echo") {
          served = msg.ok && msg.data?.text === "Hi" && msg.data?.caller?.plugin === "package-check";
          send({ type: "service-forget", id: "check-forget", service: "echo", caller: { plugin: "package-check", name: "Package check", repo: "example/package-check" } });
        }
        if (msg.id === "check-forget") forgotten = msg.ok;
        if (msg.id === "check-records") recordsServed = msg.ok && msg.data?.id === "rent" && msg.data?.facets?.status?.state === "open" && msg.data?.facets?.dates?.[0]?.kind === "due";
      }
      if (msg.type === "render") {
        if (msg.instance === "person") rendered.add(msg.surface);
        if (msg.surface === "screen:services" && msg.instance === "person" && JSON.stringify(msg.tree).includes('"label":"yours"')) changeHeard = true;
        // Asking from the bar grows it into a panel with the answer.
        if (msg.surface === "floating" && msg.tree.mode === "panel" && JSON.stringify(msg.tree).includes("A canned answer"))
          floatingPanel = true;
        if (msg.surface === "floating" && msg.tree.suggestions?.some((s: { id: string; meta?: string }) => s.id === "floating-page-view" && s.meta === "Package check · Main"))
          inView = true;
        if (rendered.size === surfaces && !deferred) {
          deferred = true;
          // An agent's search is applied by the SDK to its own instance only.
          event("screen:views", agent, "search", { query: "guide" });
          // A label filter changes the declaration: the SDK sends it again.
          event("screen:views", "person", "add-label", { rowId: "view-from-data" });
          event("floating", "person", "floating-ask", { composer: "floating-ask", text: "Hello" });
          // An agent's write returns the new item's id; navigation is tagged with its event.
          addId = event("screen:actions", agent, "add-item", { rowId: "effects" });
          goId = event("screen:actions", "person", "go-views", { rowId: "results" });
          // Another plugin's screen (navigate.plugins): Show on Views by plugin id names SDK Explorer's manifest id.
          goPluginId = event("screen:actions", "person", "go-views-plugin", { rowId: "results" });
          // An approval preview: prose and a change mark on the row pane's Priority field.
          send({ type: "preview", id: "preview-raise", surface: "screen:actions", instance: agent, name: "item-raise", payload: { rowId: "i1" }, origin: "agent", agent: "Package check" });
          // Per-record history: the person's change carries its record, which a revert puts back.
          raiseId = event("screen:actions", "person", "item-raise", { rowId: "i1" });
          // Lines: the tab sends its samples; a line's `leaves` button (surface "lines") navigates to its row.
          event("screen:lines", "person", "lines-send", { rowId: "lines-about" });
          echoId = event("screen:services", "person", "services-echo", { rowId: "services-echo" });
          event("screen:services", "person", "services-notify", { rowId: "services-changes" });
          reviewId = event("lines", "person", "line-review", { rowId: "ln-deploy" });
          // An event that finds things as it wants them answers unchanged (event.unchanged): i3 is done already.
          unchangedId = event("screen:actions", "person", "item-done", { rowId: "i3" });
          // A pasted list (ui.composer-lines) adds an item per line.
          pasteId = event("screen:actions", "person", "add-lines", { composer: "items-paste", text: "First pasted\nSecond pasted" });
          // Dialogs that ask: the agent picks an answer; the approval's summary says what was picked (agent.summary-choices).
          event("screen:actions", agent, "ask-open");
          event("screen:actions", agent, "field", { form: "ask-form", field: "under", value: "delete" });
          send({ type: "preview", id: "preview-ask", surface: "screen:actions", instance: agent, name: "ask-confirm", origin: "agent", agent: "Package check" });
          event("screen:lifecycle", "person", "defer");
          send({ type: "prepare", requestId: "blocked", reason: "upgrade" });
        }
      }
      if (msg.type === "view" && msg.instance === agent && msg.view.search === "guide")
        agentView = true;
      if (msg.type === "declarations" && "label-size" in (msg.declarations.views["screen:views"]?.filters ?? {}))
        redeclared = true;
      if (msg.type === "result") {
        results.set(msg.id, msg);
        if (msg.id === echoId) selfCalled = msg.handled && msg.data?.answer?.caller?.plugin === m.id;
        if (msg.id === unchangedId) alreadySo = msg.handled && msg.unchanged === true;
        if (msg.id === pasteId) pasted = msg.handled && (msg.data as { ids?: unknown[] })?.ids?.length === 2;
        if (msg.id === addId && msg.handled && typeof (msg.data as { id?: unknown })?.id === "string") agentData = true;
        const record = msg.records?.[0];
        if (msg.id === raiseId && record?.field === "Priority" && record.from === "Normal" && record.to === "High") {
          recorded = true;
          send({ type: "revert", id: "revert-raise", record: { ...record, kind: "change", at: Date.now(), seq: 1, name: "item-raise", surface: "screen:actions" }, origin: "person" });
        }
        if (msg.id === "revert-raise") {
          results.delete(msg.id);
          reverted = msg.handled && !msg.error && record?.from === "High" && record.to === "Normal";
        }
      }
      if (msg.type === "preview" && msg.id === "preview-raise")
        previewed = String(msg.text).startsWith("Raises **Water the fixture plant**") && msg.marks?.[0]?.kind === "change" && msg.marks[0].field === "priority" && msg.marks[0].to === "High";
      if (msg.type === "preview" && msg.id === "preview-ask")
        summarized = msg.summary?.verb === "Delete" && msg.summary?.choices?.[0]?.answer === "Delete them too" && msg.summary.choices[0].items?.length === 3;
      if (msg.type === "navigate" && msg.event === goId && msg.screen === "views") navigated = true;
      if (msg.type === "navigate" && msg.event === goPluginId && msg.screen === "views" && msg.plugin === m.id && msg.select === "t2") pluginNavigated = true;
      // Lines start empty; once sent, every line carries its row's id and the destructive button is still in the message (the host drops it).
      if (msg.type === "lines") {
        if (!msg.lines.length && !linesSent) linesCleared = true;
        else if (msg.lines.length === 8 && msg.lines.every((l: { screen?: string }) => l.screen === "lines")) linesSent = true;
      }
      if (msg.type === "navigate" && msg.event === reviewId && msg.screen === "lines" && msg.select === "ln-deploy") lineLeft = true;
      if (msg.type === "prepared" && msg.requestId === "blocked") {
        if (msg.ready) throw Error("Expected deferral");
        event("screen:lifecycle", "person", "defer");
        send({ type: "prepare", requestId: "ready", reason: "upgrade" });
      }
      if (msg.type === "prepared" && msg.requestId === "ready") {
        if (!msg.ready) throw Error("Expected readiness");
        prepared = true;
        send({ type: "shutdown" });
        proc.stdin.end();
      }
    }
  }
  if (
    (await proc.exited) !== 0 ||
    !ready ||
    !prepared ||
    rendered.size !== surfaces ||
    !declared ||
    !redeclared ||
    !agentView ||
    !floatingPanel ||
    !inView ||
    !agentData ||
    !navigated ||
    !pluginNavigated ||
    !previewed ||
    !recorded ||
    !reverted ||
    !linesCleared ||
    !linesSent ||
    !lineLeft ||
    !served ||
    !forgotten ||
    !selfCalled ||
    !notified ||
    !yoursTagged ||
    !changeHeard ||
    !summarized ||
    !alreadySo ||
    !pasted ||
    !recordsServed ||
    !existsSync(join(data, "cache", "summary.json")) ||
    results.size !== ids ||
    [...results.values()].some((r) => r.error)
  )
    throw Error("Demo clean package contract failed");
  console.log(
    `Clean demo package: protocol 3 declarations, a result for each of ${ids} events, an agent's write returning data, an approval preview with a mark, an approval summary with what its dialog picked, an unchanged result, a pasted list, a record put back by a revert, the snapshot-excluded cache, tagged navigation (also to a screen by plugin id), lines (empty at start, the samples once sent, a leaves button navigating to its row), echo (a caller's call, a forget and SDK Explorer calling itself), a record with facets from records, change signals (fixture ids sent, echo's own tagged with its call and heard back as yours), views in an agent instance, redeclaration, all screens and the floating window (bar to panel, the screen in view), prepare deferral/retry, shutdown pass.`,
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}
