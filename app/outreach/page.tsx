"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { HERO_ID, useDeal } from "@/components/DealProvider";
import { Chip, EmptyState, LiveDot, Panel, SourceChip } from "@/components/ui";
import { gmail } from "@/lib/adapters/gmail";
import { OPERATOR_EMAIL } from "@/lib/config";
import { XERO_FILES } from "@/lib/adapters/xero";
import type {
  Channel,
  Conversation,
  ConversationMessage,
  OutreachDraftSet,
  Target,
} from "@/lib/types";

const STAGE_CHIPS: { key: string; label: string }[] = [
  { key: "cold", label: "COLD" },
  { key: "replied", label: "REPLIED" },
  { key: "meeting", label: "MEETING" },
  { key: "rfi_issued", label: "RFI ISSUED" },
  { key: "rfi_fulfilled", label: "RFI FULFILLED" },
];

export default function OutreachPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted">Loading…</div>}>
      <OutreachInner />
    </Suspense>
  );
}

function OutreachInner() {
  const router = useRouter();
  const params = useSearchParams();
  const d = useDeal();

  const targetId = params.get("target") ?? d.selectedTargetId ?? HERO_ID;
  const target = d.targets.find((t) => t.id === targetId);
  const contact = d.contacts[targetId];

  const [tab, setTab] = useState<"drafts" | "inbox">("drafts");
  const [loading, setLoading] = useState(false);
  const [source, setSource] = useState<"live" | "fallback" | null>(null);

  const drafts = d.drafts[targetId];

  useEffect(() => {
    if (!contact || drafts || loading) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const res = await fetch("/api/outreach", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetId }),
        });
        const data = (await res.json()) as {
          drafts: OutreachDraftSet;
          source: "live" | "fallback";
        };
        if (!cancelled) {
          d.setDrafts(targetId, data.drafts);
          setSource(data.source);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId, contact, drafts]);

  if (!target || !contact) {
    return (
      <div className="p-6">
        <EmptyState
          title="Nothing to write yet"
          body="Enrich a target's owner record first — the drafts are built from those signals."
          action={
            <button className="btn-primary" onClick={() => router.push("/targets")}>
              Back to targets
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Outreach</h1>
          <p className="text-2xs text-muted mt-0.5">
            {contact.name} · {target.companyName}
          </p>
        </div>
        <div className="flex items-center gap-1 bg-ink-800 border border-ink-600 rounded-md p-1">
          {(["drafts", "inbox"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded text-2xs uppercase tracking-wide font-medium transition-colors ${
                tab === t ? "bg-ink-600 text-bright" : "text-muted hover:text-bright"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {tab === "drafts" ? (
        <DraftsTab
          targetId={targetId}
          drafts={drafts}
          loading={loading}
          source={source}
          onGoInbox={() => setTab("inbox")}
        />
      ) : (
        <InboxTab target={target} onOpenDealRoom={() => router.push("/deal-room")} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Drafts
// ---------------------------------------------------------------------------

function DraftsTab({
  targetId,
  drafts,
  loading,
  source,
  onGoInbox,
}: {
  targetId: string;
  drafts?: OutreachDraftSet;
  loading: boolean;
  source: "live" | "fallback" | null;
  onGoInbox: () => void;
}) {
  const d = useDeal();
  const anyApproved = (["email", "linkedin", "whatsapp"] as Channel[]).some(
    (c) => d.approvals[`${targetId}:${c}`],
  );

  if (loading || !drafts) {
    return (
      <Panel title="AI SDR" subtitle="Drafting three channel-native approaches">
        <div className="flex items-center gap-2 text-sm text-muted py-6">
          <LiveDot />
          Writing drafts…
        </div>
      </Panel>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="label-xs">Angle</span>
          <Chip tone="amber">SUCCESSION</Chip>
          {source === "fallback" && <Chip tone="neutral">SEEDED</Chip>}
        </div>
        {anyApproved && (
          <button className="btn-ghost !py-1.5 !text-2xs" onClick={onGoInbox}>
            View inbox ›
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
        <EmailCard targetId={targetId} draft={drafts.email} />
        <LinkedInCard targetId={targetId} draft={drafts.linkedin} />
        <WhatsAppCard targetId={targetId} draft={drafts.whatsapp} />
      </div>
    </div>
  );
}

function ApprovalBar({
  targetId,
  channel,
}: {
  targetId: string;
  channel: Channel;
}) {
  const d = useDeal();
  const [editing, setEditing] = useState(false);
  const approved = d.approvals[`${targetId}:${channel}`];

  if (approved) {
    return (
      <div className="border-t border-amber/30">
        <div className="bg-amber-faint px-4 py-2 flex items-center gap-2 border-b border-amber/20">
          <span className="text-2xs uppercase tracking-[0.14em] text-amber font-semibold">
            ⬥ Human gate
          </span>
          <span className="text-2xs text-amber/80">
            Approved by operator
          </span>
        </div>
        <div className="px-4 py-2.5 flex items-center gap-2 text-2xs text-mint">
          <LiveDot />
          Approved — queued for send
        </div>
      </div>
    );
  }

  return (
    <div className="border-t border-ink-600 px-4 py-3 flex items-center gap-2">
      <button
        className="btn-amber !py-1.5 !px-3 !text-2xs"
        onClick={() => d.approve(targetId, channel)}
      >
        Approve
      </button>
      <button
        className="btn-ghost !py-1.5 !px-3 !text-2xs"
        onClick={() => setEditing((e) => !e)}
      >
        {editing ? "Done" : "Edit"}
      </button>
      {editing && (
        <span className="text-2xs text-muted ml-1">
          Prototype — edits are not persisted
        </span>
      )}
    </div>
  );
}

function EmailCard({
  targetId,
  draft,
}: {
  targetId: string;
  draft: OutreachDraftSet["email"];
}) {
  const d = useDeal();
  const contact = d.contacts[targetId];
  return (
    <div className="panel overflow-hidden animate-rise">
      <div className="panel-header !py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-5 w-5 rounded bg-[#EA4335] text-white text-[10px] font-bold flex items-center justify-center">
            M
          </span>
          <span className="text-2xs uppercase tracking-wide text-muted font-medium">
            Gmail
          </span>
        </div>
        <Chip tone="neutral">~120 WORDS</Chip>
      </div>
      <div className="px-4 py-3 border-b border-ink-700 space-y-1 text-2xs">
        <div className="flex gap-2">
          <span className="text-muted w-12 shrink-0">From</span>
          <span className="text-bright/85">{OPERATOR_EMAIL}</span>
        </div>
        <div className="flex gap-2">
          <span className="text-muted w-12 shrink-0">To</span>
          <span className="text-bright/85">{contact?.email}</span>
        </div>
        <div className="flex gap-2">
          <span className="text-muted w-12 shrink-0">Subject</span>
          <span className="text-bright font-medium">{draft.subject}</span>
        </div>
      </div>
      <div className="px-4 py-4 text-sm leading-relaxed text-bright/90 whitespace-pre-wrap max-h-80 overflow-y-auto">
        {draft.body}
      </div>
      <ApprovalBar targetId={targetId} channel="email" />
    </div>
  );
}

function LinkedInCard({
  targetId,
  draft,
}: {
  targetId: string;
  draft: OutreachDraftSet["linkedin"];
}) {
  const d = useDeal();
  const contact = d.contacts[targetId];
  return (
    <div className="panel overflow-hidden animate-rise">
      <div className="panel-header !py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-5 w-5 rounded bg-[#0A66C2] text-white text-[10px] font-bold flex items-center justify-center">
            in
          </span>
          <span className="text-2xs uppercase tracking-wide text-muted font-medium">
            LinkedIn
          </span>
        </div>
        <Chip tone="neutral">~60 WORDS</Chip>
      </div>
      <div className="px-4 py-3 border-b border-ink-700 flex items-center gap-2.5">
        <div className="h-8 w-8 rounded-full bg-ink-700 border border-ink-500 flex items-center justify-center text-2xs font-semibold text-muted">
          {contact?.name
            .split(" ")
            .map((n) => n[0])
            .join("")}
        </div>
        <div className="min-w-0">
          <div className="text-sm text-bright">{contact?.name}</div>
          <div className="text-2xs text-muted truncate">{contact?.role}</div>
        </div>
      </div>
      <div className="px-4 py-4 text-sm leading-relaxed text-bright/90 whitespace-pre-wrap max-h-80 overflow-y-auto">
        {draft.body}
      </div>
      <ApprovalBar targetId={targetId} channel="linkedin" />
    </div>
  );
}

function WhatsAppCard({
  targetId,
  draft,
}: {
  targetId: string;
  draft: OutreachDraftSet["whatsapp"];
}) {
  const d = useDeal();
  const contact = d.contacts[targetId];
  return (
    <div className="panel overflow-hidden animate-rise">
      <div className="panel-header !py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-5 w-5 rounded bg-[#25D366] text-ink-900 text-[10px] font-bold flex items-center justify-center">
            W
          </span>
          <span className="text-2xs uppercase tracking-wide text-muted font-medium">
            WhatsApp
          </span>
        </div>
        <Chip tone="neutral">~35 WORDS</Chip>
      </div>
      <div className="px-4 py-3 border-b border-ink-700 text-2xs text-muted">
        {contact?.whatsapp}
      </div>
      <div className="px-4 py-5 bg-ink-900/40">
        <div className="ml-auto max-w-[85%] rounded-lg rounded-br-sm bg-[#075E54] px-3 py-2 text-sm leading-relaxed text-white whitespace-pre-wrap">
          {draft.body}
          <div className="text-[10px] text-white/50 text-right mt-1">
            Not sent
          </div>
        </div>
      </div>
      <ApprovalBar targetId={targetId} channel="whatsapp" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inbox
// ---------------------------------------------------------------------------

function InboxTab({
  target,
  onOpenDealRoom,
}: {
  target: Target;
  onOpenDealRoom: () => void;
}) {
  const d = useDeal();
  const [thread, setThread] = useState<Conversation | null>(d.conversation);
  const [syncing, setSyncing] = useState(!d.conversation);

  useEffect(() => {
    if (thread) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const c = await gmail.getThread(target.id);
      if (cancelled) return;
      if (c) {
        setThread(c);
        d.openThread(c);
        // Message 8 is the RFI fulfilment — it unlocks Layer 5.
        if (c.stage === "rfi_fulfilled") {
          d.unlockDealRoom();
          for (const f of XERO_FILES) d.landFile(f);
        }
      }
      setSyncing(false);
    }, 900);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.id, thread]);

  if (!thread) {
    return (
      <Panel title="Gmail" subtitle="Syncing conversation">
        <div className="flex items-center gap-2 text-sm text-muted py-6">
          <LiveDot />
          {syncing ? "Syncing thread…" : "No thread for this target."}
        </div>
      </Panel>
    );
  }

  const reachedIdx = STAGE_CHIPS.findIndex((s) => s.key === thread.stage);
  const stageIdx = reachedIdx === -1 ? STAGE_CHIPS.length - 1 : reachedIdx;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_300px] gap-5 items-start">
      <Panel bodyClassName="p-0" className="overflow-hidden">
        <div className="panel-header">
          <div className="flex items-center gap-2">
            <span className="h-5 w-5 rounded bg-[#EA4335] text-white text-[10px] font-bold flex items-center justify-center">
              M
            </span>
            <div>
              <div className="text-sm font-medium text-bright">
                Gmail — connected
              </div>
              <div className="text-2xs text-muted">{OPERATOR_EMAIL}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-2xs text-mint">
            <LiveDot />
            Last synced just now
          </div>
        </div>

        <div className="px-5 py-3 border-b border-ink-600 flex flex-wrap items-center gap-1.5">
          {STAGE_CHIPS.map((s, i) => (
            <span key={s.key} className="flex items-center gap-1.5">
              {i > 0 && (
                <span className={i <= stageIdx ? "text-mint" : "text-ink-500"}>
                  ›
                </span>
              )}
              <Chip tone={i <= stageIdx ? "mint" : "neutral"}>{s.label}</Chip>
            </span>
          ))}
        </div>

        <div className="divide-y divide-ink-700/60 max-h-[calc(100vh-300px)] overflow-y-auto">
          {thread.messages.map((m, i) => (
            <MessageRow
              key={i}
              message={m}
              onOpenDealRoom={onOpenDealRoom}
            />
          ))}
        </div>
      </Panel>

      <div className="space-y-4">
        <Panel title="Target context">
          <dl className="space-y-2.5 text-sm">
            {(
              [
                ["Company", target.companyName],
                ["Location", `${target.suburb} ${target.state}`],
                ["Founded", target.estYear ? String(target.estYear) : "—"],
                ["Headcount", target.headcountSignal],
                ["Revenue est.", target.revenueEstimate],
                ["EBITDA est.", target.ebitdaEstimate],
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-muted shrink-0">{k}</dt>
                <dd className="text-bright text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel title="Owner">
          {d.contacts[target.id] && (
            <div className="space-y-1.5 text-sm">
              <div className="text-bright font-medium">
                {d.contacts[target.id].name}
              </div>
              <div className="text-muted text-2xs">
                {d.contacts[target.id].role} ·{" "}
                {d.contacts[target.id].tenureYears} yrs
              </div>
              <div className="pt-2">
                <Chip tone="amber">
                  RIPENESS {d.contacts[target.id].ripenessScore}
                </Chip>
              </div>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

function MessageRow({
  message,
  onOpenDealRoom,
}: {
  message: ConversationMessage;
  onOpenDealRoom: () => void;
}) {
  const outbound = message.direction === "outbound";
  return (
    <article className="px-5 py-4 animate-rise">
      <header className="flex items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`h-6 w-6 rounded-full shrink-0 flex items-center justify-center text-[10px] font-semibold ${
              outbound
                ? "bg-mint-faint text-mint border border-mint/30"
                : "bg-ink-700 text-bright border border-ink-500"
            }`}
          >
            {outbound ? "A" : "GM"}
          </span>
          <span className="text-sm text-bright truncate">{message.from}</span>
          <Chip tone={outbound ? "mint" : "neutral"}>
            {outbound ? "OUT" : "IN"}
          </Chip>
        </div>
        <span className="text-2xs text-muted shrink-0">
          {message.relativeLabel}
        </span>
      </header>
      <div className="pl-8">
        <p className="text-sm leading-relaxed text-bright/85 whitespace-pre-wrap">
          {message.body}
        </p>

        {message.attachmentEvent && (
          <div className="mt-3 rounded-md border border-mint/30 bg-mint-faint p-3">
            <div className="flex items-center gap-2 mb-2">
              <span className="h-5 w-5 rounded bg-[#13B5EA] text-white text-[10px] font-bold flex items-center justify-center">
                X
              </span>
              <span className="text-2xs uppercase tracking-wide text-mint font-semibold">
                Xero share event
              </span>
            </div>
            <p className="text-2xs text-bright/80 mb-2.5">
              Graham Mercer shared 3 files via Xero (read-only).
            </p>
            <button
              className="btn-primary !py-1.5 !px-3 !text-2xs"
              onClick={onOpenDealRoom}
            >
              View in Deal Room →
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
