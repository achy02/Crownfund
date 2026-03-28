"use client";

import { useState, useEffect } from "react";
import { getContract, connectWallet } from "@/lib/contract";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, ShieldCheck, Upload, FileText } from "lucide-react";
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

interface KYCStatus {
    status: "PENDING" | "APPROVED" | "REJECTED";
    documentUrl?: string;
    submittedAt?: string;
}

export default function Dashboard() {
    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [address, setAddress] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [kycStatusMap, setKycStatusMap] = useState<Record<number, string>>({});
    const [uploadingId, setUploadingId] = useState<number | null>(null);
    const [selectedFiles, setSelectedFiles] = useState<Record<number, File>>({});

    // Fetch verified campaigns
    const fetchVerifiedStatus = async () => {
        try {
            const res = await fetch("/api/kyc");
            const data = await res.json();
            if (data.statusMap) {
                setKycStatusMap(data.statusMap);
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

    const handleFileSelect = (campaignId: number, e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            setSelectedFiles(prev => ({ ...prev, [campaignId]: e.target.files![0] }));
        }
    };

    const handleKYCSubmit = async (campaignId: number) => {
        const file = selectedFiles[campaignId];
        if (!file) {
            toast.error("Please upload a document first.");
            return;
        }

        setUploadingId(campaignId);

        try {
            // 1. Upload to Pinata
            const formData = new FormData();
            formData.append("files", file); // Pinata expects 'files' (plural) usually or check API

            // Re-using the /api/uploadToPinata route which we know exists
            const uploadRes = await fetch("/api/uploadToPinata", {
                method: "POST",
                body: formData,
            });

            if (!uploadRes.ok) throw new Error("Upload failed");

            const uploadData = await uploadRes.json();
            const ipfsHash = uploadData.ipfsHashes[0];
            const documentUrl = `https://gateway.pinata.cloud/ipfs/${ipfsHash}`;

            // 2. Submit KYC Request to our Backend
            const res = await fetch("/api/kyc", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    campaignId,
                    documentUrl
                }),
            });

            if (res.ok) {
                toast.success("Documents submitted for verification!");
                setKycStatusMap(prev => ({ ...prev, [campaignId]: "PENDING" }));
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
                <header className="flex justify-between items-center mb-12">
                    <div>
                        <h1 className="text-4xl font-bold font-outfit mb-2">Creator Dashboard</h1>
                        <p className="text-muted-foreground">Manage your campaigns and verification status</p>
                    </div>
                    {!address && (
                        <Button onClick={handleConnect} className="rounded-full">
                            Connect Wallet
                        </Button>
                    )}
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
                        <p className="text-muted-foreground">You haven't created any campaigns yet.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        <AnimatePresence>
                            {campaigns.map((campaign) => {
                                const status = kycStatusMap[Number(campaign.campaignId)];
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

                                return (
                                    <motion.div
                                        key={campaign.campaignId}
                                        initial={{ opacity: 0, scale: 0.95 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        className="bg-card border border-border rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all"
                                    >
                                        <div className="p-6">
                                            <div className="flex justify-between items-start mb-4">
                                                <span className={`px-2 py-1 text-xs font-semibold rounded-full border ${statusColor}`}>
                                                    {statusText}
                                                </span>
                                                <span className="text-xs text-muted-foreground">ID: #{campaign.campaignId}</span>
                                            </div>

                                            <h3 className="text-xl font-bold font-outfit mb-2 line-clamp-1">{campaign.title}</h3>
                                            <p className="text-muted-foreground text-sm line-clamp-2 mb-6">{campaign.description}</p>

                                            {isRejected && (
                                                <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded text-xs text-red-600 dark:text-red-400">
                                                    <strong>Note:</strong> Your previous submission was rejected. Please upload valid clear documents.
                                                </div>
                                            )}

                                            {!isVerified && !isPending && (
                                                <div className="bg-muted/30 p-4 rounded-lg border border-border/50">
                                                    <h4 className="text-sm font-semibold mb-3 flex items-center gap-2">
                                                        <ShieldCheck className="w-4 h-4 text-primary" />
                                                        KYC Verification Required
                                                    </h4>
                                                    <div className="space-y-3">
                                                        <div className="space-y-1">
                                                            <Label className="text-xs">Upload Aadhar Card / ID Proof</Label>
                                                            <Input
                                                                type="file"
                                                                className="text-xs bg-background h-9"
                                                                accept="image/*"
                                                                onChange={(e) => handleFileSelect(campaign.campaignId, e)}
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
                                                                    Submit for Verification
                                                                </>
                                                            )}
                                                        </Button>
                                                    </div>
                                                </div>
                                            )}

                                            {isPending && (
                                                <div className="p-4 bg-blue-50 dark:bg-blue-900/10 rounded-lg border border-blue-100 dark:border-blue-800/20 text-center">
                                                    <p className="text-blue-700 dark:text-blue-400 text-sm font-medium flex flex-col items-center justify-center gap-2">
                                                        <Loader2 className="w-5 h-5 animate-spin" />
                                                        Verification in Progress...
                                                        <span className="text-xs font-normal opacity-80">Our admin team or automated systems are reviewing your documents.</span>
                                                    </p>
                                                </div>
                                            )}

                                            {isVerified && (
                                                <div className="p-4 bg-green-50 dark:bg-green-900/10 rounded-lg border border-green-100 dark:border-green-800/20 text-center">
                                                    <p className="text-green-700 dark:text-green-400 text-sm font-medium flex items-center justify-center gap-2">
                                                        <ShieldCheck className="w-4 h-4" />
                                                        Campaign is Verified & Visible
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
