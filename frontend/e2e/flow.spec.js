import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { DateTime } from "luxon";
import { fileURLToPath } from "node:url";
const project = "meet-scheduler-test-" + randomUUID();
const compose = (...args) =>
  execFileSync(
    "docker",
    [
      "compose",
      "--env-file",
      ".env.example",
      "-p",
      project,
      "-f",
      "docker-compose.yml",
      "-f",
      "frontend/e2e/override.yml",
      ...args,
    ],
    {
      cwd: fileURLToPath(new URL("../../", import.meta.url)),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    },
  ).trim();
test.use({ channel: process.env.BROWSER_CHANNEL || "chromium" });
test("host shares a link, guest books, stale guest recovers and cancellation restores time", async ({
  browser,
}) => {
  test.setTimeout(300000);
  try {
    compose("up", "--build", "-d", "--wait");
    const url = "http://" + compose("port", "frontend", "80");
    const host = await browser.newPage({
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const button = (p, name) => p.getByRole("button", { name, exact: true });
    const click = (name, p = host) => button(p, name).click();
    const errors = [];
    host.on("pageerror", (e) => errors.push(e.message));
    await host.route(
      "**/api/health",
      (route) => route.fulfill({ status: 404 }),
      { times: 1 },
    );
    await host.route(
      "**/api/auth/login",
      (route) =>
        route.fulfill({
          status: 200,
          contentType: "text/html",
          body: "<!doctype html><html></html>",
        }),
      { times: 1 },
    );
    await host.route(
      "**/api/auth/login",
      (route) =>
        route.fulfill({
          status: 404,
          json: { error: { code: "NOT_FOUND", message: "Not Found" } },
        }),
      { times: 1 },
    );
    await host.goto(url);
    await host.getByLabel("Email").fill("demo@example.test");
    await host.getByLabel("Password").fill(randomUUID());
    await click("Sign in");
    await expect(host.getByText(/Unexpected API response/)).toBeVisible();
    expect(
      await host.evaluate(() => sessionStorage.getItem("token")),
    ).toBeNull();
    await host.reload();
    await host.getByLabel("Email").fill("demo@example.test");
    await host.getByLabel("Password").fill(randomUUID());
    await click("Sign in");
    await expect(host.getByText(/Unexpected API response/)).toBeVisible();
    await expect(
      host.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    expect(errors).toEqual([]);
    await host.reload();
    await click("Create an account");
    await host.getByLabel("Username").fill("host");
    await host.getByLabel("Email").fill("host@example.test");
    await host.getByLabel("Password").fill(randomUUID());
    await host.getByLabel("Time zone").selectOption("UTC");
    await click("Create account");

    await host.getByText("Meeting types", { exact: true }).first().click();
    await click("New meeting type");
    await expect(host.getByLabel("Monday start 1")).toHaveValue("11:00");
    await expect(host.getByLabel("Friday end 1")).toHaveValue("18:00");
    await expect(host.getByLabel("Sunday", { exact: true })).not.toBeChecked();
    await host.getByLabel("Saturday", { exact: true }).check();
    await expect(host.getByLabel("Saturday start 1")).toHaveValue("11:00");
    await host.getByLabel("Monday start 1").fill("09:00");
    const meetingUrl = "https://meet.example.test/room-42";
    await host.getByLabel("Meeting link").fill(meetingUrl);
    await host.getByLabel("Title").fill("Intro");
    await host.getByLabel("Link slug").fill("intro");
    const monday = DateTime.utc().startOf("week").plus({ weeks: 1 });
    await host.getByLabel("From date").fill(monday.toISODate());
    await host.getByLabel("To date").fill(monday.toISODate());
    await click("Save meeting type");
    await click("Edit");
    await expect(host.getByLabel("Monday start 1")).toHaveValue("09:00");
    await expect(host.getByLabel("Saturday", { exact: true })).toBeChecked();
    await click("Cancel");
    await click("Copy booking link");
    await expect(host.getByText("Link copied")).toBeVisible();
    const link = await host.evaluate(() => navigator.clipboard.readText());
    expect(link).toBe(url + "/book/host/intro");

    const guests = [];
    for (const width of [390, 1280]) {
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        timezoneId: "UTC",
      });
      guests.push(page);
      await page.goto(link);
      await page.getByLabel("Time zone").selectOption("Asia/Kolkata");
      await expect(button(page, "Next month")).toBeDisabled();
      await expect(button(page, "Previous month")).toBeDisabled();
      await click(monday.toISODate(), page);
      await page
        .getByRole("button", { name: /2:30 PM/ })
        .first()
        .waitFor();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page
        .getByRole("button", { name: /2:30 PM/ })
        .first()
        .click();
      await page.getByLabel("Name", { exact: true }).fill("Tara");
      await page.getByLabel("Email").fill("tara@example.test");
    }
    const [first, second] = guests;
    await expect(first.getByText(meetingUrl)).toHaveCount(0);
    await click("Confirm booking", first);
    await expect(first.getByText("Meeting confirmed")).toBeVisible();
    await expect(
      first.getByRole("link", { name: "Join meeting" }),
    ).toHaveAttribute("href", meetingUrl);
    await expect(button(first, "Copy meeting link")).toBeVisible();
    await click("Confirm booking", second);
    await expect(second.getByText(/no longer available/)).toBeVisible();
    await expect(second.getByRole("button", { name: /3:00 PM/ })).toBeVisible();
    await expect(second.getByRole("button", { name: /2:30 PM/ })).toHaveCount(
      0,
    );
    await host.getByText("Bookings", { exact: true }).click();
    await expect(host.getByText(/tara@example.test/)).toBeVisible();
    await expect(
      host.getByRole("link", { name: "Join meeting" }),
    ).toHaveAttribute("href", meetingUrl);
    await click("Copy meeting link");
    await expect
      .poll(() => host.evaluate(() => navigator.clipboard.readText()))
      .toBe(meetingUrl);
    host.once("dialog", (d) => d.accept());
    await click("Cancel meeting");
    await expect(host.getByText("Meeting cancelled")).toBeVisible();
    await second.getByLabel("Time zone").selectOption("UTC");
    await second.getByLabel("Time zone").selectOption("Asia/Kolkata");
    await click(monday.toISODate(), second);
    await expect(second.getByRole("button", { name: /2:30 PM/ })).toBeVisible();
  } finally {
    compose("down", "-v");
  }
});
