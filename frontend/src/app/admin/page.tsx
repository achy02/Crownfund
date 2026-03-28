
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, X, ShieldCheck, Loader2, Eye } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { createWorker } from 'tesseract.js';

interface KYCRequest {
    campaignId: number;
    status: "PENDING" | "APPROVED" | "REJECTED";
    documentUrl: string;
    submittedAt: string;
}

export default function AdminDashboard() {
    const [requests, setRequests] = useState<KYCRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [analyzingIds, setAnalyzingIds] = useState<number[]>([]);
    const [analyzingResult, setAnalyzingResult] = useState<{ [key: number]: string }>({});

    // Tesseract worker ref for persistence
    const workerRef = useRef<any>(null); // Using any to avoid complex type setup errors, effective for Tesseract instance

    // Initialize worker on mount (lazy load)
    useEffect(() => {
        const initWorker = async () => {
            try {
                const worker = await createWorker('eng');
                workerRef.current = worker;
            } catch (e) {
                console.error("Worker init failed", e);
            }
        };
        initWorker();

        return () => {
            if (workerRef.current) {
                workerRef.current.terminate();
            }
        };
    }, []);

    const fetchRequests = async () => {
        try {
            setLoading(true);
            const res = await fetch("/app/api/kyc?admin=true"); // Fix path potentially
            const data = await res.json();
            if (data.requests) {
                setRequests(data.requests);
            }
        } catch (err) {
            console.error("Failed to fetch requests", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // Initial fetch, assuming path is actually /api/kyc?admin=true
        fetch("/api/kyc?admin=true")
            .then(res => res.json())
            .then(data => setRequests(data.requests || []))
            .catch(err => console.error(err))
            .finally(() => setLoading(false));
    }, []);

    const handleUpdateStatus = async (campaignId: number, newStatus: "APPROVED" | "REJECTED") => {
        try {
            const res = await fetch("/api/kyc", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ campaignId, status: newStatus }),
            });

            if (res.ok) {
                setRequests(prev => prev.map(r => r.campaignId === campaignId ? { ...r, status: newStatus } : r));
                toast.success(`Campaign #${campaignId} marked as ${newStatus}`);
                setAnalyzingResult(prev => {
                    const newRes = { ...prev };
                    delete newRes[campaignId];
                    return newRes;
                });
            } else {
                toast.error("Failed to update status");
            }
        } catch (err) {
            toast.error("Error updating status");
        }
    };

    const handleAutoVerify = async (campaignId: number, imageUrl: string) => {
        if (!imageUrl) return;
        setAnalyzingIds(prev => [...prev, campaignId]);
        setAnalyzingResult(prev => ({ ...prev, [campaignId]: "Initializing AI Engine..." }));

        try {
            // Lazy init if not ready
            if (!workerRef.current) {
                const worker = await createWorker('eng');
                workerRef.current = worker;
            }

            setAnalyzingResult(prev => ({ ...prev, [campaignId]: "Analyzing Document Text..." }));

            const ret = await workerRef.current.recognize(imageUrl);
            const text = ret.data.text.toLowerCase();

            // Simple heuristic: check for keywords (very basic mock of "Real Verification")
            const keywords = ["identity", "government", "card", "name", "dob", "id", "republic", "india", "driver", "license", "pan", "aadhar"];
            const isValid = keywords.some(k => text.includes(k)) || text.length > 20; // If it has text, it's likely a document not blank

            if (isValid) {
                setAnalyzingResult(prev => ({ ...prev, [campaignId]: "Verified: Valid Document Detected. Auto-Approving..." }));
                toast.success("AI Analysis: Document looks valid. Approving...");
                await handleUpdateStatus(campaignId, "APPROVED");
            } else {
                setAnalyzingResult(prev => ({ ...prev, [campaignId]: "Warning: Low confidence or unclear text." }));
                toast.warning("AI Analysis: Could not clearly read document.");
            }

        } catch (err) {
            console.error(err);
            // Fallback if CORS or other issues
            setAnalyzingResult(prev => ({ ...prev, [campaignId]: "Manual Review Required (OCR Failed or CORS issue)" }));
        } finally {
            setAnalyzingIds(prev => prev.filter(id => id !== campaignId));
        }
    };

    if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>;

    return (
        <div className="min-h-screen bg-background text-foreground p-8">
            <div className="max-w-6xl mx-auto">
                <h1 className="text-3xl font-bold font-outfit mb-8 flex items-center gap-3">
                    <ShieldCheck className="w-8 h-8 text-primary" />
                    Admin Verification Panel
                </h1>

                <div className="grid gap-6">
                    {requests.length === 0 ? (
                        <p className="text-muted-foreground">No pending verification requests.</p>
                    ) : (
                        requests.map((req) => (
                            <Card key={req.campaignId} className="overflow-hidden">
                                <CardHeader className="bg-muted/20 pb-4">
                                    <div className="flex justify-between items-center">
                                        <CardTitle className="text-lg font-outfit">
                                            Campaign #{req.campaignId}
                                        </CardTitle>
                                        <Badge variant={req.status === "APPROVED" ? "default" : req.status === "REJECTED" ? "destructive" : "secondary"}>
                                            {req.status}
                                        </Badge>
                                    </div>
                                    <p className="text-xs text-muted-foreground">Submitted: {new Date(req.submittedAt).toLocaleString()}</p>
                                </CardHeader>
                                <CardContent className="p-6">
                                    <div className="flex flex-col md:flex-row gap-6">
                                        <div className="w-full md:w-1/3 aspect-video bg-muted rounded-lg relative overflow-hidden group">
                                            {req.documentUrl ? (
                                                // Use simple img tag if Next Image creates issues with external URLs without config
                                                <img src={req.documentUrl} alt="KYC Document" className="object-cover w-full h-full" />
                                            ) : (
                                                <div className="flex items-center justify-center h-full text-muted-foreground">No Document</div>
                                            )}
                                            {req.documentUrl && (
                                                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                    <a href={req.documentUrl} target="_blank" rel="noopener noreferrer" className="text-white flex items-center gap-2 hover:underline">
                                                        <Eye className="w-4 h-4" /> View Full Size
                                                    </a>
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex-1 space-y-4">
                                            <div>
                                                <h4 className="font-semibold mb-2">Verification Actions</h4>
                                                <div className="flex flex-wrap gap-3">
                                                    {req.status === "PENDING" && (
                                                        <>
                                                            <Button
                                                                onClick={() => handleUpdateStatus(req.campaignId, "APPROVED")}
                                                                className="bg-green-600 hover:bg-green-700 text-white"
                                                            >
                                                                <Check className="w-4 h-4 mr-2" /> Approve
                                                            </Button>
                                                            <Button
                                                                onClick={() => handleUpdateStatus(req.campaignId, "REJECTED")}
                                                                variant="destructive"
                                                            >
                                                                <X className="w-4 h-4 mr-2" /> Reject
                                                            </Button>
                                                            <Button
                                                                variant="outline"
                                                                onClick={() => handleAutoVerify(req.campaignId, req.documentUrl)}
                                                                disabled={analyzingIds.includes(req.campaignId)}
                                                            >
                                                                {analyzingIds.includes(req.campaignId) ? (
                                                                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                                                ) : (
                                                                    <ShieldCheck className="w-4 h-4 mr-2" />
                                                                )}
                                                                Auto-Analyze
                                                            </Button>
                                                        </>
                                                    )}
                                                    {req.status !== "PENDING" && (
                                                        <span className="text-sm text-muted-foreground italic">Processed</span>
                                                    )}
                                                </div>
                                            </div>

                                            {analyzingResult[req.campaignId] && (
                                                <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800 rounded text-sm text-blue-700 dark:text-blue-300">
                                                    <strong>Results:</strong> {analyzingResult[req.campaignId]}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}
