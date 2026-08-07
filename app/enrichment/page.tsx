"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { HERO_ID, useDeal } from "@/components/DealProvider";
import {
  Chip,
  EmptyState,
  Panel,
  RadialScore,
  SourceChip,
  ThinkingSequence,
  WeightBar,
} from "@/components/ui";
import { ENRICHMENT_STAGES, enrichment } from "@/lib/adapters/enrichment";
import type { Contact, Target } from "@/lib/types";

export default function EnrichmentPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted">Loading…</div>}>
      <EnrichmentInner />
    </Suspense>
  );
}

function EnrichmentInner() {
  const router = useRouter();
  const params = useSearchParams();
  const d = useDeal();

  const targetId = params.get("target") ?? d.selectedTargetId ?? HERO_ID;
  const target = d.targets.find((t) => t.id === targetId);
  const contact = d.contacts[targetId];

  const [running, setRunning] = useState(!contact);

  const finish = useCallback(async () => {
    const c = await enrichment.enrichTarget(targetId);
    if (c) d.setContact(c);
    setRunning(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId]);

  useEffect(() => {
    if (!d.searchRun) router.replace("/mandate");
  }, [d.searchRun, router]);

  if (!target) {
    return (
      <div className="p-6">
        <EmptyState
          title="No target selected"
          body="Pick a company from the target list to enrich its owner record."
          action={
            <button className="btn-primary" onClick={() => router.push("/targets")}>
              Back to targets
            </button>
          }
        />
      </div>
    );
  }

  if (running || !contact) {
    return (
      <div className="p-6">
        <Panel
          title="Owner enrichment"
          subtitle={`${target.companyName} — resolving the person behind the entity`}
        >
          <ThinkingSequence stages={ENRICHMENT_STAGES} onComplete={finish} />
        </Panel>
      </div>
    );
  }

  return <EnrichedView target={target} contact={contact} onOutreach={() => router.push(`/outreach?target=${targetId}`)} />;
}

function EnrichedView({
  target,
  contact,
  onOutreach,
}: {
  target: Target;
  contact: Contact;
  onOutreach: () => void;
}) {
  const channels: [string, string][] = [
    ["Email", contact.email],
    ["Mobile", contact.mobile],
    ["WhatsApp", contact.whatsapp],
  ];

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">
            {target.companyName}
          </h1>
          <p className="text-2xs text-muted mt-0.5">
            {target.suburb} {target.state} {target.postcode} · {target.sectorLane}
          </p>
        </div>
        <div className="flex gap-2">
          {contact.enrichmentSources.map((s) => (
            <SourceChip key={s} label={s.toUpperCase()} live={false} />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.1fr] gap-5">
        {/* Identity */}
        <Panel title="Owner record">
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 rounded-full bg-ink-700 border border-ink-500 flex items-center justify-center text-lg font-semibold text-amber shrink-0">
              {contact.name
                .split(" ")
                .map((n) => n[0])
                .join("")}
            </div>
            <div className="min-w-0">
              <div className="text-base font-semibold text-bright">
                {contact.name}
              </div>
              <div className="text-sm text-muted">{contact.role}</div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                <Chip tone="amber">{contact.tenureYears} YRS TENURE</Chip>
                {contact.gmInPlace && <Chip tone="amber">GM IN PLACE</Chip>}
              </div>
            </div>
          </div>

          <div className="mt-5 pt-5 border-t border-ink-600">
            <div className="label-xs mb-2.5">Socials</div>
            <div className="space-y-2">
              <SocialRow icon="in" label={contact.linkedinUrl} />
              <SocialRow icon="f" label={contact.facebookUrl} />
            </div>
          </div>

          <div className="mt-5 pt-5 border-t border-ink-600">
            <div className="label-xs mb-2.5">Contact channels</div>
            <dl className="space-y-2">
              {channels.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 text-sm">
                  <dt className="text-muted">{k}</dt>
                  <dd className="text-bright tnum">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Panel>

        {/* Signals */}
        <Panel
          title="Buy-side signals"
          subtitle="Acquired proprietary scoring layer"
          action={<RadialScore value={contact.ripenessScore} size={64} label="Ripeness" />}
        >
          <div className="space-y-3">
            {contact.buySideSignals.map((s) => (
              <div
                key={s.signal}
                className="flex items-start justify-between gap-4 pb-3 border-b border-ink-700/60 last:border-0 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="text-sm text-bright">{s.signal}</div>
                  <div className="mt-1">
                    <span className="chip border-ink-500 bg-ink-700 text-muted">
                      {s.source}
                    </span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <WeightBar weight={s.weight} />
                  <div className="text-2xs text-muted mt-1 uppercase tracking-wide">
                    {s.weight}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 pt-4 border-t border-ink-600 flex items-center justify-between gap-4">
            <p className="text-2xs text-muted leading-relaxed max-w-xs">
              Signals are weighted and rolled up into the ripeness score. Nothing
              here is public financial data.
            </p>
            <button className="btn-primary shrink-0" onClick={onOutreach}>
              Generate outreach
            </button>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function SocialRow({ icon, label }: { icon: string; label: string }) {
  return (
    <div className="flex items-center gap-2.5 text-sm">
      <span className="h-6 w-6 rounded bg-ink-700 border border-ink-600 flex items-center justify-center text-2xs font-semibold text-muted shrink-0">
        {icon}
      </span>
      <span className="text-bright/85 truncate">{label}</span>
    </div>
  );
}
