import assert from "node:assert/strict";

export function createCookieJar() {
  const cookies = new Map();
  return {
    header: () =>
      [...cookies].map(([key, value]) => `${key}=${value}`).join("; "),
    receive(response) {
      for (const cookie of response.headers.getSetCookie()) {
        const pair = cookie.split(";")[0],
          split = pair.indexOf("=");
        const key = pair.slice(0, split),
          value = pair.slice(split + 1);
        if (!value || /max-age=0/i.test(cookie)) cookies.delete(key);
        else cookies.set(key, value);
      }
    },
  };
}

export async function requestJSON(
  origin,
  path,
  body,
  cookies,
  extraHeaders = {},
  method = body ? "POST" : "GET",
) {
  const response = await fetch(`${origin}${path}`, {
    method,
    headers: {
      Origin: origin,
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(cookies ? { Cookie: cookies.header() } : {}),
      ...extraHeaders,
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
    signal: AbortSignal.timeout(20000),
  });
  assert.equal(
    response.headers.has("x-qudio-auth-operation"),
    false,
    "Internal operation metadata must remain server-side",
  );
  assert.equal(
    response.headers.has("x-qudio-mfa-replacement-proof"),
    false,
    "Internal MFA authorization must remain server-side",
  );
  cookies?.receive(response);
  const json = response.headers
    .get("content-type")
    ?.includes("application/json")
    ? await response.json()
    : null;
  return { response, json };
}

export function requestAuth(origin, route, body, cookies, headers) {
  return requestJSON(origin, `/api/auth/${route}`, body, cookies, headers);
}

export async function findEmailLink({ origin, email, subject, messages }) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const inbox = await (
      await fetch(
        `http://127.0.0.1:8025/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
        { signal: AbortSignal.timeout(5000) },
      )
    ).json();
    for (const message of inbox.messages ?? []) {
      messages.add(message.ID);
      if (message.Subject !== subject) continue;
      const detail = await (
        await fetch(`http://127.0.0.1:8025/api/v1/message/${message.ID}`)
      ).json();
      const match = detail.Text?.match(/https?:\/\/[^\s]+/);
      if (match) {
        const url = new URL(match[0]);
        assert.equal(
          url.origin,
          origin,
          "Authentication email used an unexpected origin",
        );
        return url;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(
    "Expected authentication email did not reach the local inbox.",
  );
}

export async function followMailAuthLink(origin, initialURL) {
  let url = initialURL;
  for (let step = 0; step < 5; step++) {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    const location = response.headers.get("location");
    if (!location)
      throw new Error("Authentication link did not redirect as expected.");
    const target = new URL(location, origin);
    assert.equal(
      target.origin,
      origin,
      "Authentication link escaped the configured origin",
    );
    if (!target.pathname.startsWith("/api/auth/")) return target;
    url = target;
  }
  throw new Error("Unexpected authentication redirect chain.");
}
