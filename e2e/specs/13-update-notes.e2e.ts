import { browser, expect } from "@wdio/globals";

import { button, clearCommands, commandsSent, ensureCluster, openDialog } from "../helpers.js";

declare global {
  interface Window {
    __KUI_OFFER_UPDATE__?: (update: {
      version: string;
      currentVersion: string;
      notes: string | null;
      prerelease: boolean;
    }) => void;
    __pwned?: boolean;
  }
}

/** The shape release-please writes, plus markup that must stay text. */
const NOTES = [
  "### Added",
  "",
  "* **actions:** run messages through `Lambda` handlers ([d9df18f](https://github.com/tructn/kui/commit/d9df18f))",
  "* **privacy:** hide cluster names on screen ([#47](https://github.com/tructn/kui/issues/47))",
  "",
  "",
  "### Fixed",
  "",
  '* **deps:** update cookie <img src="x" onerror="window.__pwned = true">',
].join("\n");

/** A real update needs a signed GitHub release, so the e2e build offers one directly. */
describe("Update release notes", () => {
  before(async () => {
    await ensureCluster();
    await clearCommands();
    await browser.execute((notes) => {
      if (!window.__KUI_OFFER_UPDATE__) throw new Error("Not a VITE_E2E build");
      window.__KUI_OFFER_UPDATE__({ version: "9.9.9", currentVersion: "0.3.0", notes, prerelease: false });
    }, NOTES);
    await expect(openDialog()).toBeDisplayed();
  });

  const notes = () => openDialog().$('[aria-label="Release notes"]');

  it("renders the changelog as Markdown, not raw syntax", async () => {
    await expect(openDialog()).toHaveText(expect.stringContaining("KUI 9.9.9 is available"));
    await expect(notes().$("h4=Added")).toBeDisplayed();
    await expect(notes().$("h4=Fixed")).toBeDisplayed();
    await expect(notes().$$("li")).toBeElementsArrayOfSize(3);
    await expect(notes().$("strong=actions:")).toBeDisplayed();
    await expect(notes().$("code=Lambda")).toBeDisplayed();
    await expect(notes().$("span=d9df18f")).toHaveAttribute("title", "https://github.com/tructn/kui/commit/d9df18f");

    const shown = await notes().getText();
    for (const syntax of ["###", "**", "`", "](https://"]) expect(shown).not.toContain(syntax);
  });

  it("keeps HTML in the notes as text, and links don't navigate", async () => {
    await expect(notes().$("li*=deps:")).toHaveText(expect.stringContaining('<img src="x"'));
    const { pwned, images, anchors } = await browser.execute(() => {
      const region = document.querySelector('[aria-label="Release notes"]');
      return {
        pwned: "__pwned" in window,
        images: region?.querySelectorAll("img").length ?? -1,
        anchors: region?.querySelectorAll("a").length ?? -1,
      };
    });
    expect(pwned).toBe(false);
    expect(images).toBe(0);
    expect(anchors).toBe(0);
  });

  it("closes with Later without installing", async () => {
    await button("Later", openDialog()).click();
    await openDialog().waitForExist({ reverse: true });
    expect(await commandsSent()).not.toContain("install_update");
  });
});
