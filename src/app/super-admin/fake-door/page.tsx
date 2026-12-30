import type { Metadata } from "next";
import { DoorOpen } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { AuditAction } from "@/lib/audit";
import { formatIdr } from "@/lib/billing/plans";
import { fakeDoorExcludedOrgIds, isBillingFakeDoorEnabled } from "@/lib/billing/fakedoor";
import { FAKE_DOOR_IDS, FAKE_DOOR_LABELS, isFakeDoorId } from "@/modules/billing/fakedoor";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/format-date";

export const metadata: Metadata = {
  title: "Fake door — minat paket berbayar",
  description: "Hasil uji fake door pada tombol pembelian paket (H8/H10).",
};

const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)}%` : "–");

export default async function FakeDoorPage(props: { searchParams: Promise<{ since?: string }> }) {
  await requireSuperAdmin();
  const { since: sinceParam } = await props.searchParams;
  const sinceDate = sinceParam && /^\d{4}-\d{2}-\d{2}$/.test(sinceParam) ? new Date(`${sinceParam}T00:00:00Z`) : null;
  const excluded = fakeDoorExcludedOrgIds();

  const where: Prisma.AuditLogWhereInput = {
    action: { in: [AuditAction.FAKEDOOR_VIEW, AuditAction.FAKEDOOR_CLICK, AuditAction.FAKEDOOR_NOTIFY] },
    organizationId: excluded.length ? { notIn: excluded } : { not: null },
    // Super Admin accounts (the MatchLab team) never count.
    NOT: { actor: { systemRole: "SUPER_ADMIN" } },
    ...(sinceDate ? { createdAt: { gte: sinceDate } } : {}),
  };

  const events = await db.auditLog.findMany({
    where,
    select: {
      action: true,
      targetId: true,
      organizationId: true,
      actorEmail: true,
      metadata: true,
      createdAt: true,
      organization: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 5000,
  });

  const viewedOrgs = new Set<string>();
  const clickedOrgs = new Set<string>();
  const perDoor = new Map<string, { clicks: number; orgs: Set<string>; notifyOrgs: Set<string> }>(
    FAKE_DOOR_IDS.map((d) => [d, { clicks: 0, orgs: new Set(), notifyOrgs: new Set() }])
  );
  const interested: typeof events = [];

  for (const e of events) {
    const org = e.organizationId!;
    if (e.action === AuditAction.FAKEDOOR_VIEW) {
      viewedOrgs.add(org);
      continue;
    }
    if (!isFakeDoorId(e.targetId)) continue;
    const row = perDoor.get(e.targetId)!;
    if (e.action === AuditAction.FAKEDOOR_CLICK) {
      row.clicks += 1;
      row.orgs.add(org);
      clickedOrgs.add(org);
    } else {
      row.notifyOrgs.add(org);
      interested.push(e);
    }
  }
  // A click without a logged view (e.g. events before a date filter) still means the page was seen.
  clickedOrgs.forEach((o) => viewedOrgs.add(o));

  return (
    <div className="space-y-6">
      <div className="border-b pb-4">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <DoorOpen className="w-6 h-6 text-purple-600" />
          Fake door — minat paket berbayar
        </h1>
        <p className="text-xs text-muted-foreground mt-1">
          Status:{" "}
          {isBillingFakeDoorEnabled() ? (
            <Badge variant="default" className="text-[10px]">Aktif</Badge>
          ) : (
            <Badge variant="secondary" className="text-[10px]">Nonaktif (Midtrans terpasang atau FAKE_DOOR_BILLING=off)</Badge>
          )}{" "}
          · Akun Super Admin{excluded.length ? ` dan ${excluded.length} organisasi di FAKE_DOOR_EXCLUDE_ORG_IDS` : ""} tidak dihitung
          {sinceDate ? ` · sejak ${sinceParam}` : " · semua waktu (tambahkan ?since=YYYY-MM-DD untuk memfilter)"}.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="rounded-2xl">
          <CardHeader>
            <CardDescription className="text-xs">Organisasi yang membuka halaman paket</CardDescription>
            <CardTitle className="text-2xl">{viewedOrgs.size}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="rounded-2xl">
          <CardHeader>
            <CardDescription className="text-xs">Organisasi yang mengklik tombol beli (pintu mana pun)</CardDescription>
            <CardTitle className="text-2xl">
              {clickedOrgs.size} <span className="text-sm font-medium text-muted-foreground">({pct(clickedOrgs.size, viewedOrgs.size)})</span>
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="rounded-2xl">
          <CardHeader>
            <CardDescription className="text-xs">Organisasi yang minta dikabari</CardDescription>
            <CardTitle className="text-2xl">
              {new Set(interested.map((e) => e.organizationId)).size}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base">Per pintu</CardTitle>
          <CardDescription className="text-xs">
            Laporkan sebagai jumlah, bukan persen, bila n kecil (mis. &quot;2 dari 5 organisasi&quot;).
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b bg-muted/30 font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="py-3 px-4">Pintu</th>
                  <th className="py-3 px-4">Org klik</th>
                  <th className="py-3 px-4">Org klik / org lihat</th>
                  <th className="py-3 px-4">Total klik</th>
                  <th className="py-3 px-4">Org minta dikabari</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {FAKE_DOOR_IDS.map((d) => {
                  const r = perDoor.get(d)!;
                  return (
                    <tr key={d}>
                      <td className="py-3 px-4 font-medium">{FAKE_DOOR_LABELS[d]}</td>
                      <td className="py-3 px-4">{r.orgs.size}</td>
                      <td className="py-3 px-4">{r.orgs.size} / {viewedOrgs.size} ({pct(r.orgs.size, viewedOrgs.size)})</td>
                      <td className="py-3 px-4">{r.clicks}</td>
                      <td className="py-3 px-4">{r.notifyOrgs.size}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base">Minta dikabari ({interested.length})</CardTitle>
          <CardDescription className="text-xs">Untuk ditindaklanjuti saat pembayaran dibuka.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b bg-muted/30 font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Organisasi</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Pintu</th>
                  <th className="py-3 px-4">Harga</th>
                  <th className="py-3 px-4">Paket saat itu</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {interested.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-muted-foreground">Belum ada.</td>
                  </tr>
                ) : (
                  interested.map((e, i) => {
                    const m = (e.metadata ?? {}) as { price?: number; currentPlan?: string };
                    return (
                      <tr key={i}>
                        <td className="py-3 px-4">{formatDateTime(e.createdAt)}</td>
                        <td className="py-3 px-4">{e.organization?.name ?? "–"}</td>
                        <td className="py-3 px-4">{e.actorEmail ?? "–"}</td>
                        <td className="py-3 px-4">{isFakeDoorId(e.targetId) ? FAKE_DOOR_LABELS[e.targetId] : e.targetId}</td>
                        <td className="py-3 px-4">{typeof m.price === "number" ? formatIdr(m.price) : "–"}</td>
                        <td className="py-3 px-4">{m.currentPlan ?? "–"}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
