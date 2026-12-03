import { InboxView } from "@/components/inbox-view";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Inbox" };

export default async function InboxPage() {
  await requireUser();
  return (
    <div>
      <PageHeader
        title="Inbox summary"
        subtitle="What came in, summarised in your language, with smart replies that go through Fact-Lock and the Send Firewall like any draft."
      />
      <InboxView />
    </div>
  );
}
