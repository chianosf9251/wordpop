import { test, expect } from "@playwright/test";
test.use({ serviceWorkers: "allow" });
test("opens and records a review with no connection", async ({
  page: p,
  context,
}) => {
  await p.goto("./");
  await expect(p.getByLabel("Your answer")).toBeVisible();
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await context.setOffline(true);
  await p.reload();
  await p.getByLabel("Your answer").fill("colander");
  await p.getByLabel("Your answer").press("Enter");
  await expect(p.getByRole("status")).toContainText("Correct!");
  await expect(p.locator(".quiz .media img").first()).toHaveJSProperty(
    "complete",
    true,
  );
  expect(
    await p
      .locator(".quiz .media img")
      .first()
      .evaluate((i: HTMLImageElement) => i.naturalWidth),
  ).toBeGreaterThan(0);
  await p.goto("./#/notebook");
  await expect(p.getByText("557 words")).toBeVisible();
});
