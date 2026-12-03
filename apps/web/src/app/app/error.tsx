"use client";

import { AlertTriangle } from "@/components/icons";
import { Button, Card } from "@/components/ui";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <Card className="mx-auto mt-10 max-w-lg p-8 text-center">
      <AlertTriangle className="mx-auto size-8 text-amber-500" />
      <h2 className="mt-3 text-lg font-semibold text-ink-950">Something went wrong</h2>
      <p className="mt-1 text-sm text-ink-500">It's been logged. If the database or Redis is down, the Status page will show it.</p>
      <Button className="mt-5" onClick={reset}>
        Try again
      </Button>
    </Card>
  );
}
