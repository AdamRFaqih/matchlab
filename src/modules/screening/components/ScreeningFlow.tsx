"use client";

import { useState, useEffect } from "react";
import { CandidateRegistrationForm } from "./CandidateRegistrationForm";
import { ScreeningChatRoom } from "./ScreeningChatRoom";
import type { InterviewSessionData } from "../types";

interface ScreeningFlowProps {
  job: {
    title: string;
    slug: string;
    organization: { name: string };
    maxTurns: number;
    generatedSpec: {
      roleSummary?: string;
      domainWeight?: number;
      implicitWeight?: number;
    };
  };
  initialCandidateProfile?: {
    fullName?: string;
    email?: string;
    cvSummaryText?: string;
    portfolioUrl?: string;
  };
  /** Session already stored in the database for this seeker and job (source of truth). */
  initialSession?: InterviewSessionData | null;
}

export function ScreeningFlow({ job, initialCandidateProfile, initialSession }: ScreeningFlowProps) {
  const [session, setSession] = useState<InterviewSessionData | null>(initialSession ?? null);

  const storageKey = `matchlab_session_${job.slug}`;

  useEffect(() => {
    // The database (passed in as `initialSession`) is the source of truth, so the interview
    // can be resumed on any device. Drop any local cache from older versions / other accounts.
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Ignore localStorage errors
    }
  }, [storageKey]);

  const handleRegistered = (newSession: InterviewSessionData) => {
    setSession(newSession);
  };

  if (!session) {
    return (
      <CandidateRegistrationForm
        job={job}
        initialCandidateProfile={initialCandidateProfile}
        onRegistered={handleRegistered}
      />
    );
  }

  return <ScreeningChatRoom initialSession={session} />;
}
