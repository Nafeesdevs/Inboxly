import type { ProviderId } from "@inboxly/shared";
import { GmailProvider } from "./gmail";
import { OutlookProvider } from "./outlook";
import { DemoProvider } from "./demo";
import type { MailProvider } from "./types";

export * from "./types";
export * from "./mime";
export * from "./oauth";
export { GmailProvider } from "./gmail";
export { OutlookProvider } from "./outlook";
export { DemoProvider, DEMO_CONTACTS } from "./demo";

export function createProvider(provider: ProviderId, accessToken: string, scopes: string[] = []): MailProvider {
  switch (provider) {
    case "google":
      return new GmailProvider(accessToken, scopes);
    case "microsoft":
      return new OutlookProvider(accessToken, scopes);
    case "demo":
      return new DemoProvider();
  }
}
