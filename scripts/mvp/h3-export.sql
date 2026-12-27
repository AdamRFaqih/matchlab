-- MatchLab uji MVP — ekspor data H3 (akurasi peringkat AI).
-- Dijalankan lewat scripts/mvp/h3-export.sh; variabel psql: since (tanggal mulai uji), seed (pengacak label),
-- jobs (opsional: slug lowongan dipisah koma; kosong = semua lowongan sejak `since`).
-- Hasil: satu objek JSON berisi
--   jobs      : transkrip buta per lowongan (tanpa nama, tanpa skor, urutan diacak, label A, B, C, ...)
--   key       : kunci label -> peringkat & skor AI (simpan hanya untuk tim)
--   decisions : keputusan Shortlist/Reject rekruter vs rekomendasi AI (opsi 1)
WITH apps AS (
  SELECT a.id AS app_id, a."jobId" AS job_id, a.status::text AS status, e."matchScore" AS score,
         j.title AS job_title, o.name AS org_name, u.name AS cand_name,
         cp."cvSummaryText" AS cv, s.messages AS msgs
  FROM "JobApplication" a
  JOIN "Evaluation" e        ON e."applicationId" = a.id
  JOIN "InterviewSession" s  ON s."applicationId" = a.id
  JOIN "JobRequisition" j    ON j.id = a."jobId"
  JOIN "Organization" o      ON o.id = j."organizationId"
  JOIN "CandidateProfile" cp ON cp.id = a."candidateProfileId"
  JOIN "User" u              ON u.id = cp."userId"
  WHERE j."createdAt" >= (:'since')::timestamptz
    AND (:'jobs' = '' OR EXISTS (SELECT 1 FROM unnest(string_to_array(:'jobs', ',')) AS f(slug) WHERE trim(f.slug) = j.slug))
),
ranked AS (
  SELECT apps.*,
         row_number() OVER (PARTITION BY job_id ORDER BY score DESC, app_id) AS ai_rank,
         count(*)     OVER (PARTITION BY job_id) AS n_job,
         chr(64 + (row_number() OVER (PARTITION BY job_id ORDER BY md5(app_id || :'seed')))::int) AS label,
         'J' || dense_rank() OVER (ORDER BY org_name, job_title, job_id) AS job_key
  FROM apps
),
anon AS (
  SELECT r.*,
         -- Ganti nama lengkap dan nama depan (>= 3 huruf) kandidat dengan labelnya.
         (SELECT string_agg(
                   CASE WHEN m.elem->>'role' = 'assistant' THEN 'Pewawancara: ' ELSE 'Kandidat: ' END
                   || CASE WHEN length(split_part(r.cand_name, ' ', 1)) >= 3
                        THEN replace(replace(m.elem->>'content', r.cand_name, 'Kandidat ' || r.label),
                                     split_part(r.cand_name, ' ', 1), 'Kandidat ' || r.label)
                        ELSE replace(m.elem->>'content', r.cand_name, 'Kandidat ' || r.label) END,
                   E'\n\n' ORDER BY m.ord)
            FROM jsonb_array_elements(r.msgs::jsonb) WITH ORDINALITY AS m(elem, ord)) AS transcript,
         CASE WHEN length(split_part(r.cand_name, ' ', 1)) >= 3
              THEN replace(replace(r.cv, r.cand_name, 'Kandidat ' || r.label),
                           split_part(r.cand_name, ' ', 1), 'Kandidat ' || r.label)
              ELSE replace(r.cv, r.cand_name, 'Kandidat ' || r.label) END AS cv_anon
  FROM ranked r
)
SELECT json_build_object(
  'generatedAt', now(),
  'since', :'since',
  'jobs', COALESCE((
    SELECT json_agg(job ORDER BY (substr(job->>'jobKey', 2))::int)
    FROM (
      SELECT json_build_object(
               'jobKey', job_key, 'title', job_title, 'org', org_name, 'n', count(*),
               'candidates', json_agg(json_build_object('label', label, 'cv', cv_anon, 'transcript', transcript)
                                      ORDER BY label)) AS job
      FROM anon GROUP BY job_key, job_title, org_name
    ) j), '[]'::json),
  'key', COALESCE((
    SELECT json_agg(json_build_object('jobKey', job_key, 'label', label, 'aiRank', ai_rank, 'score', score,
                                      'status', status, 'applicationId', app_id)
                    ORDER BY (substr(job_key, 2))::int, ai_rank)
    FROM anon), '[]'::json),
  'decisions', COALESCE((
    SELECT json_agg(json_build_object('jobKey', job_key, 'org', org_name, 'job', job_title, 'label', label,
                                      'aiRank', ai_rank, 'nJob', n_job, 'score', score, 'status', status,
                                      'aiRecommends', score >= 60,
                                      'decided', status IN ('SHORTLISTED', 'REJECTED'),
                                      'agree', CASE WHEN status IN ('SHORTLISTED', 'REJECTED')
                                                    THEN (score >= 60) = (status = 'SHORTLISTED') END)
                    ORDER BY (substr(job_key, 2))::int, ai_rank)
    FROM anon), '[]'::json)
);
