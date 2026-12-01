"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { AdminSeedPanel, type ChildSeedInfo } from "./AdminSeedPanel";
import { AdminSubscriptionPanel } from "./AdminSubscriptionPanel";
import { INACTIVE_DAYS, lastActiveText } from "@/lib/admin-activity";

export interface FamilyRowData {
  userId: string;
  label: string;
  email: string;
  childCount: number;
  featherPop: number;
  words: number;
  eggs: number;
  member: boolean;
  status: string;
  children: ChildSeedInfo[];
  /** Whole days since last sign-in / play (computed on the server), null if never. */
  idleDays: number | null;
  /** Has a real Stripe subscription (not owner/comp access). */
  paying: boolean;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd?: number;
}


export function AdminFamilyRow({ family }: { family: FamilyRowData }) {
  const [expanded, setExpanded] = useState(false);
  const idle = family.idleDays;
  const inactivePaying =
    family.paying && !family.cancelAtPeriodEnd && (idle === null || idle >= INACTIVE_DAYS);

  return (
    <div className="admin-family-item">
      <div className="admin-families-row">
        <span className="admin-families-name">
          <strong>{family.label}</strong>
          <small>{family.email}</small>
          <small>
            Active {lastActiveText(idle)}
            {inactivePaying ? (
              <em className="admin-badge is-idle" title={`Paying but inactive ${INACTIVE_DAYS}+ days`}>💤 inactive</em>
            ) : null}
          </small>
        </span>
        <span>{family.childCount}</span>
        <span>{family.featherPop.toLocaleString()}</span>
        <span>{family.words.toLocaleString()}</span>
        <span>{family.eggs}</span>
        <span>
          <em className={`admin-badge ${family.member ? "is-member" : ""}`}>
            {family.member ? (family.cancelAtPeriodEnd ? "cancelling" : family.status) : "free"}
          </em>
        </span>
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="btn btn-ghost btn-sm"
          aria-label={expanded ? "Close details" : "Open details"}
        >
          {expanded ? (
            <ChevronUp aria-hidden className="h-4 w-4" />
          ) : (
            <ChevronDown aria-hidden className="h-4 w-4" />
          )}
        </button>
      </div>
      {expanded && family.paying ? (
        <AdminSubscriptionPanel
          userId={family.userId}
          name={family.label}
          email={family.email}
          status={family.status}
          lastActiveLabel={lastActiveText(idle)}
          cancelAtPeriodEnd={family.cancelAtPeriodEnd}
          currentPeriodEnd={family.currentPeriodEnd}
        />
      ) : null}
      {expanded && (
        <AdminSeedPanel userId={family.userId} children={family.children} />
      )}
    </div>
  );
}
