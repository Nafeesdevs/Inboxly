import { ContactsManager } from "@/components/contacts-manager";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Contacts" };

export default async function ContactsPage() {
  await requireUser();
  return (
    <div>
      <PageHeader
        title="Contacts"
        subtitle="Inboxly only ever sends to these people or addresses you type. Add nicknames and relationships so “@machan” or “my manager” resolve correctly."
      />
      <ContactsManager />
    </div>
  );
}
