import type { Metadata } from "next";
import Link from "next/link";
import { Search, ExternalLink, Mail, Users } from "lucide-react";
import { requireOrgMember } from "@/lib/auth/guards";
import { searchTalentPool } from "@/modules/talent-pool/service";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatDate } from "@/lib/format-date";

export const metadata: Metadata = {
  title: "Talent Pool",
  description: "Cari kandidat yang bersedia dihubungi untuk peluang lain.",
};

export const dynamic = "force-dynamic";

function buildHref(params: { q?: string; skill?: string; page?: number }) {
  const sp = new URLSearchParams();
  if (params.q) sp.set("q", params.q);
  if (params.skill) sp.set("skill", params.skill);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  const qs = sp.toString();
  return `/dashboard/talent-pool${qs ? `?${qs}` : ""}`;
}

export default async function TalentPoolPage(props: {
  searchParams: Promise<{ q?: string; skill?: string; page?: string }>;
}) {
  const ctx = await requireOrgMember();
  const sp = await props.searchParams;
  const q = sp.q?.trim() || undefined;
  const skill = sp.skill?.trim() || undefined;
  const parsedPage = parseInt(sp.page || "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const result = await searchTalentPool(ctx.organizationId, { q, skill, page });

  if (!result) {
    return (
      <div className="max-w-2xl space-y-4">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Users className="w-6 h-6 text-primary" /> Talent Pool
        </h1>
        <Card className="p-6 text-sm space-y-3">
          <p className="font-semibold">Talent Pool hanya tersedia untuk organisasi terverifikasi.</p>
          <p className="text-muted-foreground text-xs leading-relaxed">
            Kandidat mengizinkan profil mereka dilihat oleh organisasi yang sudah terverifikasi.
            Organisasi otomatis terverifikasi saat berlangganan SME Pro, atau dapat diverifikasi
            oleh admin platform.
          </p>
          {ctx.isOrgAdmin && (
            <Link href="/dashboard/billing?plan=SME_PRO" className={buttonVariants({ size: "sm" })}>
              Lihat Paket SME Pro
            </Link>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Users className="w-6 h-6 text-primary" /> Talent Pool
        </h1>
        <p className="text-sm text-muted-foreground">
          Kandidat yang mengaktifkan visibilitas Talent Pool di profil mereka dan bersedia dihubungi
          untuk peluang lain. Hubungi kandidat secara langsung atau bagikan link lowongan Anda.
        </p>
      </div>

      <form method="get" className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={q}
            placeholder="Cari nama, ringkasan pengalaman, atau skill..."
            className="pl-9"
          />
        </div>
        {skill && <input type="hidden" name="skill" value={skill} />}
        <Button type="submit">Cari</Button>
      </form>

      {result.topSkills.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">Filter skill:</span>
          <Link
            href={buildHref({ q })}
            className={`px-2.5 py-1 rounded-full border ${!skill ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
          >
            Semua
          </Link>
          {result.topSkills.map((s) => (
            <Link
              key={s}
              href={buildHref({ q, skill: s })}
              className={`px-2.5 py-1 rounded-full border ${
                skill?.toLowerCase() === s.toLowerCase()
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted"
              }`}
            >
              {s}
            </Link>
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        {result.total} kandidat ditemukan
        {skill ? ` dengan skill "${skill}"` : ""}
        {q ? ` untuk "${q}"` : ""}.
      </p>

      {result.candidates.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground text-sm">
          Belum ada kandidat yang cocok dengan pencarian ini.
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {result.candidates.map((c) => (
            <Card key={c.id} className="flex flex-col">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold">{c.name}</div>
                    <a
                      href={`mailto:${c.email}`}
                      className="text-xs text-primary hover:underline inline-flex items-center gap-1"
                    >
                      <Mail className="w-3 h-3" /> {c.email}
                    </a>
                  </div>
                  <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                    Diperbarui {formatDate(c.updatedAt)}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs flex-1">
                <p className="text-muted-foreground line-clamp-4 whitespace-pre-wrap">
                  {c.cvSummaryText}
                </p>
                {c.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {c.skills.map((s) => (
                      <Badge key={s} variant="secondary" className="text-[10px]">
                        {s}
                      </Badge>
                    ))}
                  </div>
                )}
                {c.applicationsToOrg.length > 0 && (
                  <div className="text-[11px] text-muted-foreground border-t pt-2">
                    Sudah melamar di organisasi Anda:{" "}
                    {c.applicationsToOrg.map((a) => `${a.jobTitle} (${a.status})`).join(", ")}
                  </div>
                )}
                {c.portfolioUrl && (
                  <a
                    href={c.portfolioUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center text-primary hover:underline"
                  >
                    <ExternalLink className="w-3 h-3 mr-1" /> Portofolio / GitHub
                  </a>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {result.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">
            Halaman {result.page} dari {result.totalPages}
          </span>
          <div className="flex gap-2">
            {result.page > 1 && (
              <Link
                href={buildHref({ q, skill, page: result.page - 1 })}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Sebelumnya
              </Link>
            )}
            {result.page < result.totalPages && (
              <Link
                href={buildHref({ q, skill, page: result.page + 1 })}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Berikutnya
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
