import { expect, test } from "@playwright/test";

const link = {
  domain: "go.example.org",
  short_code: "community-workshop-spring-launch",
  long_url:
    "https://example.org/" + "events".repeat(70) + "?ref=1&ref=2#agenda",
  note: "Newsletter".repeat(12),
  click_count: 123456,
  created_at: "2026-04-01T00:00:00Z",
};

async function signedIn(page) {
  await page.addInitScript(() => {
    if (location.pathname !== "/login")
      localStorage.setItem("access_token", "fixture");
  });
}

test.beforeEach(async ({ page, baseURL }) => {
  // Use a private test clipboard and synthetic responses, even with local API settings.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    });
  });
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith("/auth/users/me")) {
      return route.fulfill({
        json: { username: "Reader", email: "reader@example.org" },
      });
    }
    if (url.pathname.endsWith("/short-urls")) {
      return route.fulfill({ json: { data: [link] } });
    }
    if (url.pathname.endsWith("/analytics/query")) {
      const { metric, group_by } = request.postDataJSON().queries[0];
      const value = 124;
      const row = {
        value,
        [metric]: value,
        timestamp: new Date().toISOString(),
      };
      if (group_by)
        row[group_by[0]] =
          group_by[0] === "device" ? "Mobile" : "Community".repeat(6);
      return route.fulfill({ json: { data: [row] } });
    }
    return url.origin === baseURL ? route.continue() : route.abort();
  });
});

async function fits(page, ...controls) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    ),
    "The page must not scroll sideways"
  ).toBeLessThanOrEqual(1);
  for (const control of controls) {
    await expect(control).toBeVisible();
    const box = await control.boundingBox();
    expect(box.x, String(control)).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width, String(control)).toBeLessThanOrEqual(
      page.viewportSize().width + 1
    );
  }
}

async function checkTouchTargets(...buttons) {
  for (const button of buttons) {
    const { width, height } = await button.boundingBox();
    expect(Math.min(width, height), String(button)).toBeGreaterThanOrEqual(44);
  }
}

async function reachable(page, dialog, action) {
  await action.scrollIntoViewIfNeeded();
  await expect(action).toBeInViewport({ ratio: 1 });
  await fits(page, dialog, action);
}

for (const width of [320, 390, 1280]) {
  const phone = width < 768;
  test.describe(width + "px", () => {
    test.use({
      viewport: { width, height: width === 320 ? 480 : 844 },
      hasTouch: phone,
      isMobile: phone,
      colorScheme: width === 390 ? "dark" : "light",
    });

    test("Links keeps management and the create form reachable", async ({
      page,
    }) => {
      await signedIn(page);
      await page.goto("/dashboard/links");
      const create = page.getByRole("button", { name: "Create Link" });
      const menu = page.getByRole("button", { name: "Open menu" });
      await expect(menu).toBeVisible();
      const copy = page.getByRole("button", { name: "Copy short link" });
      await fits(page, create, menu, copy);
      if (phone) await checkTouchTargets(create, menu, copy);
      if (phone) await copy.tap();
      else await copy.click();
      await expect
        .poll(() => page.evaluate(() => window.copied))
        .toBe("https://" + link.domain + "/" + link.short_code);
      await menu.click();
      await page.getByRole("menuitem", { name: "Edit" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByLabel("Destination URL")).toHaveValue(
        link.long_url
      );
      await reachable(
        page,
        dialog,
        dialog.getByRole("button", { name: "Update" })
      );
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await create.click();
      await expect(dialog.getByLabel("Destination URL")).toBeEditable();
      await reachable(
        page,
        dialog,
        dialog.getByRole("button", { name: "Create" })
      );
    });

    test("Analytics fits filters, dates and chart cards", async ({ page }) => {
      await signedIn(page);
      await page.goto("/dashboard/analytics");
      const filters = page.getByRole("button", { name: "Filters" });
      const dates = page.getByRole("button", { name: "Last 7 Days" });
      const chart = page.getByText("Top Cities", { exact: true });
      await expect(chart).toBeVisible();
      await expect(page.getByText("Avg. CTR")).toHaveCount(0);
      await fits(
        page,
        filters,
        dates,
        chart,
        page.getByText("Top Links", { exact: true })
      );
      const tables = page.getByRole("table");
      await expect(tables).toHaveCount(2);
      for (const table of await tables.all()) {
        expect(
          await table.evaluate(
            (el) => el.scrollWidth - el.parentElement.clientWidth
          )
        ).toBeLessThanOrEqual(1);
      }
      if (phone) {
        const total = page.getByText("Total Clicks", { exact: true });
        await expect(total).toBeVisible();
        const first = await total.boundingBox();
        const last = await chart.boundingBox();
        expect(last.x).toBeCloseTo(first.x, 0);
        expect(last.y).toBeGreaterThan(first.y);
        await expect(page.locator(".react-resizable-handle")).toHaveCount(0);
      }
      const timezone = page.getByRole("combobox", { name: "Time zone" });
      await timezone.click();
      await page.getByRole("option", { name: /Taipei/ }).click();
      await expect(timezone).toContainText("Taipei");
      await filters.click();
      const panel = page.getByRole("dialog");
      await panel.getByRole("combobox", { name: "Short Code" }).click();
      const option = page.getByRole("option", {
        name: new RegExp(link.short_code),
      });
      await fits(page, option);
      await option.click();
      await fits(page, panel);
      await panel.getByRole("button", { name: "Apply" }).click();
      await expect(panel).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp("short_code=" + link.short_code));
      await dates.click();
      await expect(panel.getByRole("grid")).toHaveCount(phone ? 1 : 2);
      await reachable(page, panel, panel.getByLabel("End Time"));
      await panel.getByText("Last 24 Hours").click();
      await page.keyboard.press("Escape");
      await expect(panel).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Last 24 Hours" })
      ).toBeVisible();
    });

    test("Campaigns wraps long links and tags without losing the copy action", async ({
      page,
    }) => {
      await page.goto("/campaigns/index.html");
      await page.getByLabel("Destination URL").fill(link.long_url);
      const preset = page.getByRole("combobox", { name: "Channel preset" });
      await preset.click();
      await page.getByRole("option", { name: "Newsletter" }).click();
      await expect(preset).toBeFocused();
      await page.getByLabel("Campaign name").fill(link.note);
      await page.keyboard.press("Tab");
      const tags = page.getByRole("button", { name: "Optional tags" });
      await expect(tags).toBeFocused();
      await tags.press("Enter");
      await page.getByLabel("Content", { exact: true }).fill("hero");
      const copy = page.getByRole("button", { name: "Copy URL" });
      const open = page.getByRole("button", { name: "Copy & open Links" });
      await fits(page, page.locator("output"), copy, open);
      if (phone) await checkTouchTargets(copy, open);
      await copy.click();
      await expect
        .poll(() => page.evaluate(() => window.copied))
        .toContain("utm_content=hero#agenda");
      await open.click();
      await expect(page).toHaveURL("/dashboard/links");
    });
  });
}

test("a narrow viewport cannot replace the saved desktop layout", async ({
  page,
}) => {
  const saved = () =>
    page.evaluate(() => localStorage.getItem("analytics-dashboard-config"));
  await signedIn(page);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/dashboard/analytics");
  await expect(page.getByText("Total Clicks", { exact: true })).toBeVisible();
  const handle = page.locator(".react-resizable-handle").first();
  await handle.hover();
  const { x, y } = await handle.boundingBox();
  await page.mouse.down();
  await page.mouse.move(x + 10, y + 90, { steps: 5 });
  await page.mouse.up();
  await expect.poll(saved).toBeTruthy();
  const desktop = await saved();
  expect(JSON.parse(desktop).widgets[0].layout.h).toBeGreaterThan(2);
  await page.setViewportSize({ width: 375, height: 740 });
  await expect(page.locator(".react-resizable-handle")).toHaveCount(0);
  await expect(page.getByText("Total Clicks", { exact: true })).toBeVisible();
  expect(await saved()).toBe(desktop);
  await page.setViewportSize({ width: 1600, height: 900 });
  await expect(handle).toBeVisible();
  expect(await saved()).toBe(desktop);
});

test.describe("dashboard states", () => {
  test.use({
    viewport: { width: 375, height: 740 },
    hasTouch: true,
    isMobile: true,
  });

  test("the home route asks for sign-in without querying private data", async ({
    page,
  }) => {
    const requests = [];
    page.on("request", (req) => {
      if (req.url().includes("/short-urls")) requests.push(req.url());
    });
    await page.goto("/");
    await expect(page).toHaveURL("/dashboard/links");
    await expect(
      page.getByText("Sign in to view your dashboard.")
    ).toBeVisible();
    await expect(page.getByRole("searchbox")).toHaveCount(0);
    const login = page.getByRole("link", { name: "Sign in" });
    await checkTouchTargets(login);
    await login.click();
    await expect(page.getByLabel("Account", { exact: true })).toBeVisible();
    expect(requests).toEqual([]);
  });

  test("editing a note preserves disabled state and missing counts", async ({
    page,
  }) => {
    await signedIn(page);
    const disabled = { ...link, is_active: false, click_count: undefined };
    await page.route("**/short-urls?*", (route) =>
      route.fulfill({
        json: {
          data: [
            disabled,
            {
              ...link,
              short_code: "archived",
              expire_at: "2000-01-01T00:00:00Z",
              click_count: 0,
            },
            { ...link, short_code: "legacy" },
          ],
        },
      })
    );
    let patch;
    await page.route("**/short-urls/*", (route) => {
      patch = route.request().postDataJSON();
      return route.fulfill({ json: disabled });
    });
    await page.goto("/dashboard/links");
    const row = page.getByRole("row").filter({ hasText: "Inactive" });
    await expect(row.getByLabel("Click count unavailable")).toBeVisible();
    await expect(page.getByText("Expired", { exact: true })).toBeVisible();
    await expect(page.getByText("0 clicks", { exact: true })).toBeVisible();
    await expect(page.getByText("Active", { exact: true })).toBeVisible();
    await fits(page, row);
    await row.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    const dialog = page.getByRole("dialog");
    const destination = dialog.getByLabel("Destination URL");
    const update = dialog.getByRole("button", { name: "Update" });
    await destination.fill("ftp://example.org");
    await update.click();
    await expect(destination).toHaveAttribute("aria-invalid", "true");
    expect(patch).toBeUndefined();
    await destination.fill(link.long_url);
    await dialog.getByLabel(/Note/).fill("Updated");
    await update.click();
    await expect(dialog).toHaveCount(0);
    expect(patch).toEqual({ long_url: link.long_url, note: "Updated" });
  });

  test("access denied, service failure and an empty result stay distinct", async ({
    page,
  }) => {
    await signedIn(page);
    let status = 403;
    await page.route("**/short-urls?*", (route) =>
      route.fulfill({ status, json: status === 200 ? { data: [] } : {} })
    );
    await page.goto("/dashboard/links");
    await expect(page.getByRole("alert")).toContainText("Access denied");
    await expect(page.getByRole("button", { name: "Create Link" })).toHaveCount(
      0
    );
    await fits(page, page.getByRole("alert"));
    status = 503;
    await page.reload();
    await expect(page.getByRole("alert")).toContainText("Could not load links");
    status = 200;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText(/No links found/)).toBeVisible();
  });

  test("signing out and switching accounts clears the previous list", async ({
    page,
  }) => {
    await signedIn(page);
    await page.goto("/dashboard/links");
    await expect(
      page.getByText(link.short_code, { exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page.getByLabel("Account", { exact: true })).toBeVisible();

    await page.route("**/auth/login", (route) =>
      route.fulfill({ json: { access_token: "second-fixture" } })
    );
    await page.route("**/short-urls?*", (route) =>
      route.fulfill({ json: { data: [] } })
    );
    await page.getByLabel("Account", { exact: true }).fill("another-reader");
    await page.getByLabel("Password").fill("fixture");
    await page.getByRole("button", { name: "Login" }).click();
    await expect(page.getByText(/No links found/)).toBeVisible();
    await expect(page.getByText(link.short_code, { exact: true })).toHaveCount(
      0
    );
  });

  test("an expired session asks for a new sign-in", async ({ page }) => {
    await signedIn(page);
    await page.route("**/short-urls?*", (route) =>
      route.fulfill({ status: 401, json: {} })
    );
    await page.goto("/dashboard/links");
    await expect(page.getByText(/session has expired/i)).toBeVisible();
    await expect(page.getByLabel("Account", { exact: true })).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem("access_token"))
    ).toBeNull();
  });

  test("saved charts do not request a retired metric or report a failed copy as success", async ({
    page,
  }) => {
    await signedIn(page);
    await page.addInitScript(() => {
      localStorage.setItem(
        "analytics-dashboard-config",
        JSON.stringify({
          version: 10,
          widgets: [
            {
              id: "total-clicks",
              type: "SCALAR",
              title: "Total Clicks",
              query: { metric: "clicks" },
              layout: { x: 0, y: 0, w: 5, h: 2 },
            },
            {
              id: "avg-ctr",
              type: "SCALAR",
              title: "Avg. CTR",
              query: { metric: "ctr" },
              layout: { x: 5, y: 0, w: 2, h: 2 },
            },
          ],
        })
      );
    });
    await page.setViewportSize({ width: 1280, height: 844 });
    const metrics = [];
    page.on("request", (request) => {
      if (
        request.url().endsWith("/analytics/query") &&
        request.method() === "POST"
      )
        metrics.push(request.postDataJSON().queries[0].metric);
    });
    await page.goto("/dashboard/analytics");
    await expect(page.getByText("Total Clicks", { exact: true })).toBeVisible();
    await expect(page.getByText("Avg. CTR")).toHaveCount(0);
    expect([...new Set(metrics)]).toEqual(["clicks"]);
    await page.evaluate(() => {
      window.originalCopy = navigator.clipboard.writeText;
      navigator.clipboard.writeText = async () => {
        throw new Error("Denied");
      };
    });
    await page.getByTitle("Copy Config").click();
    await expect(page.getByText(/Could not copy/)).toBeVisible();
    await expect(page.getByText("Config Copied")).toHaveCount(0);
    await page.evaluate(() => {
      navigator.clipboard.writeText = window.originalCopy;
    });
    await page.getByTitle("Copy Config").click();
    await expect(page.getByText("Config Copied")).toBeVisible();
    const saved = await page.evaluate(() => JSON.parse(window.copied));
    expect(saved.widgets[0].layout.w).toBe(5);
    expect(saved.widgets.some((widget) => widget.id === "avg-ctr")).toBe(false);
  });
});
