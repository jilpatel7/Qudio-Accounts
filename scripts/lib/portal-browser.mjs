import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export async function verifyPortalBrowser({
  origin,
  email,
  password,
  web,
  requestId,
  invoiceId,
}) {
  const executable = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ].find(existsSync);
  assert.ok(executable, "Chrome or Edge is required for browser checks");
  const profile = mkdtempSync(path.join(tmpdir(), "qudio-portal-browser-"));
  const browser = spawn(
    executable,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-extensions",
      "--disable-background-networking",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  let socket, closeBrowser, captureFailure;
  try {
    const portFile = path.join(profile, "DevToolsActivePort");
    for (let attempt = 0; attempt < 100 && !existsSync(portFile); attempt++)
      await pause(100);
    assert.ok(existsSync(portFile), "Browser debugging endpoint started");
    const port = readFileSync(portFile, "utf8").split(/\r?\n/)[0];
    const target = await (
      await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {
        method: "PUT",
      })
    ).json();
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    let sequence = 0;
    const pending = new Map();
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data),
        task = pending.get(message.id);
      if (task) {
        pending.delete(message.id);
        clearTimeout(task.timeout);
        message.error
          ? task.reject(Error(JSON.stringify(message.error)))
          : task.resolve(message.result);
      }
    });
    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++sequence;
        const timeout = setTimeout(() => {
          pending.delete(id);
          reject(Error(`Browser command timed out: ${method}`));
        }, 15000);
        pending.set(id, { resolve, reject, timeout });
        socket.send(JSON.stringify({ id, method, params }));
      });
    closeBrowser = () => send("Browser.close");
    captureFailure = async () => {
      const screenshot = await send("Page.captureScreenshot", {
        format: "png",
      });
      writeFileSync(
        path.resolve(".next/portal-browser-failure.png"),
        Buffer.from(screenshot.data, "base64"),
      );
      const info = await send("Runtime.evaluate", {
        expression:
          "JSON.stringify({path:location.pathname,title:document.title,alerts:[...document.querySelectorAll('[role=alert]')].map(x=>x.innerText),forms:document.forms.length,buttons:[...document.querySelectorAll('button')].map(x=>x.innerText)})",
        returnByValue: true,
      });
      writeFileSync(
        path.resolve(".next/portal-browser-failure.json"),
        info.result.value,
      );
    };
    await send("Page.enable");
    await send("Page.bringToFront");
    await send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await send("Network.enable");
    const evaluate = async (expression) => {
      const result = await send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (result.exceptionDetails)
        throw Error(
          result.exceptionDetails.exception?.description ??
            result.exceptionDetails.text,
        );
      return result.result.value;
    };
    async function navigate(route, expected) {
      await send("Page.navigate", { url: origin + route });
      for (let attempt = 0; attempt < 150; attempt++) {
        if (
          await evaluate(
            `document.readyState === 'complete' && document.body.innerText.includes(${JSON.stringify(expected)})`,
          )
        )
          return;
        await pause(100);
      }
      throw Error(`Browser did not render ${route}`);
    }
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await send("Network.clearBrowserCookies");
    await navigate("/portal/login", "Welcome to your client space.");
    await pause(500);
    await evaluate(`(() => {
      const form = document.querySelector('form.auth-form');
      if (!form) return false;
      form.querySelector('input[name=email]').value = ${JSON.stringify(email)};
      form.querySelector('input[name=password]').value = ${JSON.stringify(password)};
      form.requestSubmit();
      return true;
    })()`);
    for (let attempt = 0; attempt < 150; attempt++) {
      if (
        await evaluate(
          "document.body.innerText.includes('Latest from your firm')",
        )
      )
        break;
      await pause(100);
    }
    assert.equal(
      await evaluate(
        "document.body.innerText.includes('Latest from your firm')",
      ),
      true,
      `The real email/password form signs a client into the portal: ${await evaluate("document.querySelector('.auth-error')?.innerText ?? location.pathname")}`,
    );
    // First-visit guidance is optional; dismiss it before testing the portal flows.
    for (let attempt = 0; attempt < 100; attempt++) {
      if (
        await evaluate(
          "Boolean(document.querySelector('[data-onboarding-state]') && document.querySelector('[data-onboarding-state]').getAttribute('data-onboarding-state') !== 'loading')",
        )
      )
        break;
      await pause(100);
    }
    if (
      await evaluate(
        "document.querySelector('[data-onboarding-state]')?.getAttribute('data-onboarding-state') === 'unseen'",
      )
    ) {
      await evaluate(
        "[...document.querySelectorAll('.ob-dialog button')].find(button => button.textContent.trim() === 'Skip for now')?.click()",
      );
      for (let attempt = 0; attempt < 100; attempt++) {
        if (
          await evaluate(
            "!document.querySelector('.ob-dialog[data-state=open]')",
          )
        )
          break;
        await pause(100);
      }
    }
    assert.equal(
      await evaluate(
        "document.documentElement.scrollWidth <= window.innerWidth",
      ),
      true,
      "Overview fits the mobile viewport",
    );
    assert.equal(
      await evaluate(
        "document.querySelector('.pt-stats a:first-child strong').innerText",
      ),
      "1",
      "Overview shows the published open request count",
    );
    await send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Tab",
      code: "Tab",
      windowsVirtualKeyCode: 9,
    });
    await send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Tab",
      code: "Tab",
      windowsVirtualKeyCode: 9,
    });
    assert.equal(
      await evaluate("document.activeElement.tagName !== 'BODY'"),
      true,
      "Keyboard Tab reaches a control",
    );
    await navigate(`${web}/requests/${requestId}`, "Send your documents");
    const fixture = path.join(profile, "browser-statement.pdf");
    writeFileSync(fixture, "%PDF-1.7\nBrowser portal fixture");
    const root = await send("DOM.getDocument"),
      fileInput = await send("DOM.querySelector", {
        nodeId: root.root.nodeId,
        selector: ".pt-upload input[type=file]",
      });
    await send("DOM.setFileInputFiles", {
      nodeId: fileInput.nodeId,
      files: [fixture],
    });
    await pause(500);
    await evaluate("document.querySelector('.pt-upload button').click()");
    let uploaded = false;
    for (let attempt = 0; attempt < 150; attempt++) {
      uploaded = await evaluate(
        "document.body.innerText.includes('browser-statement.pdf')",
      );
      if (uploaded) break;
      await pause(100);
    }
    assert.equal(
      uploaded,
      true,
      "The hydrated mobile upload form publishes a real file",
    );
    assert.equal(
      await evaluate(
        "document.documentElement.scrollWidth <= window.innerWidth",
      ),
      true,
      "Request and file cards fit mobile width",
    );
    const screenshot = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    writeFileSync(
      path.resolve(".next/portal-preview-mobile.png"),
      Buffer.from(screenshot.data, "base64"),
    );
    await navigate(`${web}/billing/${invoiceId}`, "PROFESSIONAL FEE INVOICE");
    assert.equal(
      await evaluate(
        "document.querySelector('.pt-invoice').innerText.includes('Professional fees')",
      ),
      true,
    );
    await send("Emulation.setEmulatedMedia", { media: "print" });
    assert.equal(
      await evaluate(
        "getComputedStyle(document.querySelector('.pt-header')).display",
      ),
      "none",
      "Print view hides portal navigation",
    );
    const pdf = await send("Page.printToPDF", { printBackground: true });
    assert.ok(
      Buffer.from(pdf.data, "base64").length > 1000,
      "Invoice produces a printable PDF",
    );
    await send("Emulation.setEmulatedMedia", { media: "screen" });
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await navigate(web, "Latest from your firm");
    assert.equal(
      await evaluate(
        "document.documentElement.scrollWidth <= window.innerWidth",
      ),
      true,
      "Overview fits desktop width",
    );
    const desktop = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    writeFileSync(
      path.resolve(".next/portal-preview-desktop.png"),
      Buffer.from(desktop.data, "base64"),
    );
  } catch (error) {
    await captureFailure?.().catch(() => undefined);
    throw error;
  } finally {
    await closeBrowser?.().catch(() => undefined);
    socket?.close();
    browser.kill();
  }
}
