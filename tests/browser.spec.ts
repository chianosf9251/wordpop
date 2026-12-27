import { test, expect } from "@playwright/test";
test("diagnostic, notebook, progress, backup and retry", async ({
  page: p,
  browser,
  baseURL,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  const btn = (name: string) => p.getByRole("button", { name, exact: true }),
    input = p.getByLabel("Your answer");
  await p.goto("./");
  await expect(input).toBeVisible();
  await expect(p.locator("body")).not.toContainText("colander");
  await btn("Save").click();
  await input.fill("colander");
  await input.press("Enter");
  await expect(btn("Next")).toBeVisible();
  await p.reload();
  await expect(p.getByRole("status")).toContainText("Correct!");
  await btn("Next").press("Enter");
  await btn("中文提示").click();
  await expect(p.getByText("擰乾")).toBeVisible();
  await input.fill("wring out");
  await input.press("Enter");
  await expect(p.getByRole("status")).toContainText("Correct with help");
  await btn("Next").click();
  for (const answer of [
    "",
    "cost extra",
    "pull over",
    "walk me through",
    "glare",
    "box up",
    "recheck",
    "shrug",
  ]) {
    await expect(input).toBeVisible();
    if (answer) {
      await input.fill(answer);
      await input.press("Enter");
    } else await btn("Skip").click();
    await btn("Next").click();
  }
  await expect(p.getByText("Target · 8")).toBeVisible();
  await btn("Retry missed").click();
  await expect(p.getByText("Card 1 of 2")).toBeVisible();
  await p.goto("./#/progress");
  await expect(p.getByText("9 / 10")).toBeVisible();
  await expect(p.getByText("80% · 8/10").first()).toBeVisible();
  await p.goto("./#/notebook");
  await p.reload();
  const search = p.getByLabel("Search notebook");
  await search.fill("畚箕");
  await expect(p.getByText("dustpan", { exact: true })).toBeVisible();
  await search.fill("hex key");
  await p.getByText("Allen wrench", { exact: true }).click();
  await p.getByLabel("Personal note").fill("private sample");
  await p.getByText("← Notebook").click();
  await btn("Saved").first().click();
  await btn("Due now").first().click();
  await expect(p.getByText("0 words")).toBeVisible();
  await btn("Clear all").click();
  await btn("Top 20").click();
  await expect(p.getByText("20 words")).toBeVisible();
  await p.goto("./#/settings");
  const download = p.waitForEvent("download");
  await btn("Export backup").click();
  const path = await (await download).path();
  const other = await browser.newPage();
  await other.goto(baseURL + "#/settings");
  await other.getByLabel("Restore JSON").setInputFiles(path);
  other.once("dialog", (dialog) => dialog.accept());
  await other.getByText("Restore backup", { exact: true }).click();
  await other.waitForTimeout(500);
  await other.goto(baseURL + "#/notebook/wp026");
  await expect(other.getByLabel("Personal note")).toHaveValue("private sample");
  await other.close();
  expect(errors).toEqual([]);
});
test("custom word persistence and removal", async ({ page: p }) => {
  await p.goto("./#/notebook");
  await p.getByText("Add word").click();
  for (const [k, v] of Object.entries({
    "Word or expression": "turnout",
    Tags: "Vote",
    "English definition": "The number who voted",
    Example: "Voter ___ rose.",
  }))
    await p.getByLabel(k).fill(v);
  await p.getByText("Save word").click();
  await expect(p.getByRole("heading", { name: "turnout" })).toBeVisible();
  await p.reload();
  await p.getByText("Edit", { exact: true }).click();
  await p.getByLabel("Word or expression").fill("voter turnout");
  await p.getByText("Save word").click();
  await expect(p.getByRole("heading", { name: "voter turnout" })).toBeVisible();
  p.once("dialog", (d) => d.accept());
  await p.getByText("Remove", { exact: true }).click();
  await expect(p.getByText("557 words")).toBeVisible();
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
});
test("missing photo, speech and narrow screen", async ({ page: p }) => {
  await p.setViewportSize({ width: 320, height: 720 });
  await p.addInitScript(() =>
    Object.defineProperty(window, "speechSynthesis", { value: undefined }),
  );
  await p.route("**/wp001.svg", (r) => r.abort());
  await p.goto("./");
  await expect(p.getByText(/A bowl with holes/)).toBeVisible();
  await p.getByText("Skip", { exact: true }).click();
  await expect(p.getByText("Listen to word")).toBeDisabled();
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
});
test("temporary mode if IndexedDB is disabled", async ({ page: p }) => {
  await p.addInitScript(() =>
    ["indexedDB", "webkitIndexedDB", "mozIndexedDB", "msIndexedDB"].forEach(
      (k) => Object.defineProperty(window, k, { value: undefined }),
    ),
  );
  await p.goto("./");
  await expect(p.getByText(/Temporary mode/)).toBeVisible();
  await p.getByLabel("Your answer").fill("colander");
  await p.getByText("Check", { exact: true }).click();
  await expect(p.getByRole("status")).toContainText("Correct!");
});
test("long series rounds and custom backup previews", async ({ page: p }) => {
  await p.goto("./#/notebook");
  await p.getByRole("button", { name: "House of Cards", exact: true }).click();
  await p.getByText("Practice results").click();
  await expect(p.getByText("Card 1 of 187")).toBeVisible();
  await expect(p.getByText("Fill in the blank")).toBeVisible();
  await p.getByRole("button", { name: "Letters" }).click();
  await p.getByLabel("Your answer").fill("abrasive");
  await p.getByText("Check", { exact: true }).click();
  await expect(p.getByRole("status")).toContainText("Correct with help");
  await p.goto("./#/settings");
  const wait = p.waitForEvent("download");
  await p.getByText("Export backup").click();
  await p.getByLabel("Restore JSON").setInputFiles(await (await wait).path());
  await expect(p.getByText("Restore backup", { exact: true })).toBeVisible();
});
test("bulk imports GPT vocabulary into a shared category", async ({
  page: p,
}) => {
  await p.goto("./#/notebook");
  await p.getByRole("button", { name: "Bulk import" }).click();
  await p.getByLabel("Category for all words").fill("TV test");
  await p.getByLabel("Shared tags (optional)").fill("Politics, TV");
  await p
    .getByLabel("Vocabulary list")
    .fill(
      "| Word | 中文 | Meaning | Example |\n| --- | --- | --- | --- |\n| leverage | 籌碼 | an advantage | We have leverage. |\n| caucus | 黨團 | a group of legislators | |",
    );
  await p.getByText("Preview import").click();
  await expect(p.getByText("2 vocabulary entries")).toBeVisible();
  await p.getByRole("button", { name: "Import 2 words" }).click();
  await expect(p.getByRole("status")).toContainText("2 imported");
  await p.getByText("View category").click();
  await expect(p.getByText("2 words", { exact: true })).toBeVisible();
  await p.reload();
  await expect(p.getByText("2 words", { exact: true })).toBeVisible();
  await p.getByText("leverage", { exact: true }).click();
  await expect(
    p.getByRole("paragraph").filter({ hasText: "an advantage" }),
  ).toBeVisible();
  await expect(p.getByText("We have leverage.")).toBeVisible();
});
test("a new word starts with a meaning choice that hides the answer", async ({
  page: p,
}) => {
  await p.goto("./");
  await expect(p.getByLabel("Your answer")).toBeVisible();
  await p.getByRole("button", { name: "Session" }).click();
  await p.getByRole("button", { name: /Start new round/ }).click();
  await expect(p.getByRole("heading", { name: /What does/ })).toBeVisible();
  const choices = p.locator(".choices > button");
  await expect(choices).toHaveCount(4);
  await expect(p.locator(".quiz .media")).toHaveCount(0);
  expect(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await p.keyboard.press("1");
  await expect(p.getByRole("status")).toBeVisible();
  await expect(p.locator(".quiz .media")).toBeVisible();
  await p.reload();
  await expect(p.getByRole("status")).toBeVisible();
});
test("home, learn and navigation work at this width", async ({ page: p }) => {
  await p.goto("./#/home");
  await expect(
    p.getByRole("button", { name: /Continue, card 1/ }),
  ).toBeVisible();
  const narrow = p.viewportSize()!.width < 900;
  const nav = p.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "Learn" }).click();
  await p.getByRole("button", { name: /Kitchen/ }).click();
  await expect(p.getByRole("heading", { name: /What does/ })).toBeVisible();
  if (narrow) await nav.getByText("More").click();
  await nav.getByRole("link", { name: "Progress" }).click();
  await expect(p.getByRole("heading", { name: "Progress" })).toBeVisible();
  for (const route of ["home", "learn", "practice", "notebook", "settings"]) {
    await p.goto("./#/" + route);
    await expect(nav).toBeVisible();
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      route,
    ).toBe(true);
  }
});
test("the chosen background applies and survives a reload", async ({
  page: p,
}) => {
  await p.goto("./#/settings");
  const sage = p.getByRole("button", { name: "Sage" });
  await sage.click();
  await expect(sage).toHaveAttribute("aria-pressed", "true");
  await p.reload();
  await expect(p.locator('[data-background="sage"]')).toBeVisible();
});
test("Learn fills the page area", async ({ page: p }) => {
  await p.goto("./#/learn");
  await expect(p.getByRole("heading", { name: "Learn" })).toBeVisible();
  const gap = await p.evaluate(() => {
    const main = document.querySelector("main")!;
    const style = getComputedStyle(main);
    const room =
      main.clientWidth -
      parseFloat(style.paddingLeft) -
      parseFloat(style.paddingRight);
    const page = main.querySelector("div.learn")!;
    return room - page.getBoundingClientRect().width;
  });
  expect(gap).toBeLessThan(2);
});
test("a book word shows its meaning and can be saved", async ({ page: p }) => {
  await p.goto("./#/read/democracy/0");
  const word = p.getByRole("button", { name: "ennui", exact: true });
  await word.click();
  const panel = p.getByRole("complementary", { name: "Word meaning" });
  await expect(panel).toContainText("boredom");
  await panel.getByRole("button", { name: "Save to Notebook" }).click();
  await expect(
    panel.getByRole("button", { name: "Open in Notebook" }),
  ).toBeVisible();
});
