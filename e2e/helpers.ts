import { $, $$, browser, expect } from "@wdio/globals";

/** Kafka address as seen from the app (the e2e container reaches it as kafka:29092). */
export const KAFKA_BOOTSTRAP = process.env.KAFKA_BOOTSTRAP ?? "localhost:9092";
export const CLUSTER_NAME = "E2E Kafka";
/** The page a cluster opens on after it is selected or saved. */
export const HOME_PAGE = "Dashboard";

/** A name no other test run has used, so specs never collide. */
export function uniqueName(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}`;
}

/** A button by its visible text. Pass `within` to search inside a dialog/sheet. */
export function button(text: string, within?: ChainablePromiseElement) {
  return within ? within.$(`button=${text}`) : $(`button=${text}`);
}

/** The open shadcn dialog, alert dialog or sheet. */
export const openDialog = () => $('[data-slot="dialog-content"]');
export const openAlertDialog = () => $('[data-slot="alert-dialog-content"]');
export const openSheet = () => $('[data-slot="sheet-content"]');
/** The execution history table of the open action page. */
export const executionHistory = () => $('table[aria-label^="Execution history"]');
/** The open action page's side pane, which shows an opened execution. */
export const executionView = () => $('section[aria-label="Execution"]');

export async function expectToast(text: string) {
  await browser.waitUntil(
    async () => {
      for (const toast of await $$("[data-sonner-toast]")) {
        if ((await toast.getText()).includes(text)) return true;
      }
      return false;
    },
    { timeoutMsg: `No toast containing "${text}"` },
  );
}

/** Toasts sit over the bottom-right corner, where a page's last buttons can be. */
export async function waitForToastsToClear() {
  await browser.waitUntil(async () => (await $$("[data-sonner-toast]").length) === 0, {
    timeoutMsg: "Toasts did not go away",
  });
}

export async function goTo(page: "Dashboard" | "Topics" | "Consumer groups" | "Brokers" | "Actions" | "Data viz") {
  // A sheet or dialog that is still fading out covers the sidebar and would intercept the click.
  await openSheet().waitForExist({ reverse: true });
  await openDialog().waitForExist({ reverse: true });
  // Sidebar buttons also hold a shortcut hint ("Ctrl 2"), so match the label inside them.
  await $(`//*[@data-sidebar="menu-button"][.//span[normalize-space()="${page}"]]`).click();
  await expect($(`h1*=${page}`)).toBeDisplayed();
}

/** Opens the action editor for AWS Lambda, from the empty state or from the New action menu. */
export async function openNewAction() {
  if (await $("button*=New action").isExisting()) {
    await $("button*=New action").click();
    await $('[role="menuitem"]*=AWS Lambda').click();
  } else {
    await $("button*=AWS Lambda").click();
  }
  await expect(openSheet()).toBeDisplayed();
}

/** The execution-history badges of the open action page. WebdriverIO's `=text` selectors can't follow a descendant combinator. */
export const historyBadges = () => executionHistory().$("tbody").$$('[data-slot="badge"]');
export const historyBadge = (text: string) =>
  executionHistory().$("tbody").$(`.//*[@data-slot="badge"][normalize-space()="${text}"]`);
/** The status badge in the page title. */
export const statusBadge = (text: string) => $("h1").$(`.//*[@data-slot="badge"][normalize-space()="${text}"]`);

/** Hovers `element` and returns the tooltip it opens. Moves off the page title first, so a tooltip reopens. */
export async function hoverTooltip(element: ChainablePromiseElement) {
  await $("h1").moveTo();
  await element.moveTo();
  return $('[data-slot="tooltip-content"]');
}

export interface SeededAction {
  name: string;
  topic: string;
  endpoint: string;
  functionName: string;
}

/**
 * Saves an action on the E2E cluster through IPC, without a function folder. The editor asks for one from a
 * native picker that WebDriver can't drive.
 */
export async function seedAction(seed: SeededAction): Promise<void> {
  const error = await browser.execute(
    async (seed, clusterName) => {
      const { invoke } = (window as unknown as { __TAURI_INTERNALS__: TauriInternals }).__TAURI_INTERNALS__;
      try {
        const clusters = (await invoke("list_clusters")) as { id: string; name: string }[];
        const cluster = clusters.find((c) => c.name === clusterName);
        if (!cluster) return `No cluster named ${clusterName}`;
        await invoke("save_action", {
          action: {
            id: "",
            name: seed.name,
            clusterId: cluster.id,
            source: { topic: seed.topic, groupId: `kui-action-${Date.now().toString(36)}`, startFrom: "earliest" },
            executor: {
              kind: "localLambda",
              endpoint: seed.endpoint,
              functionName: seed.functionName,
              timeoutSecs: 900,
              concurrency: 1,
            },
          },
        });
        return null;
      } catch (e) {
        return String(e);
      }
    },
    seed,
    CLUSTER_NAME,
  );
  expect(error).toBeNull();
}

interface TauriInternals {
  invoke: (command: string, args?: Record<string, unknown>) => Promise<unknown>;
}

/** Creates `topic` from the Topics page and opens it. */
export async function createTopic(topic: string) {
  await goTo("Topics");
  await button("New topic").click();
  await $("#topic-name").setValue(topic);
  await button("Create", openDialog()).click();
  await expectToast(`Created ${topic}`);
  await openDialog().waitForExist({ reverse: true });
  await $(`span=${topic}`).click();
  await expect($(`h1*=${topic}`)).toBeDisplayed();
}

/** Produces each message from the open topic's Produce dialog, then closes it. */
export async function produceMessages(messages: readonly { key: string; value: string; }[]) {
  await button("Produce").click();
  for (const [i, { key, value }] of messages.entries()) {
    await $("#produce-key").clearValue();
    await $("#produce-key").setValue(key);
    await $("#produce-value").clearValue();
    await $("#produce-value").setValue(value);
    await button("Send", openDialog()).click();
    await expectToasts("Produced to partition", i + 1);
  }
  await browser.keys("Escape");
  await openDialog().waitForExist({ reverse: true });
}

export async function deleteTopic(topic: string) {
  await goTo("Topics");
  await $(`button[aria-label="Delete ${topic}"]`).click();
  await openAlertDialog().$('input[aria-label="Topic name"]').setValue(topic);
  await button("Delete", openAlertDialog()).click();
  await expect($(`span=${topic}`)).not.toBeExisting();
}

/** Waits for `count` toasts containing `text`; one dialog can raise the same toast several times. */
export async function expectToasts(text: string, count: number) {
  await browser.waitUntil(
    async () => {
      let found = 0;
      for (const toast of await $$("[data-sonner-toast]")) {
        if ((await toast.getText()).includes(text)) found++;
      }
      return found >= count;
    },
    { timeoutMsg: `Fewer than ${count} toasts containing "${text}"` },
  );
}

/** Saves a screenshot to e2e/artifacts for reviewing the UI by eye. */
export async function snapshot(name: string) {
  const { mkdirSync } = await import("node:fs");
  const dir = new URL("./artifacts/", import.meta.url).pathname;
  mkdirSync(dir, { recursive: true });
  await browser.saveScreenshot(`${dir}${name}.png`);
}

/**
 * Makes sure the E2E cluster exists and is selected. Specs run in separate app
 * sessions that share the app's data directory, so the cluster may already exist.
 */
export async function ensureCluster() {
  // Wait for the app to render one of its two start screens before deciding.
  // A selected cluster opens on its home page (Dashboard); a fresh app shows the welcome screen.
  await browser.waitUntil(
    async () => (await $(`h1=${HOME_PAGE}`).isExisting()) || (await $("button=Add cluster").isExisting()),
    { timeoutMsg: "The app showed neither the cluster home page nor the welcome screen" },
  );
  if (await $(`h1=${HOME_PAGE}`).isExisting()) return;

  const existing = $(`button=${CLUSTER_NAME}`);
  if (await existing.isExisting()) {
    await existing.click();
  } else {
    await addCluster(CLUSTER_NAME, KAFKA_BOOTSTRAP);
  }
  await expect($(`h1=${HOME_PAGE}`)).toBeDisplayed();
}

export async function addCluster(name: string, bootstrap: string) {
  // A dialog that is still fading out would intercept the click.
  await openDialog().waitForExist({ reverse: true });
  await button("Add cluster").click();
  await $("#cluster-name").setValue(name);
  await $("#cluster-bootstrap").clearValue();
  await $("#cluster-bootstrap").setValue(bootstrap);
  await button("Save", openDialog()).click();
  await expectToast(`Saved ${name}`);
}

/**
 * Commands that change a Kafka cluster or the saved cluster connections, or that
 * write a linked function's project files, run its code or start the Lambda Test Tool.
 * `save_setting` (UI preferences) and read-only commands are left out.
 * No comments inside the list: `security_tests.rs` parses it.
 */
export const CHANGING_COMMANDS = [
  "save_cluster",
  "delete_cluster",
  "create_topic",
  "delete_topics",
  "produce_message",
  "copy_messages",
  "generate_records",
  "delete_consumer_group",
  "install_update",
  "save_action",
  "delete_action",
  "import_actions",
  "start_action",
  "send_to_action",
  "stop_action",
  "clear_action_history",
  "pick_function_folder",
  "link_picked_function",
  "set_function_handler",
  "forget_function_project",
  "set_up_function",
  "start_test_tool",
  "stop_test_tool",
];

declare global {
  interface Window {
    __KUI_COMMANDS__?: string[];
  }
}

/** Every command the UI has sent since launch (or the last `clearCommands`). Needs a VITE_E2E=1 build. */
export function commandsSent(): Promise<string[]> {
  return browser.execute(() => window.__KUI_COMMANDS__ ?? []);
}

export async function clearCommands() {
  await browser.execute(() => {
    window.__KUI_COMMANDS__ = [];
  });
}

/** Fails if the UI sent any command that changes the cluster or the saved connections. */
export async function expectNoChangingCommands() {
  const changing = (await commandsSent()).filter((c) => CHANGING_COMMANDS.includes(c));
  expect(changing).toEqual([]);
}

type ChainablePromiseElement = ReturnType<typeof $>;
