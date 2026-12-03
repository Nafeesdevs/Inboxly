import { TemplatesManager } from "@/components/templates-manager";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Templates" };

export default async function TemplatesPage() {
  const user = await requireUser();
  return (
    <div>
      <PageHeader
        title="Templates & daily drafts"
        subtitle={`Save commands you use often. Scheduled templates prepare a draft for you (in ${user.timezone}). They never send without your approval.`}
      />
      <TemplatesManager />
    </div>
  );
}
