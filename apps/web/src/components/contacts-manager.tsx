"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Trash2, UserPlus, Users } from "@/components/icons";
import { api, ApiError } from "@/lib/client";
import { Badge, Button, Card, EmptyState, Field, Input, SkeletonRows } from "./ui";

interface Contact {
  id: string;
  name: string;
  email: string;
  aliases: string[];
  relationship: string | null;
  toneProfile: { formality: "casual" | "neutral" | "formal"; greeting?: string; signoff?: string } | null;
  sendCount: number;
  source: string;
}

const RELATIONSHIPS = ["", "manager", "colleague", "client", "friend", "family", "other"];

export function ContactsManager() {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Contact[] | null>(null);
  const [editing, setEditing] = useState<Contact | "new" | null>(null);

  const load = useCallback(() => {
    api<Contact[]>(`/api/contacts${q ? `?q=${encodeURIComponent(q)}` : ""}`).then(setItems);
  }, [q]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <Card>
        <div className="flex items-center gap-3 border-b border-ink-100 p-4">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, nickname or email" className="pl-9" />
          </div>
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-4" /> Add
          </Button>
        </div>
        {items === null ? (
          <SkeletonRows rows={4} />
        ) : items.length === 0 ? (
          <EmptyState icon={<Users className="size-5" />} title="No contacts yet" body="Connect a mailbox to import contacts, or add one manually." />
        ) : (
          <ul className="divide-y divide-ink-100">
            {items.map((c) => (
              <li key={c.id}>
                <button onClick={() => setEditing(c)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-ink-50">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ink-100 text-sm font-semibold text-ink-700">
                    {c.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink-900">
                      {c.name}
                      {c.aliases.length > 0 && <span className="ml-2 text-xs font-normal text-ink-400">aka {c.aliases.join(", ")}</span>}
                    </p>
                    <p className="truncate text-sm text-ink-500">{c.email}</p>
                  </div>
                  {c.relationship && <Badge tone="violet">{c.relationship}</Badge>}
                  {c.sendCount > 0 && <span className="text-xs text-ink-400">{c.sendCount} sent</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div>
        {editing ? (
          <ContactForm
            key={editing === "new" ? "new" : editing.id}
            contact={editing === "new" ? null : editing}
            onDone={() => {
              setEditing(null);
              load();
            }}
          />
        ) : (
          <Card className="p-5 text-sm text-ink-500">
            <UserPlus className="mb-3 size-5 text-ink-500" />
            Select a contact to add nicknames (e.g. “machan”, “ஜஸ்டின்”), a relationship (“manager” makes “my manager” work) and a preferred tone.
          </Card>
        )}
      </div>
    </div>
  );
}

function ContactForm({ contact, onDone }: { contact: Contact | null; onDone: () => void }) {
  const [name, setName] = useState(contact?.name ?? "");
  const [email, setEmail] = useState(contact?.email ?? "");
  const [aliases, setAliases] = useState(contact?.aliases.join(", ") ?? "");
  const [relationship, setRelationship] = useState(contact?.relationship ?? "");
  const [formality, setFormality] = useState(contact?.toneProfile?.formality ?? "neutral");
  const [greeting, setGreeting] = useState(contact?.toneProfile?.greeting ?? "");
  const [signoff, setSignoff] = useState(contact?.toneProfile?.signoff ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const payload = {
        name,
        email,
        aliases: aliases.split(",").map((a) => a.trim()).filter(Boolean),
        relationship: relationship || null,
        toneProfile: { formality, ...(greeting ? { greeting } : {}), ...(signoff ? { signoff } : {}) },
      };
      if (contact) await api(`/api/contacts/${contact.id}`, { method: "PATCH", body: payload });
      else await api("/api/contacts", { body: payload });
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!contact || !confirm(`Delete ${contact.name}?`)) return;
    await api(`/api/contacts/${contact.id}`, { method: "DELETE" });
    onDone();
  };

  return (
    <Card className="space-y-4 p-5">
      <p className="font-semibold text-ink-900">{contact ? "Edit contact" : "New contact"}</p>
      <Field label="Name">
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Email">
        <Input value={email} onChange={(e) => setEmail(e.target.value)} disabled={!!contact} type="email" />
      </Field>
      <Field label="Nicknames" hint="Comma-separated. Any script: machan, ஜஸ்டின், Justyn">
        <Input value={aliases} onChange={(e) => setAliases(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Relationship">
          <select value={relationship} onChange={(e) => setRelationship(e.target.value)} className="h-10 w-full well rounded-[10px] px-3 text-sm">
            {RELATIONSHIPS.map((r) => (
              <option key={r} value={r}>
                {r || "—"}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tone">
          <select
            value={formality}
            onChange={(e) => setFormality(e.target.value as "casual" | "neutral" | "formal")}
            className="h-10 w-full well rounded-[10px] px-3 text-sm"
          >
            <option value="casual">Casual</option>
            <option value="neutral">Neutral</option>
            <option value="formal">Formal</option>
          </select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Greeting">
          <Input value={greeting} onChange={(e) => setGreeting(e.target.value)} placeholder="Hi / Dear / Hey" />
        </Field>
        <Field label="Sign-off">
          <Input value={signoff} onChange={(e) => setSignoff(e.target.value)} placeholder="Regards," />
        </Field>
      </div>
      {error && <p className="text-sm text-rose-600">{error}</p>}
      <div className="flex items-center justify-between">
        {contact ? (
          <Button variant="ghost" size="sm" onClick={remove} className="text-rose-600">
            <Trash2 className="size-3.5" /> Delete
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onDone}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy}>
            Save
          </Button>
        </div>
      </div>
    </Card>
  );
}
