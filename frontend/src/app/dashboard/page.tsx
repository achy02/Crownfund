"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { getContract, connectWallet } from "@/lib/contract";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, ShieldCheck, Upload, FileText, ArrowLeft } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface Campaign {
    campaignId: number;
    creator: string;
    title: string;
    description: string;
    goal: string;
    deadline: number;
    totalFunds: string;
    status: number;
    category: number;
    mediaHashes: string[];
}


export default function Dashboard() {
    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [address, setAddress] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [kycStatusMap, setKycStatusMap] = useState<Record<number, string>>({});
    const [rejectionReasons, setRejectionReasons] = useState<Record<number, string>>({});
    const [uploadingId, setUploadingId] = useState<number | null>(null);
    const [selectedAadhar, setSelectedAadhar] = useState<Record<number, File>>({});
    const [selectedProof, setSelectedProof] = useState<Record<number, File>>({});

    // Fetch verified campaigns
    const fetchVerifiedStatus = async () => {
        try {
            const res = await fetch("/api/kyc");
            const data = await res.json();
            if (data.statusMap) {
                setKycStatusMap(data.statusMap);
            }
            if (data.rejectionReasons) {
                setRejectionReasons(data.rejectionReasons);
            }
        } catch (err) {
            console.error("Error fetching KYC status", err);
        }
    };

    useEffect(() => {
        fetchVerifiedStatus();
        const interval = setInterval(fetchVerifiedStatus, 5000); // Poll every 5 seconds
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        fetchVerifiedStatus();

        const checkWallet = async () => {
            if (window.ethereum) {
                const accounts = await window.ethereum.request({ method: "eth_accounts" });
                if (accounts.length > 0) {
                    setAddress(accounts[0]);
                    fetchUserCampaigns(accounts[0]);
                } else {
                    setLoading(false);
                }
            } else {
                setLoading(false);
            }
        };
        checkWallet();
    }, []);

    const fetchUserCampaigns = async (userAddress: string) => {
        try {
            // Don't set loading to true on subsequent polls if we wanted to poll this too,
            // but for now just initial load is fine.
            const contract = await getContract();
            const count = Number(await contract.campaignCount());
            const userCampaigns: Campaign[] = [];

            for (let i = 0; i < count; i++) {
                const c = await contract.getCampaign(i);
                // define campaign object manually to match
                const campaignData = {
                    campaignId: i,
                    creator: c[0],
                    title: c[1],
                    description: c[2],
                    goal: c[3].toString(),
                    deadline: Number(c[4]),
                    totalFunds: c[5].toString(),
                    status: Number(c[6]),
                    category: Number(c[8]),
                    mediaHashes: c[9],
                };

                if (campaignData.creator.toLowerCase() === userAddress.toLowerCase()) {
                    userCampaigns.push(campaignData);
                }
            }
            setCampaigns(userCampaigns);
        } catch (err) {
            console.error(err);
            toast.error("Failed to load campaigns");
        } finally {
            setLoading(false);
        }
    };

    const handleConnect = async () => {
        try {
            const addr = await connectWallet();
            setAddress(addr);
            fetchUserCampaigns(addr);
        } catch (e) {
            console.error(e);
        }
    };

    const uploadOne = async (file: File) => {
        const formData = new FormData();
        formData.append("files", file);
        const uploadRes = await fetch("/api/uploadToPinata", { method: "POST", body: formData });
        if (!uploadRes.ok) throw new Error("Upload failed");
        const uploadData = await uploadRes.json();
        const ipfsHash = uploadData.ipfsHashes[0] as string;
        return `https://gateway.pinata.cloud/ipfs/${ipfsHash}`;
    };

    const handleKYCSubmit = async (campaignId: number) => {
        const aadhar = selectedAadhar[campaignId];
        const proof = selectedProof[campaignId];
        if (!aadhar || !proof) {
            toast.error("Please upload both your self-attested Aadhaar and a legitimacy document.");
            return;
        }

        setUploadingId(campaignId);

        try {
            const [aadharDocumentUrl, legitimacyProofUrl] = await Promise.all([
                uploadOne(aadhar),
                uploadOne(proof),
            ]);

            const res = await fetch("/api/kyc", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    campaignId,
                    aadharDocumentUrl,
                    legitimacyProofUrl,
                }),
            });

            if (res.ok) {
                toast.success("Documents submitted for verification!");
                setKycStatusMap((prev) => ({ ...prev, [campaignId]: "PENDING" }));
                setRejectionReasons((prev) => {
                    const next = { ...prev };
                    delete next[campaignId];
                    return next;
                });
                setSelectedAadhar((p) => {
                    const n = { ...p };
                    delete n[campaignId];
                    return n;
                });
                setSelectedProof((p) => {
                    const n = { ...p };
                    delete n[campaignId];
                    return n;
                });
            } else {
                throw new Error("Submission failed");
            }
        } catch (err) {
            console.error(err);
            toast.error("Process failed. Please try again.");
        } finally {
            setUploadingId(null);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <Loader2 className="w-10 h-10 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-background text-foreground p-8">
            <div className="max-w-6xl mx-auto">
                <header className="mb-12">
                    <Button variant="ghost" size="sm" className="-ml-2 mb-4 text-muted-foreground hover:text-foreground" asChild>
                        <Link href="/" className="inline-flex items-center gap-2">
                            <ArrowLeft className="h-4 w-4" />
                            Back to home
                        </Link>
                    </Button>
                    <div className="flex justify-between items-center gap-4 flex-wrap">
                        <div>
                            <h1 className="text-4xl font-bold font-outfit mb-2">Creator Dashboard</h1>
                            <p className="text-muted-foreground">Manage your campaigns and verification status</p>
                        </div>
                        {!address && (
                            <Button onClick={handleConnect} className="rounded-full shrink-0">
                                Connect Wallet
                            </Button>
                        )}
                    </div>
                </header>

                {!address ? (
                    <div className="text-center py-20 bg-muted/10 rounded-xl border border-dashed border-muted">
                        <ShieldCheck className="w-16 h-16 mx-auto mb-4 text-muted-foreground/50" />
                        <h2 className="text-xl font-semibold mb-2">Connect Your Wallet</h2>
                        <p className="text-muted-foreground">Please connect your wallet to view your campaigns</p>
                    </div>
                ) : campaigns.length === 0 ? (
                    <div className="text-center py-20 bg-muted/10 rounded-xl border border-dashed border-muted">
                        <FileText className="w-16 h-16 mx-auto mb-4 text-muted-foreground/50" />
                        <h2 className="text-xl font-semibold mb-2">No Campaigns Found</h2>
                        <p className="text-muted-foreground">You have not created any campaigns yet.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
                        <AnimatePresence>
                            {campaigns.map((campaign) => {
                                const cid = campaign.campaignId;
                                const status =
                                    kycStatusMap[cid] ??
                                    (kycStatusMap as Record<string, string>)[String(cid)];
                                const rejectReason =
                                    rejectionReasons[cid] ??
                                    (rejectionReasons as Record<string, string>)[String(cid)];
                                const isVerified = status === "APPROVED";
                                const isPending = status === "PENDING";
                                const isRejected = status === "REJECTED";
                                const isUploading = uploadingId === campaign.campaignId;

                                let statusColor = "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800";
                                let statusText = "Action Required";

                                if (isVerified) {
                                    statusColor = "bg-green-100 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800";
                                    statusText = "Live";
                                } else if (isPending) {
                                    statusColor = "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800";
                                    statusText = "In Review";
                                } else if (isRejected) {
                                    statusColor = "bg-red-100 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800";
                                    statusText = "Rejected";
                                }

                                const needsInitialVerification =
                                    !isVerified && !isPending && !isRejected;

                                return (
                                    <motion.div
                                        key={campaign.campaignId}
                                        initial={{ opacity: 0, scale: 0.95 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        className="bg-card border border-border rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all h-fit"
                                    >
                                        <div className="p-6 flex flex-col">
                                            <div className="flex justify-between items-start mb-4">
                                                <span className={`px-2 py-1 text-xs font-semibold rounded-full border ${statusColor}`}>
                                                    {statusText}
                                                </span>
                                                <span className="text-xs text-muted-foreground">ID: #{campaign.campaignId}</span>
                                            </div>

                                            <h3 className="text-xl font-bold font-outfit mb-2 line-clamp-1">{campaign.title}</h3>
                                            <p className="text-muted-foreground text-sm line-clamp-2 mb-4">{campaign.description}</p>

                                            {isRejected && (
                                                <div className="mb-0 p-3 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded text-sm text-red-700 dark:text-red-300 space-y-1">
                                                    <p className="font-semibold">Rejected by reviewer</p>
                                                    {rejectReason ? (
                                                        <p className="text-red-600 dark:text-red-400">{rejectReason}</p>
                                                    ) : (
                                                        <p className="text-xs text-muted-foreground">
                                                            This campaign will not be listed. You can create a new campaign from the home page if you still need support.
                                                        </p>
                                                    )}
                                                </div>
                                            )}

                                            {needsInitialVerification && (
                                                <div className="bg-muted/30 p-4 rounded-lg border border-border/50 mt-4">
                                                    <h4 className="text-sm font-semibold mb-3 flex items-center gap-2">
                                                        <ShieldCheck className="w-4 h-4 text-primary" />
                                                        Verification required
                                                    </h4>
                                                    <p className="text-xs text-muted-foreground mb-3">
                                                        Your campaign is on-chain but no verification request was received. Upload documents to submit for admin review.
                                                    </p>
                                                    <div className="space-y-3">
                                                        <div className="space-y-1">
                                                            <Label className="text-xs">Self-attested Aadhaar (image or PDF)</Label>
                                                            <Input
                                                                type="file"
                                                                className="text-xs bg-background h-9"
                                                                accept="image/*,application/pdf"
                                                                onChange={(e) => {
                                                                    const f = e.target.files?.[0];
                                                                    if (f) setSelectedAadhar((p) => ({ ...p, [cid]: f }));
                                                                }}
                                                            />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Label className="text-xs">Legitimacy proof (bill, notice, etc.)</Label>
                                                            <Input
                                                                type="file"
                                                                className="text-xs bg-background h-9"
                                                                accept="image/*,application/pdf"
                                                                onChange={(e) => {
                                                                    const f = e.target.files?.[0];
                                                                    if (f) setSelectedProof((p) => ({ ...p, [cid]: f }));
                                                                }}
                                                            />
                                                        </div>
                                                        <Button
                                                            onClick={() => handleKYCSubmit(campaign.campaignId)}
                                                            disabled={isUploading}
                                                            className="w-full h-9 text-xs"
                                                            variant="default"
                                                        >
                                                            {isUploading ? (
                                                                <>
                                                                    <Loader2 className="w-3 h-3 mr-2 animate-spin" />
                                                                    Uploading...
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Upload className="w-3 h-3 mr-2" />
                                                                    Submit for verification
                                                                </>
                                                            )}
                                                        </Button>
                                                    </div>
                                                </div>
                                            )}

                                            {isPending && (
                                                <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/10 rounded-lg border border-blue-100 dark:border-blue-800/20">
                                                    <p className="text-blue-700 dark:text-blue-400 text-sm font-medium flex flex-col items-start gap-2">
                                                        <span className="inline-flex items-center gap-2">
                                                            <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                                                            Verification in progress
                                                        </span>
                                                        <span className="text-xs font-normal opacity-80 pl-7">
                                                            Our team is reviewing your documents.
                                                        </span>
                                                    </p>
                                                </div>
                                            )}

                                            {isVerified && (
                                                <div className="mt-4 py-3 px-4 bg-green-50 dark:bg-green-900/10 rounded-lg border border-green-100 dark:border-green-800/20">
                                                    <p className="text-green-700 dark:text-green-400 text-sm font-medium inline-flex items-center gap-2">
                                                        <ShieldCheck className="w-4 h-4 shrink-0" />
                                                        Verified and visible to donors
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                    </motion.div>
                                );
                            })}
                        </AnimatePresence>
                    </div>
                )}
            </div>
        </div>
    );
}
