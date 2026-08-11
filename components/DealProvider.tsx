"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  BuyerAssessment,
  Channel,
  Contact,
  Conversation,
  DataRoomFile,
  FinanceModel,
  MandateQuery,
  NormalisationCase,
  OutreachDraftSet,
  Target,
} from "@/lib/types";

export const HERO_ID = "tgt-001";

export type LayerId =
  | "mandate"
  | "targets"
  | "enrichment"
  | "outreach"
  | "deal-room"
  | "buyer-assessment";

export type LayerState = "locked" | "active" | "done";

interface DealState {
  mandate: MandateQuery | null;
  mandateConfirmation: string | null;
  mandateSource: "live" | "fallback" | null;

  searchRun: boolean;
  targets: Target[];

  contacts: Record<string, Contact>;
  drafts: Record<string, OutreachDraftSet>;
  approvals: Record<string, boolean>;

  threadOpened: boolean;
  conversation: Conversation | null;

  dealRoomUnlocked: boolean;
  landedFiles: DataRoomFile[];
  financeModel: FinanceModel | null;
  creditNotes: string[] | null;
  creditNotesSource: "live" | "fallback" | null;
  activeCase: NormalisationCase;

  selectedTargetId: string | null;

  // Layer 6
  buyerAssessment: BuyerAssessment | null;
  selectedBuyerId: string | null;
  submissionPackaged: boolean;
}

interface DealActions {
  setMandate: (q: MandateQuery, confirmation: string, source: "live" | "fallback") => void;
  patchMandate: (patch: Partial<MandateQuery>) => void;
  setTargets: (t: Target[]) => void;
  selectTarget: (id: string | null) => void;
  setContact: (c: Contact) => void;
  setDrafts: (targetId: string, d: OutreachDraftSet) => void;
  approve: (targetId: string, channel: Channel) => void;
  openThread: (c: Conversation) => void;
  unlockDealRoom: () => void;
  landFile: (f: DataRoomFile) => void;
  setFinanceModel: (m: FinanceModel) => void;
  setCreditNotes: (n: string[], source: "live" | "fallback") => void;
  setActiveCase: (c: NormalisationCase) => void;
  setBuyerAssessment: (a: BuyerAssessment) => void;
  selectBuyer: (id: string | null) => void;
  markPackaged: () => void;
  reset: () => void;
}

const initialState: DealState = {
  mandate: null,
  mandateConfirmation: null,
  mandateSource: null,
  searchRun: false,
  targets: [],
  contacts: {},
  drafts: {},
  approvals: {},
  threadOpened: false,
  conversation: null,
  dealRoomUnlocked: false,
  landedFiles: [],
  financeModel: null,
  creditNotes: null,
  creditNotesSource: null,
  activeCase: "mid",
  selectedTargetId: null,
  buyerAssessment: null,
  selectedBuyerId: null,
  submissionPackaged: false,
};

const DealContext = createContext<(DealState & DealActions) | null>(null);

export function DealProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DealState>(initialState);

  const setMandate = useCallback(
    (q: MandateQuery, confirmation: string, source: "live" | "fallback") =>
      setState((s) => ({
        ...s,
        mandate: q,
        mandateConfirmation: confirmation,
        mandateSource: source,
      })),
    [],
  );

  const patchMandate = useCallback(
    (patch: Partial<MandateQuery>) =>
      setState((s) =>
        s.mandate ? { ...s, mandate: { ...s.mandate, ...patch } } : s,
      ),
    [],
  );

  const setTargets = useCallback(
    (t: Target[]) => setState((s) => ({ ...s, targets: t, searchRun: true })),
    [],
  );

  const selectTarget = useCallback(
    (id: string | null) => setState((s) => ({ ...s, selectedTargetId: id })),
    [],
  );

  const setContact = useCallback(
    (c: Contact) =>
      setState((s) => ({ ...s, contacts: { ...s.contacts, [c.targetId]: c } })),
    [],
  );

  const setDrafts = useCallback(
    (targetId: string, d: OutreachDraftSet) =>
      setState((s) => ({ ...s, drafts: { ...s.drafts, [targetId]: d } })),
    [],
  );

  const approve = useCallback(
    (targetId: string, channel: Channel) =>
      setState((s) => ({
        ...s,
        approvals: { ...s.approvals, [`${targetId}:${channel}`]: true },
      })),
    [],
  );

  const openThread = useCallback(
    (c: Conversation) =>
      setState((s) => ({ ...s, conversation: c, threadOpened: true })),
    [],
  );

  const unlockDealRoom = useCallback(
    () => setState((s) => ({ ...s, dealRoomUnlocked: true })),
    [],
  );

  const landFile = useCallback(
    (f: DataRoomFile) =>
      setState((s) =>
        s.landedFiles.some((x) => x.name === f.name)
          ? s
          : { ...s, landedFiles: [...s.landedFiles, f] },
      ),
    [],
  );

  const setFinanceModel = useCallback(
    (m: FinanceModel) => setState((s) => ({ ...s, financeModel: m })),
    [],
  );

  const setCreditNotes = useCallback(
    (n: string[], source: "live" | "fallback") =>
      setState((s) => ({ ...s, creditNotes: n, creditNotesSource: source })),
    [],
  );

  const setActiveCase = useCallback(
    (c: NormalisationCase) => setState((s) => ({ ...s, activeCase: c })),
    [],
  );

  const setBuyerAssessment = useCallback(
    (a: BuyerAssessment) =>
      setState((s) => ({
        ...s,
        buyerAssessment: a,
        selectedBuyerId: a.buyer.id,
      })),
    [],
  );

  const selectBuyer = useCallback(
    (id: string | null) => setState((s) => ({ ...s, selectedBuyerId: id })),
    [],
  );

  const markPackaged = useCallback(
    () => setState((s) => ({ ...s, submissionPackaged: true })),
    [],
  );

  const reset = useCallback(() => setState(initialState), []);

  const value = useMemo(
    () => ({
      ...state,
      setMandate,
      patchMandate,
      setTargets,
      selectTarget,
      setContact,
      setDrafts,
      approve,
      openThread,
      unlockDealRoom,
      landFile,
      setFinanceModel,
      setCreditNotes,
      setActiveCase,
      setBuyerAssessment,
      selectBuyer,
      markPackaged,
      reset,
    }),
    [
      state,
      setMandate,
      patchMandate,
      setTargets,
      selectTarget,
      setContact,
      setDrafts,
      approve,
      openThread,
      unlockDealRoom,
      landFile,
      setFinanceModel,
      setCreditNotes,
      setActiveCase,
      setBuyerAssessment,
      selectBuyer,
      markPackaged,
      reset,
    ],
  );

  return <DealContext.Provider value={value}>{children}</DealContext.Provider>;
}

export function useDeal() {
  const ctx = useContext(DealContext);
  if (!ctx) throw new Error("useDeal must be used inside DealProvider");
  return ctx;
}

/** Sidebar completion states derive from the demo's progress, not from routing. */
export function useLayerStates(): Record<LayerId, LayerState> {
  const d = useDeal();
  const heroEnriched = Boolean(d.contacts[HERO_ID]);
  const anyApproved = Object.values(d.approvals).some(Boolean);

  return {
    mandate: d.mandate ? "done" : "active",
    targets: d.searchRun ? "done" : d.mandate ? "active" : "locked",
    enrichment: heroEnriched ? "done" : d.searchRun ? "active" : "locked",
    outreach: d.threadOpened
      ? "done"
      : heroEnriched || anyApproved
        ? "active"
        : "locked",
    "deal-room": d.financeModel
      ? "done"
      : d.dealRoomUnlocked
        ? "active"
        : "locked",
    // The buyer can only be assessed against a modelled deal — the equity
    // requirement doesn't exist until the finance agent has run.
    "buyer-assessment": d.submissionPackaged
      ? "done"
      : d.financeModel
        ? "active"
        : "locked",
  };
}

/** The hero deal's status pill in the top bar. */
export function useHeroStatus(): string {
  const d = useDeal();
  if (d.submissionPackaged) return "SUBMISSION PACKAGED";
  if (d.buyerAssessment) return "BUYER ASSESSED";
  if (d.financeModel) return "MODELLED";
  if (d.dealRoomUnlocked) return "RFI FULFILLED";
  if (d.threadOpened) return "WARM";
  if (Object.values(d.approvals).some(Boolean)) return "OUTREACH QUEUED";
  if (d.contacts[HERO_ID]) return "ENRICHED";
  if (d.searchRun) return "IDENTIFIED";
  return "NO DEAL";
}
