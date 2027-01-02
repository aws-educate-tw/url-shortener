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
    if (url.pathname.endsWith("/short-urls") && request.method() === "GET") {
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
    // Dialogs scale in. Measure the final target without relaxing the 44 px minimum.
    await expect.poll(async () => {
      const box = await button.boundingBox();
      return box ? Math.min(box.width, box.height) : 0;
    }, { message: String(button) }).toBeGreaterThanOrEqual(44);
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

    test("the public home works without a private request", async ({ page }) => {
      const requests = [];
      page.on("request", (req) => {
        if (/short-urls|auth\/|analytics\/query/.test(req.url())) requests.push(req.method());
      });
      await page.goto("/");
      const title = page.getByRole("heading", { name: "Short links. Clear results." });
      const signIn = page.getByRole("link", { name: "Sign in" });
      const build = page.getByRole("link", { name: "Try Campaigns" });
      const month = page.getByRole("button", { name: "30 days" });
      await fits(page, title, signIn, build, month);
      await checkTouchTargets(signIn, build, month);
      await expect(page.getByText("1,280")).toBeVisible();
      await month.focus();
      await page.keyboard.press("Enter");
      await expect(month).toHaveAttribute("aria-pressed", "true");
      await fits(page, page.getByText("4,800"));
      await build.click();
      await expect(page.getByLabel("Destination URL")).toBeVisible();
      await page.goBack();
      await signIn.click();
      await expect(page.getByLabel("Account", { exact: true })).toBeVisible();
      expect(requests).toEqual([]);
    });

    test("Links pages newest first and searches on submit", async ({ page }) => {
      await signedIn(page);
      const requests = [];
      const items = Array.from({ length: 45 }, (_, i) => ({
        ...link, short_code: "share-" + (45 - i),
        long_url: "https://example.org/event/" + i, note: i === 44 ? "Workshop" : "",
      }));
      let fail = true;
      await page.route("**/short-urls?*", (route) => {
        const params = new URL(route.request().url()).searchParams;
        const start = Number(params.get("next_token"));
        requests.push([start, params.get("sort_order"), params.get("limit")]);
        if (start === 20 && fail) {
          fail = false;
          return route.fulfill({ status: 503, json: {} });
        }
        return route.fulfill({ json: {
          data: items.slice(start, start + 20),
          next_last_evaluated_key: start < 40 ? String(start + 20) : null,
        } });
      });
      await page.goto("/dashboard/links");
      const rows = page.getByRole("link", { name: /^share-/ });
      const more = page.getByRole("button", { name: "Load more" });
      const input = page.getByRole("searchbox");
      await expect(rows).toHaveCount(20);
      expect(requests).toEqual([[0, "DESC", "20"]]);
      await fits(page, input, more);
      if (phone) await checkTouchTargets(input, more);
      await more.click();
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(rows).toHaveCount(20);
      await page.getByRole("button", { name: "Try again" }).click();
      await expect(rows).toHaveCount(40);
      await more.click();
      await expect(rows).toHaveCount(45);
      await expect(more).toHaveCount(0);
      expect(await rows.allTextContents()).toEqual(items.map((item) => item.short_code));
      expect(requests.map(([start]) => start)).toEqual([0, 20, 20, 40]);

      await page.reload();
      await expect(rows).toHaveCount(20);
      await input.fill("workshop");
      expect(requests).toHaveLength(5);
      await input.press("Enter");
      await expect(rows).toHaveText(["share-1"]);
      await input.fill("event/43");
      await input.press("Enter");
      await expect(rows).toHaveText(["share-2"]);
      await page.getByRole("button", { name: "Clear search" }).click();
      await expect(rows).toHaveCount(45);
      expect(requests).toHaveLength(7);
    });

    test("Links downloads a QR code without creating another link", async ({ page }) => {
      // Older mobile browsers support the URL constructor without URL.canParse.
      await page.addInitScript(() => { URL.canParse = undefined; });
      await signedIn(page);
      const writes = [];
      page.on("request", (request) => {
        if (request.method() !== "GET" && request.url().includes("/short-urls")) writes.push(request.method());
      });
      await page.goto("/dashboard/links");
      const open = page.getByRole("button", { name: "QR code" });
      await fits(page, open);
      if (phone) await checkTouchTargets(open);
      await open.press("Enter");
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText("https://" + link.domain + "/" + link.short_code);
      await expect(dialog.getByRole("img", { name: "Short link QR code" })).toBeVisible();
      for (const format of ["PNG", "SVG"]) {
        const button = dialog.getByRole("button", { name: "Download " + format });
        await reachable(page, dialog, button);
        if (phone) await checkTouchTargets(button);
        const [file] = await Promise.all([page.waitForEvent("download"), button.press("Enter")]);
        expect(file.suggestedFilename()).toBe("qr-" + link.short_code + "." + format.toLowerCase());
        expect(await file.failure()).toBeNull();
      }
      await page.keyboard.press("Escape");
      await expect(open).toBeFocused();
      expect(writes).toEqual([]);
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

    test("Campaigns retries only the unresolved channel with the same code", async ({ page }) => {
      await page.addInitScript(() => { URL.canParse = undefined; });
      await signedIn(page);
      const writes = [];
      await page.route("**/short-urls", (route) => {
        const data = route.request().postDataJSON();
        writes.push(data);
        if (writes.length === 2) return route.abort();
        if (writes.length === 4) return route.fulfill({ status: 409, json: {} });
        const short_url = "https://" + data.domain_name + "/" + data.short_code;
        return route.fulfill({ status: 201, json: { ...data, short_url } });
      });
      await page.route("**/short-urls/*", (route) =>
        route.fulfill({ json: { ...writes[1], code: writes[1].short_code } })
      );
      await openChannels(page);
      const button = (name) => page.getByRole("button", { name, exact: true });
      const create = button("Create 3 links");
      const previews = await page.getByRole("region").locator("output").allTextContents();
      expect(previews).toHaveLength(3);
      for (const [i, href] of previews.entries()) {
        const url = new URL(href);
        expect(url.searchParams.getAll("utm_source")).toEqual([["newsletter", "linkedin", "poster"][i]]);
        expect(url.searchParams.getAll("ref")).toEqual(["1", "2"]);
        expect(url.searchParams.get("utm_medium")).toBe(["email", "social", "qr"][i]);
        expect(url.searchParams.get("utm_campaign")).toBe("Spring & summer");
        expect(url.hash).toBe("#agenda");
      }
      await fits(page, create, button("Newsletter"));
      if (phone) await checkTouchTargets(create, button("Newsletter"));
      expect(writes).toHaveLength(0);
      await create.click({ clickCount: 2 });
      const retry = button("Retry remaining");
      await expect(retry).toBeEnabled();
      expect(writes.map((row) => row.long_url)).toEqual(previews);
      expect(new Set(writes.map((row) => row.short_code)).size).toBe(3);
      await expect(button("Copy link")).toHaveCount(2);
      await expect(button("QR code")).toHaveCount(2);
      await expect(page.getByLabel("Destination URL")).toBeDisabled();
      const newsletter = page.getByRole("region", { name: "Newsletter" });
      expect(writes[0].note).toBe("Spring & summer · Newsletter");
      await newsletter.getByRole("button", { name: "Copy link" }).click();
      await expect.poll(() => page.evaluate(() => window.copied)).toBe(
        "https://" + writes[0].domain_name + "/" + writes[0].short_code
      );
      if (phone) await checkTouchTargets(retry);
      await retry.click();
      await expect(page.getByText("3 of 3 created")).toBeVisible();
      expect(writes).toHaveLength(4);
      expect(writes[3]).toEqual(writes[1]);
      const channel = page.getByRole("region", { name: "LinkedIn post" });
      const copy = channel.getByRole("button", { name: "Copy link" });
      const report = channel.getByRole("link", { name: "Analytics" });
      const qr = channel.getByRole("button", { name: "QR code" });
      await fits(page, channel, copy, qr, report);
      const shortUrl = await channel.locator("output").innerText();
      await qr.click();
      await expect(page.getByRole("dialog")).toContainText(shortUrl);
      await page.keyboard.press("Escape");
      await expect(qr).toBeFocused();
      expect(writes).toHaveLength(4);
      if (phone) await checkTouchTargets(copy, report);
      await copy.click();
      await expect.poll(() => page.evaluate(() => window.copied)).toBe(
        "https://" + writes[1].domain_name + "/" + writes[1].short_code
      );
      await expect(report).toHaveAttribute("href", "/dashboard/analytics?short_code=" + writes[1].short_code);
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
      await expect(page).toHaveURL("/login?view=links");
      await expect(page.getByLabel("Account", { exact: true })).toBeVisible();
    });
  });
}

async function openChannels(page) {
  await page.goto("/campaigns");
  await page.getByRole("button", { name: "Multiple channels" }).click();
  await page.getByLabel("Destination URL").fill(link.long_url);
  await page.getByLabel("Campaign name").fill("Spring & summer");
  for (const name of ["Newsletter", "LinkedIn post", "Printed poster"]) {
    await page.getByRole("button", { name }).click();
  }
}

test("visitors can copy channel previews without private requests", async ({ page }) => {
  const requests = [];
  page.on("request", (req) => {
    if (/short-urls|auth\/users/.test(req.url())) requests.push(req.method());
  });
  await openChannels(page);
  await expect(page.getByRole("link", { name: "Sign in to create links" })).toBeVisible();
  await expect(page.getByRole("button", { name: "QR code" })).toHaveCount(0);
  await page.getByRole("region", { name: "Newsletter" }).getByRole("button").click();
  expect(await page.evaluate(() => window.copied)).toContain("utm_source=newsletter");
  expect(requests).toEqual([]);
});

test("a different short domain cannot produce a campaign QR code", async ({ page }) => {
  await signedIn(page);
  await page.route("**/short-urls", (route) => {
    const data = route.request().postDataJSON();
    const short_url = "https://other.example.org/" + data.short_code;
    return route.fulfill({ status: 201, json: { ...data, short_url } });
  });
  await openChannels(page);
  await page.getByRole("button", { name: "Create 3 links" }).click();
  await expect(page.getByText("Could not confirm this link.")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "QR code" })).toHaveCount(0);
});

test("a taken alias is not a success and a denial stops the batch", async ({ page }) => {
  await signedIn(page);
  let writes = 0;
  await page.route("**/short-urls", (route) =>
    route.fulfill({ status: ++writes === 1 ? 409 : 403, json: {} })
  );
  await openChannels(page);
  await page.getByRole("button", { name: "Create 3 links" }).click();
  await expect(page.getByText(/Short code taken/)).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("Access denied");
  await expect(page.getByText("0 of 3 created")).toBeVisible();
  expect(writes).toBe(2);
});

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

  test("the Links route asks for sign-in without querying private data", async ({
    page,
  }) => {
    const requests = [];
    page.on("request", (req) => {
      if (req.url().includes("/short-urls")) requests.push(req.url());
    });
    await page.goto("/dashboard/links");
    await expect(page).toHaveURL("/login?view=links");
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
            { ...link, short_code: "offsite", domain: "other.example.org", is_active: true },
            { ...link, short_code: "ambiguous/alias", is_active: true },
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
    await expect(page.getByText("Active", { exact: true })).toHaveCount(3);
    await expect(page.getByRole("button", { name: "QR code" })).toHaveCount(1);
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

  test("Open and closed QR codes disappear at expiry", async ({ page }) => {
    await signedIn(page);
    await page.clock.install({ time: new Date("2027-01-06T08:58:00Z") });
    const data = ["first", "second"].map((short_code) => ({
      ...link, domain: link.domain.toUpperCase(), short_code, expire_at: "2027-01-06T09:00:00Z",
    }));
    await page.route("**/short-urls?*", (route) => route.fulfill({ json: { data } }));
    await page.goto("/dashboard/links");
    const actions = page.getByRole("button", { name: "QR code" });
    await expect(actions).toHaveCount(2);
    await actions.first().click();
    const preview = page.getByRole("img", { name: "Short link QR code" });
    await expect(preview).toBeVisible();
    await page.clock.pauseAt(new Date("2027-01-06T08:59:00Z"));
    await page.clock.fastForward(59_000);
    await expect(preview).toBeVisible();
    await page.clock.fastForward(1_000);
    await expect(preview).toHaveCount(0);
    await expect(actions).toHaveCount(0);
    await expect(page.getByText("Expired", { exact: true })).toHaveCount(2);
    await expect(page.getByRole("button", { name: /Download (PNG|SVG)/ })).toHaveCount(0);
  });

  test("Links stops on a repeated cursor without a false empty result", async ({ page }) => {
    await signedIn(page);
    let requests = 0;
    await page.route("**/short-urls?*", (route) => {
      requests++;
      return route.fulfill({ json: { data: [link], next_last_evaluated_key: "same" } });
    });
    await page.goto("/dashboard/links");
    const input = page.getByRole("searchbox");
    await input.fill("missing");
    await input.press("Enter");
    await expect(page.getByRole("alert")).toContainText("repeated");
    await expect(page.getByText(/No links/)).toHaveCount(0);
    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(page.getByText(link.short_code, { exact: true })).toHaveCount(1);
    expect(requests).toBe(2);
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

function campaignLink(short_code, source, medium, path = "/workshop", name = "Spring") {
  const url = new URL(path, link.long_url);
  url.search = new URLSearchParams({ utm_campaign: name, utm_source: source, utm_medium: medium });
  return { ...link, short_code, long_url: url.href };
}

async function campaignData(page) {
  const state = { queries: [], failPage: false, failClicks: false };
  const pages = [
    [campaignLink("first", "newsletter", "email"), campaignLink("other", "newsletter", "email", "/other")],
    [campaignLink("social", "linkedin", "social"), link],
    [campaignLink("second", "newsletter", "email"), campaignLink("print", "poster", "qr")],
  ];
  await page.route("**/short-urls?*", (route) => {
    const i = Number(new URL(route.request().url()).searchParams.get("next_token"));
    if (state.failPage && i === 1) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: { data: pages[i], next_last_evaluated_key: i < 2 ? String(i + 1) : null } });
  });
  await page.route("**/analytics/query", (route) => {
    state.queries.push(route.request().postDataJSON());
    if (state.failClicks) return route.fulfill({ status: 503, json: {} });
    const data = Array.from({ length: 100 }, (_, i) => ({ short_code: "extra-" + i, clicks: 5 }));
    data.push({ short_code: "first", clicks: 2 }, { short_code: "second", clicks: 1 }, { short_code: "social", clicks: 1 });
    return route.fulfill({ json: { data } });
  });
  return state;
}

for (const width of [320, 390, 1280]) {
  test(`campaign comparison across pages at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 390 ? 480 : 800 });
    await signedIn(page);
    const state = await campaignData(page);
    await page.goto("/dashboard/analytics?view=campaigns");
    const choose = page.getByRole("combobox", { name: "Campaign" });
    const refresh = page.getByRole("button", { name: "Refresh" });
    await expect(choose).toBeEnabled();
    expect(state.queries).toHaveLength(0);
    await choose.click();
    await page.getByRole("option", { name: /workshop/ }).click();
    const channels = page.locator("summary");
    await expect(channels).toHaveCount(3);
    await expect(channels.nth(0)).toContainText("2 links");
    for (const [i, value] of ["3 clicks75%", "1 click25%", "0 clicks0%"].entries()) {
      await expect(channels.nth(i)).toContainText(value);
    }
    await expect(page.getByText("4", { exact: true })).toBeVisible();
    await fits(page, choose, refresh, ...await channels.all());
    if (width < 768) await checkTouchTargets(choose, refresh, ...await channels.all());
    await channels.first().press("Enter");
    await expect(page.getByRole("link", { name: "second" })).toHaveAttribute("href", /short_code=second/);
    await choose.click();
    await page.getByRole("option", { name: /other/ }).click();
    await expect(channels).toHaveCount(1);
    await expect(channels.first()).toContainText("0 clicks—");
    expect(state.queries).toHaveLength(1);
    expect(state.queries[0].queries[0]).toMatchObject({ view: { type: "PIE" }, group_by: ["short_code"] });
  });
}

test("campaign comparison never substitutes zero for failed requests", async ({ page }) => {
  await signedIn(page);
  const state = await campaignData(page);
  state.failPage = true;
  await page.goto("/dashboard/analytics?view=campaigns&short_code=first");
  await expect(page.getByRole("alert")).toContainText("Could not load all links");
  await expect(page.getByText("Total clicks")).toHaveCount(0);
  expect(state.queries).toHaveLength(0);
  const refresh = page.getByRole("button", { name: "Refresh" });
  state.failPage = false;
  state.failClicks = true;
  await refresh.click();
  await expect(page.getByRole("alert")).toContainText("Clicks unavailable");
  await expect(page.locator("summary")).toHaveCount(3);
  await expect(page.getByText("0 clicks")).toHaveCount(0);
  state.failClicks = false;
  await refresh.click();
  await expect(page.getByText("4", { exact: true })).toBeVisible();
});

for (const width of [320, 390, 1280]) {
  test("Home totals, recent work and safe retries at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 480 : 800 });
    await signedIn(page);
    const writes = [], queries = [];
    const rows = Array.from({ length: 250 }, (_, i) => ({ ...link, short_code: "item-" + i }));
    rows[249] = { ...campaignLink("latest", "newsletter", "email", "/new", "Spring".repeat(20)), created_at: "2026-06-01" };
    await page.route("**/short-urls?*", route => {
      const start = Number(new URL(route.request().url()).searchParams.get("next_token"));
      return route.fulfill({ json: { data: rows.slice(start, start + 100), next_last_evaluated_key: start < 200 ? String(start + 100) : null } });
    });
    await page.route("**/analytics/query", route => {
      queries.push(route.request().postDataJSON().queries[0]);
      const data = rows.map(row => ({ short_code: row.short_code, clicks: row.short_code === "latest" ? 750 : 1 }));
      return route.fulfill({ json: { data: [...data, { short_code: "deleted", clicks: 1 }] } });
    });
    await page.route("**/short-urls", route => {
      writes.push(route.request().postDataJSON());
      return route.fulfill({ status: writes.length === 1 ? 503 : 409, json: {} });
    });
    await page.route("**/short-urls/*", route => route.fulfill({ json: { ...link, code: writes[0].short_code } }));
    await page.goto("/");
    await expect(page).toHaveURL("/dashboard/home");
    const input = page.getByLabel("Destination URL");
    const shorten = page.getByRole("button", { name: "Shorten link" });
    await expect(shorten).toBeInViewport({ ratio: 1 });
    await expect(page.getByText("250", { exact: true })).toBeVisible();
    await expect(page.getByText("1,000")).toBeVisible();
    await expect(page.getByText("750 · 75%")).toBeVisible();
    await expect(page.getByText("250 · 25%")).toBeVisible();
    await expect(page.getByRole("link", { name: /Spring/ })).toHaveAttribute("href", "/dashboard/analytics?view=campaigns&short_code=latest");
    await fits(page, input, shorten, page.getByText("latest", { exact: true }));
    await input.fill(link.long_url);
    await shorten.evaluate(button => { button.click(); button.click(); });
    await expect(page.getByText(/Could not confirm/)).toBeVisible();
    expect(writes).toHaveLength(1);
    await shorten.click();
    await expect.poll(() => writes[1]).toEqual({ ...writes[0], long_url: link.long_url });
    const copy = page.getByRole("button", { name: "Copy", exact: true });
    await checkTouchTargets(shorten, copy);
    await copy.click();
    await expect.poll(() => page.evaluate(() => window.copied)).toBe("https://" + link.domain + "/" + writes[0].short_code);
    await page.getByRole("link", { name: /Campaigns 1/ }).click();
    await expect(page.getByRole("heading", { name: "Campaigns", exact: true })).toBeVisible();
    if (width < 768) await page.getByRole("button", { name: "Toggle Sidebar" }).click();
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await expect(page).toHaveURL("/dashboard/home");
    await expect(shorten).toBeVisible();
    expect(queries).toHaveLength(1);
    expect(queries[0]).toMatchObject({ view: { type: "PIE" }, group_by: ["short_code"] });
  });
}

test("Home keeps totals independent of missing pages and rejects denied access", async ({ page }) => {
  await page.goto("/dashboard/home");
  await expect(page).toHaveURL("/login?view=home");
  await signedIn(page);
  const state = await campaignData(page);
  state.failPage = true;
  await page.goto("/dashboard/home");
  await expect(page.getByText("Links unavailable.").first()).toBeVisible();
  await expect(page.getByText("504")).toBeVisible();
  const refresh = page.getByRole("button", { name: "Refresh" });
  state.failPage = false;
  state.failClicks = true;
  await refresh.click();
  await expect(page.getByRole("alert")).toContainText("Refresh failed");
  await expect(page.getByText("504")).toBeVisible();
  await page.route("**/analytics/query", route => route.fulfill({ json: { data: null } }));
  await refresh.click();
  await expect(page.getByText(/No clicks recorded/)).toBeVisible();
  await page.route("**/analytics/query", route => route.fulfill({ status: 403, json: {} }));
  await refresh.click();
  await expect(page.getByRole("alert")).toContainText("verify access");
  await expect(page.getByText(/No clicks recorded/)).toHaveCount(0);
});

test("Home retries an unavailable account before requesting private data", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await signedIn(page);
  const requests = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (/\/(auth\/users\/me|short-urls|analytics\/query)$/.test(path)) requests.push(path);
  });
  await page.route("**/auth/users/me", route => route.fulfill({ status: 503, json: {} }), { times: 1 });
  await page.goto("/dashboard/home");
  const retry = page.getByRole("button", { name: "Try again" });
  await fits(page, retry);
  await expect(page.getByText(/Sign in/i)).toHaveCount(1);
  await expect(page.getByText("Destination URL")).toHaveCount(0);
  expect(requests).toHaveLength(1);
  await retry.press("Enter");
  await expect(page.getByText("Welcome back, Reader")).toBeVisible();
  await expect(page).toHaveURL("/dashboard/home");
  expect(requests[1]).toMatch(/\/auth\/users\/me$/);
});

test("Home separates rejected access from an expired session", async ({ page }) => {
  await page.addInitScript(() => {
    if (location.pathname === "/dashboard/home") localStorage.setItem("access_token", "fixture");
  });
  let status = 403;
  await page.route("**/auth/users/me", route => route.fulfill({ status, json: {} }));
  await page.goto("/dashboard/home");
  await expect(page.getByRole("alert")).toContainText("verify access");
  await expect(page.getByText("Try again")).toHaveCount(0);
  await page.getByRole("button", { name: "Sign in again" }).click();
  await expect(page).toHaveURL("/login");
  expect(await page.evaluate(() => localStorage.getItem("access_token"))).toBeNull();
  status = 401;
  await page.goto("/dashboard/home");
  await expect(page).toHaveURL("/login?expired=1");
  expect(await page.evaluate(() => localStorage.getItem("access_token"))).toBeNull();
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("A failed profile refresh keeps sign-out available without a stale account menu", async ({ page }) => {
  await signedIn(page);
  await page.clock.setFixedTime(new Date("2026-06-01T09:00:00Z"));
  await page.goto("/dashboard/links");
  const menu = page.getByRole("button", { name: "Account menu" });
  await expect(menu).toBeVisible();
  await page.route("**/auth/users/me", route => route.fulfill({ status: 503, json: {} }));
  await page.clock.setFixedTime(new Date("2026-06-01T09:02:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await expect(menu).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Account", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("access_token"))).toBeNull();
});
