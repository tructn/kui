import { $, browser, expect } from "@wdio/globals";

import { freePort, startFakeTestTool, recordKeys, type FakeTestTool } from "../fake-test-tool.js";
import {
  button,
  createTopic,
  deleteTopic,
  ensureCluster,
  executionView,
  expectToast,
  goTo,
  historyBadge,
  historyBadges,
  hoverTooltip,
  openAlertDialog,
  produceMessages,
  seedAction,
  snapshot,
  statusBadge,
  uniqueName,
  waitForToastsToClear,
} from "../helpers.js";

/** Actions: a topic's messages invoke a local Lambda function, here behind a fake Test Tool the user "started". */
describe("Actions", () => {
  const topic = uniqueName("e2e.action");
  const name = uniqueName("Order processor");
  const functionName = "OrderProcessor";
  const startButton = () => $(`button[aria-label="Stream ${name}"]`);
  let port: number;
  let testTool: FakeTestTool | undefined;

  before(async () => {
    port = await freePort();
    await ensureCluster();
  });

  after(async () => {
    await testTool?.close();
  });

  it("starts from a topic with messages on it", async () => {
    await createTopic(topic);
    await produceMessages(["order-1", "fail-2"].map((key) => ({ key, value: `{"orderId":"${key}"}` })));
  });

  it("says when the function isn't running, since KUI doesn't run it", async () => {
    await seedAction({ name, topic, endpoint: `http://127.0.0.1:${port}`, functionName });
    await goTo("Actions");
    await $(`button=${name}`).click();
    await expect(startButton()).toBeDisplayed();

    const tooltip = await hoverTooltip(startButton());
    await expect(tooltip).toHaveText(expect.stringContaining("Nothing is listening"));
    await expect(tooltip).toHaveText(expect.stringContaining("dotnet lambda-test-tool start"));
  });

  it("notices when the user starts the Test Tool", async () => {
    testTool = await startFakeTestTool(functionName, port);
    const tooltip = await hoverTooltip(startButton());
    // The endpoint is re-checked every 5s.
    await expect(tooltip).toHaveText(expect.stringContaining("The Lambda Test Tool is running"), { wait: 15_000 });
    await snapshot("action-ready");
  });

  it("sends the function every message and shows each result", async () => {
    const events = testTool?.events ?? [];
    await startButton().click();
    await expect(statusBadge("Processing")).toBeExisting();
    await browser.waitUntil(async () => (await historyBadges().length) === 2, {
      timeoutMsg: "The history did not show both executions",
    });
    await expect(historyBadge("Succeeded")).toBeExisting();
    await expect(historyBadge("Handler error")).toBeExisting();

    // Each message arrives as its own MSK event, with the key base64-encoded the way AWS sends it.
    expect(events.map(recordKeys).sort()).toEqual([["fail-2"], ["order-1"]]);
    expect(events.every((e) => JSON.stringify(e).includes(`"${topic}-`))).toBe(true);

    await $("td=order-1").click();
    await expect(executionView().$("pre*=handled")).toBeExisting();
    await $("td=fail-2").click();
    await expect(executionView().$("p*=Rejected fail-2")).toBeExisting();
    await snapshot("action-history");
  });

  it("stops, keeping its history", async () => {
    await $(`button[aria-label="Stop ${name}"]`).click();
    await expect(statusBadge("Stopped")).toBeExisting();
    await expect(historyBadges()).toBeElementsArrayOfSize(2);
    await expect($("#action-name")).toBeEnabled();
  });

  it("deletes the action, then its topic", async () => {
    await waitForToastsToClear();
    await $(`button[aria-label="Delete ${name}"]`).click();
    await button("Delete", openAlertDialog()).click();
    await expectToast(`Deleted ${name}`);
    await expect($(`button=${name}`)).not.toBeExisting();
    await expect($("h2=Run your local code on every Kafka message")).toBeDisplayed();

    await deleteTopic(topic);
  });
});
