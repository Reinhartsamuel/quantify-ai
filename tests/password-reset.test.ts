import { afterEach, describe, expect, it, vi } from "vitest";
import { makeTestApp, signUp } from "./helpers.js";

const TRUSTED = "http://localhost:3000";
const jsonHeaders = { "content-type": "application/json", origin: TRUSTED };

describe("forgot-password smoke", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("request -> reset -> sign-in with new password; token single-use + old password rejected", async () => {
    const { app } = await makeTestApp();
    const email = `reset-${crypto.randomUUID()}@example.com`;
    await signUp(app, email); // password: correct-horse-battery

    const logs: string[] = [];
    vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
      logs.push(args.map((a) => String(a)).join(" "));
    });

    const req = await app.request("/api/auth/request-password-reset", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ email }),
    });
    expect(req.status).toBe(200);
    expect(await req.json()).toEqual({ success: true });

    const entry = logs
      .map((l) => {
        try {
          return JSON.parse(l) as Record<string, unknown>;
        } catch {
          return null;
        }
      })
      .find((o) => o && o.type === "password_reset_email_dev_fallback") as
      | { resetUrl: string }
      | undefined;
    expect(entry, "dev fallback should log the reset URL").toBeTruthy();
    const resetUrl = entry!.resetUrl;
    expect(resetUrl).toContain("/reset-password/");
    const token = resetUrl.split("/reset-password/")[1] as string;

    const reset = await app.request("/api/auth/reset-password", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        token,
        password: "new-password-12345",
        confirmPassword: "new-password-12345",
      }),
    });
    expect(reset.status).toBe(200);

    const signIn = await app.request("/api/auth/sign-in", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ email, password: "new-password-12345" }),
    });
    expect(signIn.status).toBe(200);

    const oldPw = await app.request("/api/auth/sign-in", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ email, password: "correct-horse-battery" }),
    });
    expect(oldPw.status).toBe(401);

    const reuse = await app.request("/api/auth/reset-password", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        token,
        password: "another-password-99",
        confirmPassword: "another-password-99",
      }),
    });
    expect(reuse.status).toBe(422);
  });

  it("uses the Brevo API when BREVO_API_KEY is set", async () => {
    const { app } = await makeTestApp({ env: { BREVO_API_KEY: "test-brevo-key" } });
    const email = `brevo-${crypto.randomUUID()}@example.com`;
    await signUp(app, email);

    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ messageId: "x" }), { status: 201 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const req = await app.request("/api/auth/request-password-reset", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ email }),
    });
    expect(req.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toBe("https://api.brevo.com/v3/smtp/email");
    const headers = call[1].headers as Record<string, string>;
    expect(headers["api-key"]).toBe("test-brevo-key");
    const body = JSON.parse(call[1].body as string) as {
      to: Array<{ email: string }>;
      htmlContent: string;
    };
    expect(body.to[0]!.email).toBe(email);
    expect(body.htmlContent).toContain("/reset-password/");
  });
});
