import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "@/components/icons";
import { UserFacingError } from "@inboxly/core";
import { DraftReview } from "@/components/draft-review";
import { requireUser } from "@/lib/session";
import { getDraftView } from "@/lib/views";

export const metadata = { title: "Review draft" };

export default async function DraftPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const draft = await getDraftView(user.id, id).catch((err) => {
    if (err instanceof UserFacingError && err.status === 404) notFound();
    throw err;
  });

  return (
    <div className="space-y-5">
      <Link href="/app/drafts" className="inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-900">
        <ArrowLeft className="size-4" /> All drafts
      </Link>
      <DraftReview initial={draft} />
    </div>
  );
}
