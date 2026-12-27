import type { PlanTier, SystemRole, OrgRole } from "@prisma/client";

export interface SuperAdminKpi {
  totalCompanies: number;
  totalJobSeekers: number;
  totalActiveJobs: number;
  totalTokensUsed: number;
  estimatedIdrCost: number;
  totalRevenueIdr: number;
  revenueThisMonthIdr: number;
  payingOrgsCount: number;
}

/** Lean Canvas key metrics. Rates are 0–1; null when there is no data yet. */
export interface BusinessMetrics {
  interviewsStarted: number;
  interviewsCompleted: number;
  completionRate: number | null;
  aiCostPerCandidateIdr: number | null;
  /** Human shortlist/reject decisions on evaluated candidates. */
  decisionsCount: number;
  /** Share of those decisions that match the AI recommendation. */
  shortlistAcceptanceRate: number | null;
  customersPaidThisMonth: number;
  blendedArpuThisMonthIdr: number | null;
}

export interface CompanyItem {
  id: string;
  name: string;
  slug: string;
  planTier: PlanTier;
  applicantQuota: number;
  applicantsUsed: number;
  isVerified: boolean;
  isSuspended: boolean;
  currentPeriodEnd: Date | null;
  cultureDescription: string | null;
  jobCount: number;
  memberCount: number;
  createdAt: Date;
}

export interface UserItem {
  id: string;
  name: string;
  email: string;
  systemRole: SystemRole;
  isActive: boolean;
  emailVerified: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  organizations: Array<{
    name: string;
    orgRole: OrgRole;
  }>;
  hasCandidateProfile: boolean;
  skills: string[];
}

export interface SuperAdminDashboardData {
  kpis: SuperAdminKpi;
  businessMetrics: BusinessMetrics;
  companies: CompanyItem[];
  users: UserItem[];
}
