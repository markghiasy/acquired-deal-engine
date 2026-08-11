"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useDeal,
  useHeroStatus,
  useLayerStates,
  type LayerId,
} from "./DealProvider";

const LAYERS: { id: LayerId; n: number; label: string; blurb: string }[] = [
  { id: "mandate", n: 1, label: "Mandate", blurb: "Define the thesis" },
  { id: "targets", n: 2, label: "Targets", blurb: "Ranked pipeline" },
  { id: "enrichment", n: 3, label: "Enrichment", blurb: "Owner + ripeness" },
  { id: "outreach", n: 4, label: "Outreach", blurb: "AI SDR + inbox" },
  { id: "deal-room", n: 5, label: "Deal Room", blurb: "Data room + model" },
  {
    id: "buyer-assessment",
    n: 6,
    label: "Buyer Assessment",
    blurb: "Ability to close",
  },
];

function Wordmark() {
  return (
    <div className="px-5 py-5 border-b border-ink-600">
      <div className="flex items-center gap-2">
        <span className="text-base font-semibold tracking-tight text-bright">
          Acquired
        </span>
        <span className="chip border-amber/40 bg-amber-faint text-amber">
          PROTOTYPE
        </span>
      </div>
      <div className="text-2xs text-muted mt-1 tracking-wide">
        AI Deal Engine
      </div>
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const states = useLayerStates();

  return (
    <nav className="w-60 shrink-0 border-r border-ink-600 bg-ink-850 flex flex-col">
      <Wordmark />
      <div className="flex-1 py-4">
        <div className="label-xs px-5 pb-3">Pipeline</div>
        <ul className="relative">
          {LAYERS.map((layer, i) => {
            const state = states[layer.id];
            const active = pathname === `/${layer.id}`;
            const locked = state === "locked";
            const isLast = i === LAYERS.length - 1;

            const dot =
              state === "done"
                ? "bg-mint border-mint"
                : state === "active"
                  ? "bg-amber border-amber"
                  : "bg-ink-800 border-ink-500";

            const body = (
              <div
                className={`flex gap-3 px-5 py-2.5 transition-colors ${
                  active ? "bg-ink-700" : locked ? "" : "hover:bg-ink-800"
                } ${active ? "border-l-2 border-l-mint -ml-0.5 pl-[18px]" : ""}`}
              >
                <div className="relative flex flex-col items-center pt-0.5">
                  <span
                    className={`h-2.5 w-2.5 rounded-full border-2 shrink-0 z-10 ${dot}`}
                  />
                  {!isLast && (
                    <span
                      className={`w-px flex-1 mt-1 ${
                        state === "done" ? "bg-mint/40" : "bg-ink-600"
                      }`}
                      style={{ minHeight: 22 }}
                    />
                  )}
                </div>
                <div className="min-w-0 -mt-0.5">
                  <div
                    className={`text-sm font-medium ${
                      locked ? "text-muted/50" : "text-bright"
                    }`}
                  >
                    <span className="tnum text-muted mr-1.5">{layer.n}</span>
                    {layer.label}
                  </div>
                  <div className="text-2xs text-muted/80 mt-0.5">
                    {locked ? "Locked" : layer.blurb}
                  </div>
                </div>
              </div>
            );

            return (
              <li key={layer.id}>
                {locked ? (
                  <div className="cursor-not-allowed">{body}</div>
                ) : (
                  <Link href={`/${layer.id}`}>{body}</Link>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="px-5 py-4 border-t border-ink-600 text-2xs text-muted leading-relaxed">
        Humans only at the gates.
      </div>
    </nav>
  );
}

export function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { reset } = useDeal();
  const status = useHeroStatus();

  const current = LAYERS.find((l) => pathname === `/${l.id}`);
  const idx = current ? LAYERS.indexOf(current) : -1;

  const statusTone =
    status === "MODELLED" || status === "SUBMISSION PACKAGED"
      ? "mint"
      : status === "NO DEAL"
        ? "neutral"
        : "amber";

  return (
    <header className="h-14 shrink-0 border-b border-ink-600 bg-ink-850 flex items-center justify-between px-6 gap-4">
      <div className="flex items-center gap-2 text-2xs min-w-0">
        {LAYERS.map((l, i) => (
          <span key={l.id} className="flex items-center gap-2 shrink-0">
            {i > 0 && <span className="text-ink-500">›</span>}
            <span
              className={
                i === idx
                  ? "text-bright font-medium"
                  : i < idx
                    ? "text-muted"
                    : "text-muted/40"
              }
            >
              {l.label}
            </span>
          </span>
        ))}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <span className="label-xs">Meridian Door Systems</span>
          <span
            className={`chip ${
              statusTone === "mint"
                ? "border-mint/35 bg-mint-faint text-mint"
                : statusTone === "amber"
                  ? "border-amber/35 bg-amber-faint text-amber"
                  : "border-ink-500 bg-ink-700 text-muted"
            }`}
          >
            {status}
          </span>
        </div>
        <button
          className="btn-ghost !px-3 !py-1.5 !text-2xs"
          onClick={() => {
            reset();
            router.push("/mandate");
          }}
        >
          Demo reset
        </button>
      </div>
    </header>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar />
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
