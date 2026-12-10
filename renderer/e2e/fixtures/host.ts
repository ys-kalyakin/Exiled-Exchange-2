import { expect, type Page, type WebSocketRoute } from "@playwright/test";
import type { IpcEvent, IpcEventPayload } from "../../../ipc/types";

export interface ProxyResponse {
  status?: number;
  json: unknown;
}

export interface HostMockOptions {
  /**
   * Full config returned by `GET /config`. `null` (default) lets the app build
   * its normal default config.
   */
  config?: unknown | null;
  /** Resolve a `/proxy/**` request to a JSON response, or undefined to 404. */
  proxy?: (url: string) => ProxyResponse | undefined;
}

export class HostMock {
  readonly clientEvents: IpcEvent[] = [];
  private socket?: WebSocketRoute;

  constructor(private readonly page: Page) {}

  attach(socket: WebSocketRoute) {
    this.socket = socket;
    socket.onMessage((message) => {
      try {
        this.clientEvents.push(JSON.parse(String(message)) as IpcEvent);
      } catch {
        // ignore malformed frames; the app never sends them
      }
    });
  }

  emit<Name extends IpcEvent["name"]>(
    name: Name,
    payload: IpcEventPayload<Name>,
  ) {
    if (!this.socket) {
      throw new Error(
        `Cannot emit ${name}: the app has not opened the /events WebSocket yet`,
      );
    }
    this.socket.send(JSON.stringify({ name, payload }));
  }

  async waitForClientEvent<Name extends IpcEvent["name"]>(
    name: Name,
    options: { after?: number; timeout?: number } = {},
  ): Promise<IpcEventPayload<Name>> {
    const after = options.after ?? 0;
    const timeout = options.timeout ?? 15_000;
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const event = this.clientEvents
        .slice(after)
        .find((candidate) => candidate.name === name);
      if (event) return event.payload as IpcEventPayload<Name>;
      await this.page.waitForTimeout(50);
    }
    throw new Error(
      `Timed out waiting for ${name}; captured: ${
        this.clientEvents.map((event) => event.name).join(", ") || "none"
      }`,
    );
  }

  async waitForReady() {
    await expect(
      this.page.getByPlaceholder(/price check/i).first(),
    ).toBeVisible();
  }
}

export async function mockHost(
  page: Page,
  options: HostMockOptions = {},
): Promise<HostMock> {
  const contents =
    options.config === undefined || options.config === null
      ? null
      : JSON.stringify(options.config);

  await page.route("**/config", (route) =>
    route.fulfill({
      json: {
        contents,
        version: "test",
        updater: { state: "initial" },
      },
    }),
  );

  await page.route("**/proxy/**", (route) => {
    const response = options.proxy?.(route.request().url());
    return response
      ? route.fulfill({ status: response.status ?? 200, json: response.json })
      : route.fulfill({ status: 404, json: { error: "not mocked" } });
  });

  const host = new HostMock(page);
  await page.routeWebSocket("**/events", (socket) => host.attach(socket));
  return host;
}
