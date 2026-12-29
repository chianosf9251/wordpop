import { test, expect } from "@playwright/test";
import scenes from "../src/content/conversations.json" with { type: "json" };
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
  await p.getByRole("button", { name: "Back to Notebook" }).click();
  await search.fill("no such word");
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
  // Nothing is in Learning yet; a ticked word can still be practised.
  await expect(
    p.getByRole("button", { name: "Practice learning words · 0" }),
  ).toBeDisabled();
  await p.getByLabel("Select abrasive").check();
  await p.getByRole("button", { name: "Practice 1 selected" }).click();
  await expect(p.getByText("Card 1 of 1")).toBeVisible();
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
  await p.getByRole("button", { name: "Back to Learn" }).click();
  await expect(p.getByRole("heading", { name: "Learn" })).toBeVisible();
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
test("Notebook returns to a word's row, but other visits start at the top", async ({
  page: p,
}) => {
  await p.goto("./#/notebook");
  const nav = p.getByRole("navigation", { name: "Main" });
  const at = () => p.evaluate(() => scrollY);
  const open = async () => {
    await p.locator(".item b").nth(20).click();
    await expect(p.getByLabel("Personal note")).toBeVisible();
  };
  await open();
  await p.getByRole("button", { name: "Back to Notebook" }).click();
  await expect.poll(at).toBeGreaterThan(300);
  await open();
  await nav.getByRole("link", { name: "Home" }).click();
  await nav.getByRole("link", { name: "Notebook" }).click();
  await expect(p.getByRole("heading", { name: "Notebook" })).toBeVisible();
  expect(await at()).toBe(0);
});
test("a conversation waits for your line and moves on", async ({ page: p }) => {
  await p.goto("./#/learn");
  await p.getByRole("link", { name: "Conversations" }).click();
  await p.getByRole("button", { name: /Kitchen/ }).click();
  await p.getByRole("button", { name: /^Cooking together/ }).click();
  await expect(p.locator(".chat")).not.toContainText("what's for dinner");
  const line = p.getByLabel("Your line");
  await line.fill("lunch");
  await line.press("Enter");
  await expect(p.getByText("Not in my list.")).toBeVisible();
  await line.fill("what are we having for dinner");
  await line.press("Enter");
  await expect(p.getByText("Can you take charge?")).toBeVisible();
  await line.fill("I'll handle the food");
  await p.getByRole("button", { name: "Send" }).click();
  await p.getByRole("button", { name: "Mine means the same" }).click();
  await expect(p.getByText("I'll handle the food")).toBeVisible();
  await expect(p.getByText(/Also try/)).toBeVisible();
});
test("a finished conversation moves to its own tab", async ({ page: p }) => {
  await p.goto("./#/talk/explaining-a-result");
  for (let i = 0; i < 3; i++) {
    await p.getByRole("button", { name: "Show answer" }).click();
    const answer = await p.locator(".chat form mark").innerText();
    await p.getByLabel("Your line").fill(answer);
    await p.getByRole("button", { name: "Send" }).click();
  }
  await expect(p.getByText("Conversation finished")).toBeVisible();
  await p.getByRole("button", { name: "Back to conversations" }).click();
  const card = p.getByRole("button", { name: /^Explaining a result/ });
  await expect(p.getByRole("button", { name: "To do (1)" })).toBeVisible();
  await expect(card).toHaveCount(0);
  await p.getByRole("button", { name: "Finished (1)" }).click();
  await expect(card).toBeVisible();
  await p.reload();
  await expect(p.getByRole("button", { name: "Finished (1)" })).toBeVisible();
});
test("Learn finds a conversation by what happens in it", async ({
  page: p,
}) => {
  await p.goto("./#/learn");
  await p.getByLabel("Search conversations").fill("building manager");
  await expect(p.getByText("1 conversation found.")).toBeVisible();
  await p.getByRole("button", { name: /^Calling the office/ }).click();
  await expect(
    p.getByRole("heading", { name: "Calling the office" }),
  ).toBeVisible();
});
test("conversation lines play by themselves, yours once answered", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    speechSynthesis.speak = (u) => void said.push(u.text);
  });
  const said = () =>
    p.evaluate(() => (window as unknown as { said: string[] }).said);
  await p.goto("./#/talk/cooking-together");
  await expect
    .poll(said)
    .toEqual(["You look hungry. Have you eaten anything?"]);
  await p.getByLabel("Your line").fill("what's for dinner");
  await p.getByLabel("Your line").press("Enter");
  await expect
    .poll(said)
    .toEqual([
      "You look hungry. Have you eaten anything?",
      "Not since lunch. I'm starving, so what's for dinner tonight?",
      "I was thinking pasta and soup. Can you take charge?",
    ]);
  await p.getByRole("button", { name: "Sound on" }).click();
  await expect(
    p.getByRole("button", { name: "Listen to this line" }),
  ).toHaveCount(0);
  await p.getByLabel("Your line").fill("I'll do the cooking");
  await p.getByLabel("Your line").press("Enter");
  await expect(p.getByText("Deal.")).toBeVisible();
  expect(await said()).toHaveLength(3);
});
test("a conversation can be marked finished or to do by hand", async ({
  page: p,
}) => {
  await p.goto("./#/learn/talk/Kitchen");
  await p.getByRole("button", { name: /^Cooking together/ }).click();
  await p.getByRole("switch", { name: "Finished" }).click();
  await p.getByRole("button", { name: "Back to conversations" }).click();
  await expect(p.getByRole("button", { name: "To do (2)" })).toBeVisible();
  await p.getByRole("button", { name: "Finished (1)" }).click();
  await p.getByRole("button", { name: /^Cooking together/ }).click();
  const toggle = p.getByRole("switch", { name: "Finished" });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await p.getByRole("button", { name: "Back to conversations" }).click();
  await expect(p.getByRole("button", { name: "To do (3)" })).toBeVisible();
});
test("Learn can be narrowed to one part of the day", async ({ page: p }) => {
  await p.goto("./#/learn");
  const filter = p.getByLabel("Part of the day");
  await filter.selectOption("home");
  await expect(
    p.getByRole("button", { name: /^Apartment repairs/ }),
  ).toBeVisible();
  await expect(p.getByRole("button", { name: /^Kitchen/ })).toHaveCount(0);
  await p.getByRole("link", { name: "Conversations" }).click();
  await expect(p.getByRole("button", { name: /^Kitchen/ })).toHaveCount(0);
  await filter.selectOption("");
  await expect(p.getByRole("button", { name: /^Kitchen/ })).toBeVisible();
});
test("conversation cards keep their text inside", async ({ page: p }) => {
  await p.goto(
    "./#/learn/talk/" +
      encodeURIComponent("Political institutions and positions"),
  );
  await expect(p.locator(".scene").first()).toBeVisible();
  const spill = await p.evaluate(
    () =>
      [...document.querySelectorAll(".scene small, .scene strong")].filter(
        (x) =>
          x.getBoundingClientRect().right >
          x.closest(".scene")!.getBoundingClientRect().right,
      ).length,
  );
  expect(spill).toBe(0);
});
test("changing tab ends a search, and a mistyped address still opens", async ({
  page: p,
}) => {
  await p.goto("./#/learn");
  const search = p.getByLabel("Search conversations");
  await search.fill("manager");
  await p.getByRole("link", { name: "Conversations" }).click();
  await expect(search).toHaveValue("");
  await expect(p.getByRole("button", { name: /^Kitchen/ })).toBeVisible();
  await search.fill("manager");
  await p.getByRole("link", { name: "Conversations" }).click();
  await expect(search).toHaveValue("");
  await p.goto("./#/learn/talk/%");
  await expect(p.getByRole("heading", { name: "Learn" })).toBeVisible();
});
test("a conversation with all its words removed is not marked finished", async ({
  page: p,
}) => {
  await p.goto("./#/learn");
  await expect(p.getByRole("heading", { name: "Learn" })).toBeVisible();
  const scene = scenes.find((s) => s.id === "cooking-together")!;
  const ids = scene.turns.flatMap(([, text]) => {
    const found = /\{(\w+)/.exec(String(text));
    return found ? [found[1]] : [];
  });
  await p.evaluate(async (ids) => {
    const open = indexedDB.open("wordpop-project-v1");
    const db = await new Promise<IDBDatabase>((done) => {
      open.onsuccess = () => done(open.result);
    });
    const table = db.transaction("settings", "readwrite");
    const settings = table.objectStore("settings");
    const read = settings.get("prefs");
    read.onsuccess = () =>
      settings.put({
        ...read.result,
        id: "prefs",
        changes: ids.map((id) => ({
          id,
          target: id,
          type: "Other",
          topic: "Kitchen",
          tags: [],
          definition: "Removed",
          exampleTemplate: "___",
          aliases: [],
          removed: true,
        })),
      });
    await new Promise((done) => (table.oncomplete = done));
    db.close();
  }, ids);
  await p.goto("./#/talk/cooking-together");
  await p.reload();
  await expect(p.getByText("Conversation finished")).toBeVisible();
  await expect(p.getByRole("switch", { name: "Finished" })).not.toBeChecked();
});
test("Listen in a book uses the chosen speech rate", async ({ page: p }) => {
  await p.addInitScript(() => {
    speechSynthesis.speak = (u) =>
      void Object.assign(window, { spoken: u.rate });
  });
  await p.goto("./#/settings");
  await p.getByLabel(/Speech rate/).fill("0.8");
  await expect(p.getByText("Speech rate · 0.8×")).toBeVisible();
  await p.goto("./#/read/democracy/0");
  await p.getByRole("button", { name: "ennui", exact: true }).click();
  await p.getByRole("button", { name: "Listen" }).click();
  expect(
    await p.evaluate(() => (window as unknown as { spoken: number }).spoken),
  ).toBeCloseTo(0.8);
});
test("reviewing due words is offered only between rounds", async ({
  page: p,
}) => {
  await p.goto("./");
  await p.getByLabel("Your answer").fill("colander");
  await p.getByLabel("Your answer").press("Enter");
  await expect(p.getByRole("button", { name: "Next" })).toBeVisible();
  // Make the answered word due again, with the round still open.
  await p.evaluate(async () => {
    const open = indexedDB.open("wordpop-project-v1");
    const db = await new Promise<IDBDatabase>((done) => {
      open.onsuccess = () => done(open.result);
    });
    const table = db.transaction("cards", "readwrite");
    const cards = table.objectStore("cards");
    const read = cards.getAll();
    read.onsuccess = () =>
      read.result.forEach((card) => cards.put({ ...card, dueAt: 1 }));
    await new Promise((done) => (table.oncomplete = done));
    db.close();
  });
  await p.reload();
  const review = p.getByRole("button", { name: /^Review due words/ });
  await expect(p.getByText("1 due")).toBeVisible();
  await expect(review).toHaveCount(0);
  await p.getByRole("button", { name: "Next" }).click();
  for (let i = 0; i < 9; i++) {
    await p.getByRole("button", { name: "Skip" }).click();
    await p.getByRole("button", { name: "Next" }).click();
  }
  await expect(p.getByText("Round complete")).toBeVisible();
  await expect(review).toBeVisible();
});
test("a word's status and review date can be set by hand", async ({
  page: p,
}) => {
  await p.goto("./#/notebook/wp001");
  const state = p.getByLabel("Status"),
    due = p.getByLabel("Next review");
  await expect(state).toHaveValue("Newly discovered");
  await expect(due).toHaveValue("");
  await state.selectOption("Actively mastered");
  await expect(due).not.toHaveValue("");
  await due.fill("2030-05-06");
  await p.waitForTimeout(500);
  await p.reload();
  await expect(state).toHaveValue("Actively mastered");
  await expect(due).toHaveValue("2030-05-06");
  p.once("dialog", (d) => d.accept());
  await state.selectOption("Newly discovered");
  await expect(due).toHaveValue("");
});
test("a word page steps through the Notebook list in its order", async ({
  page: p,
}) => {
  await p.goto("./#/notebook");
  await p.getByLabel("Search notebook").fill("colander");
  await p.getByLabel("Search notebook").fill("");
  const names = await p.locator(".item b").allInnerTexts();
  await p.locator(".item a").nth(1).click();
  const title = p.getByRole("heading", { level: 2 });
  await expect(title).toHaveText(names[1]);
  await p.getByRole("button", { name: "Next" }).click();
  await expect(title).toHaveText(names[2]);
  await p.getByRole("button", { name: "Previous" }).click();
  await p.getByRole("button", { name: "Previous" }).click();
  await expect(title).toHaveText(names[0]);
  await expect(p.getByRole("button", { name: "Previous" })).toBeDisabled();
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
});
test("the Notebook lists new words first and mastered words last", async ({
  page: p,
}) => {
  await p.goto("./#/notebook/wp001");
  await p.getByLabel("Status").selectOption("Actively mastered");
  await expect(p.getByLabel("Next review")).not.toHaveValue("");
  await p.getByRole("button", { name: "Back to Notebook" }).click();
  await expect(
    p.getByRole("button", { name: "State, ascending" }),
  ).toBeVisible();
  await expect(p.locator(".item .chip").first()).toHaveText("Newly discovered");
  const pages = p.getByRole("navigation", { name: "Pages" });
  await pages.getByRole("button", { name: /^Page/ }).last().click();
  const last = p.locator(".item").last();
  await expect(last.locator("b")).toHaveText("colander");
  await expect(last.locator(".chip")).toHaveText("Actively mastered");
  // Pressing the heading again turns the list round.
  await p.getByRole("button", { name: "State, ascending" }).click();
  await expect(p.locator(".item b").first()).toHaveText("colander");
  await p.getByRole("button", { name: "Word", exact: true }).click();
  await p.getByRole("button", { name: "Word, ascending" }).click();
  await expect(
    p.getByRole("button", { name: "Word, descending" }),
  ).toBeVisible();
});
test("the Notebook practises only the words being learned", async ({
  page: p,
}) => {
  await p.goto("./#/notebook/wp001");
  await p.getByLabel("Status").selectOption("Learning");
  await expect(p.getByLabel("Next review")).not.toHaveValue("");
  await p.getByRole("button", { name: "Back to Notebook" }).click();
  await p.getByRole("button", { name: "Practice learning words · 1" }).click();
  await expect(p.getByText("Card 1 of 1")).toBeVisible();
});
test("hovering an activity bar says how many words that day", async ({
  page: p,
}) => {
  await p.goto("./");
  await p.getByLabel("Your answer").fill("colander");
  await p.getByLabel("Your answer").press("Enter");
  await expect(p.getByRole("button", { name: "Next" })).toBeVisible();
  await p.goto("./#/progress");
  const bars = p.locator(".chart span");
  await bars.last().hover();
  await expect(p.locator(".chart p")).toContainText("1 new word");
  await bars.last().click();
  const words = p.getByRole("region", { name: "Words that day" });
  await expect(words.getByRole("link", { name: "colander" })).toBeVisible();
  await expect(words.locator(".unsure")).toHaveCount(0);
  await bars.first().hover();
  await expect(p.locator(".chart p")).toContainText("0 new words");
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
});
test("the Notebook filters by state", async ({ page: p }) => {
  await p.goto("./#/notebook/wp001");
  await p.getByLabel("Status").selectOption("Familiar");
  await expect(p.getByLabel("Next review")).not.toHaveValue("");
  await p.getByRole("button", { name: "Back to Notebook" }).click();
  await p.getByRole("button", { name: "Filters" }).click();
  await p
    .locator(".facets")
    .getByRole("button", { name: "Familiar", exact: true })
    .click();
  await expect(p.getByText("1 words", { exact: true })).toBeVisible();
});
test("selected words can be marked and made favorites together", async ({
  page: p,
}) => {
  await p.goto("./#/notebook");
  // By word, so the two stay on the first page when their state changes.
  await p.getByRole("button", { name: "Word", exact: true }).click();
  await p.getByLabel("Select abrasive").check();
  await p.getByLabel("Select adamant").check();
  const bulk = p.getByRole("group", { name: "Selected words" });
  await bulk.getByLabel("Mark as").selectOption("Learning");
  await expect(p.locator('.chip[data-state="1"]')).toHaveCount(2);
  await bulk.getByRole("button", { name: "Add to favorites" }).click();
  await expect(p.getByRole("button", { name: "Unsave" })).toHaveCount(2);
  await p.reload();
  await expect(p.locator('.chip[data-state="1"]')).toHaveCount(2);
  await expect(p.getByRole("button", { name: "Unsave" })).toHaveCount(2);
});
test("the Notebook starts a short round of new words", async ({ page: p }) => {
  await p.goto("./#/notebook");
  await p.getByRole("button", { name: "Practice new words · 10" }).click();
  await expect(p.getByText("Card 1 of 10")).toBeVisible();
  // A new word begins by choosing its meaning.
  await expect(p.getByRole("heading", { name: /What does/ })).toBeVisible();
});
test("practice goes back to the page it was opened from", async ({
  page: p,
}) => {
  await p.goto("./#/notebook");
  await p.getByRole("button", { name: "Practice new words · 10" }).click();
  await p.getByRole("button", { name: "Back to Notebook" }).click();
  await expect(p.getByRole("heading", { name: "Notebook" })).toBeVisible();
  await p.goto("./#/notebook/wp001");
  await p.getByRole("button", { name: "Practice this" }).click();
  await p.getByRole("button", { name: "Back to word" }).click();
  await expect(p.getByRole("heading", { name: "colander" })).toBeVisible();
});
test("a typed review date is saved whole", async ({ page: p }) => {
  await p.goto("./#/notebook/wp001");
  await p.getByLabel("Status").selectOption("Familiar");
  const due = p.getByLabel("Next review");
  await expect(due).not.toHaveValue("");
  const before = await due.inputValue();
  // The second segment is the month or the day, depending on the locale.
  await due.click({ position: { x: 20, y: 24 } });
  await p.keyboard.press("ArrowRight");
  await p.keyboard.type("1");
  await p.waitForTimeout(400);
  await p.keyboard.type("2");
  await expect(due).toBeFocused();
  const typed = await due.inputValue();
  expect(typed).not.toBe(before);
  expect(typed.split("-").slice(1)).toContain("12");
  await p.keyboard.press("Enter");
  await p.waitForTimeout(400);
  await p.reload();
  await expect(p.getByLabel("Next review")).toHaveValue(typed);
});
test("clearing a schedule on a word's page asks first", async ({ page: p }) => {
  await p.goto("./#/notebook/wp001");
  const status = p.getByLabel("Status");
  await status.selectOption("Familiar");
  await expect(status).toHaveValue("Familiar");
  p.once("dialog", (d) => d.dismiss());
  await status.selectOption("Newly discovered");
  await expect(status).toHaveValue("Familiar");
});
test("the Notebook keeps its place and ticks across practice", async ({
  page: p,
}) => {
  await p.goto("./#/notebook");
  await p.getByLabel("Select aisle seat").check();
  const practise = p.getByRole("button", { name: "Practice 1 selected" });
  await practise.scrollIntoViewIfNeeded();
  const y = await p.evaluate(() => scrollY);
  await practise.click();
  await p.getByRole("button", { name: "Back to Notebook" }).click();
  await expect(p.getByLabel("Select aisle seat")).toBeChecked();
  await expect.poll(() => p.evaluate(() => scrollY)).toBeGreaterThan(y - 200);
});
test("a later day's practice of a word counts as a review", async ({
  page: p,
}) => {
  await p.goto("./");
  await p.getByLabel("Your answer").fill("colander");
  await p.getByLabel("Your answer").press("Enter");
  await expect(p.getByRole("button", { name: "Next" })).toBeVisible();
  // Add the same answer a day earlier, so today's is a review.
  await p.evaluate(async () => {
    const open = indexedDB.open("wordpop-project-v1");
    const db = await new Promise<IDBDatabase>((done) => {
      open.onsuccess = () => done(open.result);
    });
    const tx = db.transaction("attempts", "readwrite");
    const table = tx.objectStore("attempts");
    const read = table.getAll();
    read.onsuccess = () => {
      const [a] = read.result;
      const at = a.at - 86_400_000;
      const studyDay = new Intl.DateTimeFormat("en-CA", {
        timeZone: a.timezone,
      }).format(at);
      const id = crypto.randomUUID();
      table.put({ ...a, id, sessionId: id, at, studyDay });
    };
    await new Promise((done) => (tx.oncomplete = done));
  });
  await p.goto("./#/progress");
  await p.reload();
  const bars = p.locator(".chart span");
  await bars.last().click();
  await expect(bars.last()).toHaveAttribute(
    "aria-label",
    /0 new words, 1 reviewed/,
  );
  const day = p.getByRole("region", { name: "Words that day" });
  await expect(day.getByText("Reviewed · 1")).toBeVisible();
  await expect(day.getByRole("link", { name: "colander" })).toBeVisible();
});
test("a word not typed right is outlined, even after its meaning", async ({
  page: p,
}) => {
  await p.goto("./");
  await p.getByLabel("Your answer").fill("zzzz");
  await p.getByLabel("Your answer").press("Enter");
  await expect(p.getByRole("status")).toBeVisible();
  // Add a correct meaning choice for the same word.
  await p.evaluate(async () => {
    const open = indexedDB.open("wordpop-project-v1");
    const db = await new Promise<IDBDatabase>((done) => {
      open.onsuccess = () => done(open.result);
    });
    const tx = db.transaction("attempts", "readwrite");
    const table = tx.objectStore("attempts");
    const read = table.getAll();
    read.onsuccess = () => {
      const [a] = read.result;
      const id = crypto.randomUUID();
      table.put({
        ...a,
        id,
        sessionId: id,
        skill: "recognition",
        result: "Target",
      });
    };
    await new Promise((done) => (tx.oncomplete = done));
  });
  await p.goto("./#/progress");
  await p.reload();
  await p.locator(".chart span").last().click();
  const day = p.getByRole("region", { name: "Words that day" });
  await expect(
    day.getByRole("link", { name: /colander.*not right yet/ }),
  ).toHaveClass("unsure");
});
test("bulk import suggests the categories that match", async ({ page: p }) => {
  await p.goto("./#/notebook/import");
  const box = p.getByLabel("Category for all words");
  await box.pressSequentially("kitc");
  const matches = p.getByRole("group", { name: "Matching categories" });
  await matches.getByRole("button", { name: "Kitchen" }).click();
  await expect(box).toHaveValue("Kitchen");
  await expect(matches).toBeHidden();
});
test("the notebook lists 25 words a page", async ({ page: p }) => {
  await p.goto("./#/notebook");
  const rows = p.locator(".list .item");
  await expect(rows).toHaveCount(25);
  const first = await rows.first().innerText();
  const pages = p.getByRole("navigation", { name: "Pages" });
  await pages.getByRole("button", { name: "Next" }).click();
  await expect(rows.first()).not.toHaveText(first);
  // Opening a word and coming back keeps the page.
  await rows.first().getByRole("link").click();
  await p.getByRole("button", { name: "Back to Notebook" }).click();
  await expect(
    pages.getByRole("button", { name: "Page 2", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  // A new search starts from the first page.
  await p.getByLabel("Search notebook").fill("colander");
  await expect(rows).toHaveCount(1);
  await expect(pages).toBeHidden();
});
