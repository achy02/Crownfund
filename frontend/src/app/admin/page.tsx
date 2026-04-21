"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Check,
  X,
  ShieldCheck,
  Loader2,
  Eye,
  FileWarning,
  ExternalLink,
  FileText,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { createWorker } from "tesseract.js";
import type { KYCRequest, ReviewStatus } from "@/lib/kyc-types";

/**
 * Campaign uploads can be images or PDFs. <img> cannot render PDFs (broken icon).
 * Try image first, then iframe (often works for PDF in the browser); always offer open in new tab.
 */
function AdminDocPreview({ url, label }: { url: string; label: string }) {
  const [phase, setPhase] = useState<"img" | "iframe">("img");

  return (
    <div className="aspect-video bg-muted rounded-lg border border-border flex flex-col overflow-hidden relative group">
      <div className="flex-1 relative min-h-[180px]">
        {phase === "img" ? (
          <img
            src={url}
            alt={label}
            className="absolute inset-0 w-full h-full object-contain bg-black/5"
            onError={() => setPhase("iframe")}
          />
        ) : (
          <iframe
            src={url}
            title={label}
            className="absolute inset-0 w-full h-full border-0 bg-muted"
          />
        )}
        {phase === "img" && (
          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none group-hover:pointer-events-auto">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-white flex items-center gap-2 hover:underline text-sm font-medium"
            >
              <Eye className="w-4 h-4" /> Open
            </a>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 p-2 border-t border-border bg-card/95 text-xs">
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          Open in new tab
        </a>
        {phase === "iframe" && (
          <span className="text-muted-foreground flex items-center gap-1">
            <FileText className="w-3.5 h-3.5 shrink-0" />
            PDF or non-image — if this area is blank, use Open (some gateways block embedding).
          </span>
        )}
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const [requests, setRequests] = useState<KYCRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzingIds, setAnalyzingIds] = useState<number[]>([]);
  const [analyzingResult, setAnalyzingResult] = useState<Record<number, string>>(
    {}
  );
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectCampaignId, setRejectCampaignId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  const workerRef = useRef<Awaited<ReturnType<typeof createWorker>> | null>(null);

  useEffect(() => {
    const initWorker = async () => {
      try {
        workerRef.current = await createWorker("eng");
      } catch (e) {
        console.error("Worker init failed", e);
      }
    };
    initWorker();
    return () => {
      void workerRef.current?.terminate();
    };
  }, []);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/kyc?admin=true");
      const data = await res.json();
      setRequests(data.requests || []);
    } catch (err) {
      console.error("Failed to fetch requests", err);
      toast.error("Failed to load review queue");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const handleApprove = async (campaignId: number) => {
    try {
      const res = await fetch("/api/kyc", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, status: "APPROVED" }),
      });
      if (res.ok) {
        setRequests((prev) =>
          prev.map((r) =>
            r.campaignId === campaignId ? { ...r, status: "APPROVED" as ReviewStatus, rejectionReason: undefined } : r
          )
        );
        toast.success(`Campaign #${campaignId} approved`);
        setAnalyzingResult((prev) => {
          const next = { ...prev };
          delete next[campaignId];
          return next;
        });
      } else {
        toast.error("Failed to approve");
      }
    } catch {
      toast.error("Error approving request");
    }
  };

  const openRejectModal = (campaignId: number) => {
    setRejectCampaignId(campaignId);
    setRejectReason("");
    setRejectOpen(true);
  };

  const confirmReject = async () => {
    if (rejectCampaignId === null) return;
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      toast.error("Please enter a rejection reason for the creator.");
      return;
    }
    setRejectSubmitting(true);
    try {
      const res = await fetch("/api/kyc", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: rejectCampaignId,
          status: "REJECTED",
          rejectionReason: trimmed,
        }),
      });
      if (res.ok) {
        setRequests((prev) =>
          prev.map((r) =>
            r.campaignId === rejectCampaignId
              ? { ...r, status: "REJECTED" as ReviewStatus, rejectionReason: trimmed }
              : r
          )
        );
        toast.success(`Campaign #${rejectCampaignId} rejected`);
        setRejectOpen(false);
        setRejectCampaignId(null);
        setRejectReason("");
      } else {
        const body = await res.json().catch(() => ({}));
        toast.error(body.error || "Failed to reject");
      }
    } catch {
      toast.error("Error rejecting request");
    } finally {
      setRejectSubmitting(false);
    }
  };

  const docPreviewUrl = (req: KYCRequest) =>
    req.aadharDocumentUrl || req.documentUrl || "";

  const proofUrl = (req: KYCRequest) => req.legitimacyProofUrl || "";

  const handleAutoVerify = async (campaignId: number, imageUrl: string) => {
    if (!imageUrl) return;
    setAnalyzingIds((prev) => [...prev, campaignId]);
    setAnalyzingResult((prev) => ({
      ...prev,
      [campaignId]: "Initializing OCR…",
    }));
    try {
      if (!workerRef.current) {
        workerRef.current = await createWorker("eng");
      }
      setAnalyzingResult((prev) => ({
        ...prev,
        [campaignId]: "Reading document text…",
      }));
      const ret = await workerRef.current.recognize(imageUrl);
      const text = ret.data.text.toLowerCase();
      const keywords = [
        "identity",
        "government",
        "card",
        "name",
        "dob",
        "id",
        "republic",
        "india",
        "aadhar",
        "aadhaar",
        "uidai",
      ];
      const isValid =
        keywords.some((k) => text.includes(k)) || text.length > 40;
      if (isValid) {
        setAnalyzingResult((prev) => ({
          ...prev,
          [campaignId]: "Heuristic: document text looks plausible. Approving…",
        }));
        await handleApprove(campaignId);
      } else {
        setAnalyzingResult((prev) => ({
          ...prev,
          [campaignId]: "Low confidence — please review manually.",
        }));
        toast.warning("OCR could not confidently validate the ID document.");
      }
    } catch (err) {
      console.error(err);
      setAnalyzingResult((prev) => ({
        ...prev,
        [campaignId]: "OCR failed (CORS or format). Manual review required.",
      }));
    } finally {
      setAnalyzingIds((prev) => prev.filter((id) => id !== campaignId));
    }
  };

  const pending = requests.filter((r) => r.status === "PENDING");
  const processed = requests.filter((r) => r.status !== "PENDING");

  if (loading) {
    return (
      <div className="p-8 flex justify-center min-h-screen items-center">
        <Loader2 className="animate-spin w-10 h-10 text-primary" />
      </div>
    );
  }

  const renderCard = (req: KYCRequest) => (
    <Card key={req.campaignId} className="overflow-hidden">
      <CardHeader className="bg-muted/20 pb-4">
        <div className="flex justify-between items-center flex-wrap gap-2">
          <CardTitle className="text-lg font-outfit">
            Campaign #{req.campaignId}
          </CardTitle>
          <Badge
            variant={
              req.status === "APPROVED"
                ? "default"
                : req.status === "REJECTED"
                  ? "destructive"
                  : "secondary"
            }
          >
            {req.status}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          Submitted: {new Date(req.submittedAt).toLocaleString()}
        </p>
        {req.status === "REJECTED" && req.rejectionReason && (
          <p className="text-sm text-destructive mt-2">
            Reason sent to creator: {req.rejectionReason}
          </p>
        )}
      </CardHeader>
      <CardContent className="p-6">
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <p className="text-sm font-semibold mb-2">Aadhaar / ID (self-attested)</p>
              {docPreviewUrl(req) ? (
                <AdminDocPreview url={docPreviewUrl(req)} label="ID document" />
              ) : (
                <div className="aspect-video flex items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground text-sm">
                  No document
                </div>
              )}
            </div>
            <div>
              <p className="text-sm font-semibold mb-2">Legitimacy proof</p>
              {proofUrl(req) ? (
                <AdminDocPreview url={proofUrl(req)} label="Supporting document" />
              ) : (
                <div className="aspect-video flex items-center justify-center gap-2 rounded-lg border border-border bg-muted text-amber-600 dark:text-amber-400 text-sm p-4 text-center">
                  <FileWarning className="w-5 h-5 shrink-0" />
                  No proof on file (legacy submission). Ask creator to resubmit from dashboard.
                </div>
              )}
            </div>
          </div>

          <div>
            <h4 className="font-semibold mb-2">Actions</h4>
            <div className="flex flex-wrap gap-3">
              {req.status === "PENDING" && (
                <>
                  <Button
                    onClick={() => handleApprove(req.campaignId)}
                    className="bg-green-600 hover:bg-green-700 text-white"
                  >
                    <Check className="w-4 h-4 mr-2" /> Approve
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => openRejectModal(req.campaignId)}
                  >
                    <X className="w-4 h-4 mr-2" /> Reject
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      handleAutoVerify(req.campaignId, docPreviewUrl(req))
                    }
                    disabled={analyzingIds.includes(req.campaignId) || !docPreviewUrl(req)}
                  >
                    {analyzingIds.includes(req.campaignId) ? (
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 mr-2" />
                    )}
                    OCR assist (ID only)
                  </Button>
                </>
              )}
              {req.status !== "PENDING" && (
                <span className="text-sm text-muted-foreground italic">
                  Processed
                </span>
              )}
            </div>
          </div>

          {analyzingResult[req.campaignId] && (
            <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800 rounded text-sm text-blue-700 dark:text-blue-300">
              <strong>OCR:</strong> {analyzingResult[req.campaignId]}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="min-h-screen bg-background text-foreground p-8">
      <div className="max-w-6xl mx-auto space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <h1 className="text-3xl font-bold font-outfit flex items-center gap-3">
            <ShieldCheck className="w-8 h-8 text-primary" />
            Admin — campaign verification
          </h1>
          <Button variant="outline" onClick={() => fetchRequests()}>
            Refresh
          </Button>
        </div>

        <section>
          <h2 className="text-xl font-semibold font-outfit mb-4">
            Pending review ({pending.length})
          </h2>
          <div className="grid gap-6">
            {pending.length === 0 ? (
              <p className="text-muted-foreground">No pending requests.</p>
            ) : (
              pending.map(renderCard)
            )}
          </div>
        </section>

        <section>
          <h2 className="text-xl font-semibold font-outfit mb-4 text-muted-foreground">
            Processed ({processed.length})
          </h2>
          <div className="grid gap-6">
            {processed.length === 0 ? (
              <p className="text-muted-foreground text-sm">No history yet.</p>
            ) : (
              processed.map(renderCard)
            )}
          </div>
        </section>
      </div>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject campaign #{rejectCampaignId}</DialogTitle>
            <DialogDescription>
              This reason is shown to the creator on their dashboard. Be clear and professional.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="reject-reason">Rejection reason</Label>
            <Textarea
              id="reject-reason"
              placeholder="e.g. Aadhaar image is unreadable; please upload a clearer scan."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={4}
              className="resize-none"
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setRejectOpen(false)}
              disabled={rejectSubmitting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => void confirmReject()}
              disabled={rejectSubmitting}
            >
              {rejectSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                "Confirm reject"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
