import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AppShell from "@/components/AppShell";
import UploadZone from "@/components/admin/UploadZone";
import ProcessingStatus, { Step } from "@/components/admin/ProcessingStatus";
import UploadSummary from "@/components/admin/UploadSummary";
import UploadHistory from "@/components/admin/UploadHistory";
import DatabaseSummary from "@/components/admin/DatabaseSummary";

import BookingsDashboard from "@/components/admin/BookingsDashboard";
import ProgressionInsights from "@/components/admin/ProgressionInsights";
import AlmostThere from "@/components/admin/AlmostThere";
import MonthlyEmails from "@/components/admin/MonthlyEmails";
import StaffJourneySearch from "@/components/admin/StaffJourneySearch";
import PendingEvidencePanel from "@/components/admin/PendingEvidencePanel";
import CompletionReviews from "@/components/admin/CompletionReviews";
import AddBookingForm from "@/components/admin/AddBookingForm";
import ImmersiveRequests from "@/components/admin/ImmersiveRequests";
import ManualImmersiveAttendance from "@/components/admin/ManualImmersiveAttendance";
import ReflectionsPanel from "@/components/admin/ReflectionsPanel";
import MarkSessionsComplete from "@/components/admin/MarkSessionsComplete";
import TrainingSessions from "@/components/admin/TrainingSessions";
import BulkAttendanceUpload from "@/components/admin/BulkAttendanceUpload";
import KnowledgeCheckUpload from "@/components/admin/KnowledgeCheckUpload";
import LeaderSignOff from "@/components/admin/LeaderSignOff";
import AttendanceUploadHistory from "@/components/admin/AttendanceUploadHistory";
import { usePageTitle } from "@/lib/usePageTitle";
import {
  HEADER_MISMATCH_MESSAGE,
  applyCleaningRules,
  parseCsv,
  validateHeaders,
} from "@/lib/csv/clean";
import { computeProcessed } from "@/lib/csv/calculate";
import { ProcessedRow, RemovalStats, Warning } from "@/lib/csv/types";
import { supabase } from "@/integrations/supabase/client";
import { AlertTriangle } from "lucide-react";
import AdminTabs, { type AdminTab } from "@/components/admin/AdminTabs";
import { useReviewCount } from "@/components/admin/useReviewCount";

const STEP_LABELS = [
  "Reading file...",
  "Applying cleaning rules...",
  "Calculating levels...",
  "Setting auto-evidencing flags...",
  "Writing to database...",
  "Complete.",
];

const buildSteps = (active: number): Step[] =>
  STEP_LABELS.map((label, i) => ({
    label,
    status: i < active ? "done" : i === active ? "active" : "pending",
  }));

interface Result {
  totalInCsv: number;
  removalStats: RemovalStats;
  warnings: Warning[];
  added: number;
  skippedExisting: number;
  skippedInvalid: number;
  skippedExistingEmails: string[];
  skippedInvalidEmails: string[];
}


const Admin = () => {
  usePageTitle("Admin");
  const [file, setFile] = useState<File | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [bookingsRefreshKey, setBookingsRefreshKey] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onUpdate = () => setBookingsRefreshKey((k) => k + 1);
    window.addEventListener("cpd-bookings-updated", onUpdate);
    const onAttendance = () => {
      setRefreshKey((k) => k + 1);
      setBookingsRefreshKey((k) => k + 1);
    };
    window.addEventListener("attendance-updated", onAttendance);
    return () => {
      window.removeEventListener("cpd-bookings-updated", onUpdate);
      window.removeEventListener("attendance-updated", onAttendance);
    };
  }, []);

  const handleFile = async (f: File) => {
    setFile(f);
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      setSteps(buildSteps(0));
      const raw = await parseCsv(f);
      await tick();

      if (!validateHeaders(raw)) {
        setError(HEADER_MISMATCH_MESSAGE);
        setSteps([]);
        setBusy(false);
        return;
      }

      setSteps(buildSteps(1));
      await tick();
      const { rows, removalStats, warnings } = applyCleaningRules(raw);

      setSteps(buildSteps(2));
      await tick();
      const processed: ProcessedRow[] = rows.map(computeProcessed);

      setSteps(buildSteps(3));
      await tick();
      // flags already on processed

      setSteps(buildSteps(4));
      const { data, error: fnErr } = await supabase.functions.invoke(
        "process-csv-upload",
        {
          body: {
            rows: processed,
            warnings,
            totalProcessed: raw.length,
          },
        }
      );
      if (fnErr) throw fnErr;

      setSteps(buildSteps(5));
      setSteps(STEP_LABELS.map((label) => ({ label, status: "done" })));

      setResult({
        totalInCsv: raw.length,
        removalStats,
        warnings,
        added: Number((data as any)?.added ?? 0),
        skippedExisting: Number((data as any)?.skippedExisting ?? 0),
        skippedInvalid: Number((data as any)?.skippedInvalid ?? 0),
        skippedExistingEmails: ((data as any)?.skippedExistingEmails ?? []) as string[],
        skippedInvalidEmails: ((data as any)?.skippedInvalidEmails ?? []) as string[],
      });
      setRefreshKey((k) => k + 1);

    } catch (e: any) {
      setError(e?.message ?? "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const reviewCount = useReviewCount(refreshKey + bookingsRefreshKey);

  const tabs: AdminTab[] = [
    { id: "overview", label: "Overview", content: (
      <>
        <ProgressionInsights refreshKey={refreshKey} />
        <AlmostThere refreshKey={refreshKey} />
        <DatabaseSummary refreshKey={refreshKey} />
      </>
    ) },
    { id: "to-review", label: reviewCount > 0 ? `To review (${reviewCount})` : "To review", content: (
      <>
        <CompletionReviews />
        <PendingEvidencePanel />
        <LeaderSignOff />
      </>
    ) },
    { id: "attendance", label: "Attendance", content: (
      <>
        <BulkAttendanceUpload />
        <KnowledgeCheckUpload />
        <MarkSessionsComplete />
        <ManualImmersiveAttendance />
        <AttendanceUploadHistory refreshKey={refreshKey + bookingsRefreshKey} />
      </>
    ) },
    { id: "sessions", label: "Sessions & bookings", content: (
      <>
        <TrainingSessions />
        <section className="space-y-4">
          <header>
            <h2 className="text-2xl font-bold text-b4-ink" style={{ fontFamily: "Fraunces, serif" }}>
              CPD bookings
            </h2>
            <p className="text-muted-foreground text-sm mt-1">
              Use the <strong>Bookings</strong> button next to each training session below to upload that session's booking list (CSV or Excel). The dashboard aggregates engagement and shows a per-department breakdown.
            </p>
          </header>
          <BookingsDashboard refreshKey={bookingsRefreshKey} />
        </section>
        <AddBookingForm />
        <ImmersiveRequests refreshKey={refreshKey} />
      </>
    ) },
    { id: "staff", label: "Staff & comms", content: (
      <>
        <StaffJourneySearch />
        <MonthlyEmails refreshKey={refreshKey} />
        <ReflectionsPanel />
        <section className="space-y-4">
          <header>
            <h2 className="text-2xl font-bold text-b4-ink" style={{ fontFamily: "Fraunces, serif" }}>Self-assessment CSV upload</h2>
            <p className="text-muted-foreground text-sm mt-1">
              Upload the latest self-assessment export. Cleaning, level
              calculation, and database writes run automatically.
            </p>
          </header>
          <div className="bg-b4-wash rounded-2xl p-6">
            <UploadZone onFile={handleFile} disabled={busy} />
          </div>
          {error && (
            <div className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-900 rounded-lg p-4">
              <AlertTriangle className="w-5 h-5 mt-0.5 text-red-600" />
              <div>{error}</div>
            </div>
          )}
          {file && steps.length > 0 && (
            <ProcessingStatus fileName={file.name} fileSize={file.size} steps={steps} />
          )}
          {result && (
            <UploadSummary
              totalInCsv={result.totalInCsv}
              removalStats={result.removalStats}
              warnings={result.warnings}
              added={result.added}
              skippedExisting={result.skippedExisting}
              skippedInvalid={result.skippedInvalid}
              skippedExistingEmails={result.skippedExistingEmails}
              skippedInvalidEmails={result.skippedInvalidEmails}
            />
          )}
        </section>
        <UploadHistory refreshKey={refreshKey} />
      </>
    ) },
  ];

  return (
    <AppShell>
      <div className="container mx-auto px-4 py-10 max-w-6xl space-y-8">
        <header>
          <h1 className="text-3xl font-bold text-b4-strong">Admin</h1>
          <p className="text-muted-foreground mt-1">Big 4 admin for the LDI team.</p>
          <p className="text-sm mt-2">
            <Link to="/admin/striker" className="underline text-b4-strong">Strength Test display</Link>
            <span className="text-muted-foreground"> · </span>
            <Link to="/admin/striker/control" className="underline text-b4-strong">control</Link>
          </p>
        </header>
        <AdminTabs tabs={tabs} />
      </div>
    </AppShell>
  );
};

const tick = () => new Promise((r) => setTimeout(r, 60));

export default Admin;
