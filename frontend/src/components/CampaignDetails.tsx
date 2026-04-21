"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { connectWallet, getContract, getEscrowContract } from "@/lib/contract";
import { TokenETH } from "@web3icons/react";
import AutoPlay from "embla-carousel-autoplay";
import useEmblaCarousel from "embla-carousel-react";
import { ethers } from "ethers";
import { motion } from "motion/react";
import {
  ArrowLeft,
  Calendar,
  Clock,
  Copy,
  Info,
  Shield,
  ShieldCheck,
  Users,
  Heart
} from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import type React from "react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import DescriptionSection from "./DescriptionSection";
import { Badge } from "./ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./ui/tooltip";

// Define the Campaign type
interface Campaign {
  creator: string;
  title: string;
  description: string;
  goal: string;
  deadline: number;
  totalFunds: string;
  status: number;
  fundsReleased: boolean;
  category: number;
  mediaHashes: string[];
  escrow: string;
}

// Interface for Media component props
interface MediaProps {
  url: string;
}

// Define DynamicCarouselProps interface
interface DynamicCarouselProps {
  campaign: Campaign;
}

// Media Component: Typesafe with explicit props
const Media: React.FC<MediaProps> = ({ url }) => {
  const [isVideo, setIsVideo] = useState<boolean>(false);
  const [videoError, setVideoError] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const checkMediaType = async () => {
      try {
        setIsLoading(true);
        const response = await fetch(url, { method: "HEAD" });
        const contentType = response.headers.get("content-type");
        if (contentType && contentType.startsWith("video/")) {
          setIsVideo(true);
        } else {
          setIsVideo(false);
        }
      } catch (error) {
        console.error("Error checking media type:", error);
        setIsVideo(false);
      } finally {
        setIsLoading(false);
      }
    };

    checkMediaType();
  }, [url]);

  if (isLoading) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (isVideo && !videoError) {
    return (
      <video
        controls
        className="w-full h-full rounded-md object-cover"
        preload="metadata"
        onError={() => setVideoError(true)}
      >
        <source src={`${url}#t=0.1`} type="video/webm" />
        <source src={`${url}#t=0.1`} type="video/mp4" />
        Your browser does not support the video tag.
      </video>
    );
  }

  if (videoError) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-background text-destructive">
        <p>Error loading video</p>
      </div>
    );
  }

  return (
    <img
      src={url || "/placeholder.svg"}
      alt="Campaign media"
      className="w-full h-full object-cover rounded-md"
      loading="lazy"
      onLoad={() => setIsLoading(false)}
    />
  );
};

// DynamicCarousel Component: Typesafe with explicit props and memoization
const DynamicCarousel: React.FC<DynamicCarouselProps> = ({ campaign }) => {
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true }, [
    AutoPlay({
      delay: 4000,
      stopOnInteraction: false,
      stopOnMouseEnter: false,
      rootNode: (emblaRoot: any) => emblaRoot.parentElement,
    }),
  ]);

  useEffect(() => {
    if (emblaApi) {
      emblaApi.reInit();
    }
  }, [emblaApi]);

  // Handle case where there are no media items
  if (!campaign.mediaHashes || campaign.mediaHashes.length === 0) {
    return (
      <div className="flex items-center justify-center h-[500px] bg-background rounded-xl shadow-lg border border-border">
        <p className="text-lg text-muted-foreground font-roboto-mono">
          No media available
        </p>
      </div>
    );
  }

  return (
    <div className="relative rounded-xl overflow-hidden">
      <div className="overflow-hidden" ref={emblaRef}>
        <div className="flex">
          {campaign.mediaHashes.map((hash: string) => {
            const mediaUrl = `https://gateway.pinata.cloud/ipfs/${hash}`;
            return (
              <div key={hash} className="flex-[0_0_100%] min-w-0 relative">
                <div className="flex items-center justify-center h-[500px] rounded-xl bg-muted/20">
                  <Media url={mediaUrl} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
        {campaign.mediaHashes.map((hash, index) => {
          const mediaUrl = `https://gateway.pinata.cloud/ipfs/${hash}`;
          return (
            <div
              key={index}
              className="flex-[0_0_auto] w-[100px] h-[80px] cursor-pointer rounded-lg border-2 border-transparent hover:border-primary transition-all duration-300 overflow-hidden"
              onClick={() => emblaApi?.scrollTo(index)}
            >
              <Media url={mediaUrl} />
            </div>
          );
        })}
      </div>
    </div>
  );
};

// Main CampaignDetails Component
export default function CampaignDetails() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [escrowBalance, setEscrowBalance] = useState<string>("0");
  const [contributors, setContributors] = useState<string[]>([]);
  const [contributions, setContributions] = useState<string[]>([]);
  const [refunded, setRefunded] = useState<boolean[]>([]);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [contribution, setContribution] = useState<string>("");
  const [contributorName, setContributorName] = useState<string>("");
  const [contributeLoading, setContributeLoading] = useState<boolean>(false);
  const [showSuccess, setShowSuccess] = useState<boolean>(false);
  const [lastTxHash, setLastTxHash] = useState<string>("");
  const [refundLoading, setRefundLoading] = useState<boolean>(false);
  const [releaseLoading, setReleaseLoading] = useState<boolean>(false);
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null);
  const [reviewStatus, setReviewStatus] = useState<string | undefined>(undefined);
  const [reviewRejectionReason, setReviewRejectionReason] = useState<string | undefined>(
    undefined
  );

  const fetchData = async () => {
    try {
      const contract = await getContract();
      const [
        creator,
        title,
        description,
        goal,
        deadline,
        totalFunds,
        status,
        fundsReleased,
        category,
        mediaHashes,
        escrow,
      ] = await contract.getCampaign(Number(id));

      const fetchedContributors: string[] = await contract.getContributors(
        Number(id)
      );
      const fetchedContributions: string[] = await Promise.all(
        fetchedContributors.map(async (contributor: string) => {
          const contribution = await contract.getContribution(
            Number(id),
            contributor
          );
          return contribution.toString();
        })
      );
      const fetchedRefunded: boolean[] = await Promise.all(
        fetchedContributors.map(async (contributor: string) => {
          return await contract.isRefunded(Number(id), contributor);
        })
      );

      const escrowContract = await getEscrowContract(escrow);
      const balance = await escrowContract.getBalance();
      setEscrowBalance(ethers.formatEther(balance));

      setCampaign({
        creator,
        title,
        description,
        goal: goal.toString(),
        deadline: Number(deadline),
        totalFunds: totalFunds.toString(),
        status: Number(status),
        fundsReleased,
        category: Number(category),
        mediaHashes,
        escrow,
      });
      setContributors(fetchedContributors);
      setContributions(fetchedContributions);
      setRefunded(fetchedRefunded);

      const storedAddress = localStorage.getItem("walletAddress");
      if (storedAddress) {
        setWalletAddress(storedAddress);
      } else {
        const address = await connectWallet();
        setWalletAddress(address);
        localStorage.setItem("walletAddress", address);
      }

      try {
        const kycRes = await fetch("/api/kyc");
        const kycJson = await kycRes.json();
        const sm = (kycJson.statusMap || {}) as Record<string, string>;
        const rr = (kycJson.rejectionReasons || {}) as Record<string, string>;
        setReviewStatus(sm[String(id)]);
        setReviewRejectionReason(rr[String(id)]);
      } catch {
        setReviewStatus(undefined);
        setReviewRejectionReason(undefined);
      }
    } catch (error) {
      console.error("Error fetching campaign details:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();

    const setupEventListeners = async () => {
      const contract = await getContract();
      contract.on(
        "CampaignStatusUpdated",
        (campaignId: ethers.BigNumberish, newStatus: ethers.BigNumberish) => {
          if (Number(campaignId) === Number(id)) fetchData();
        }
      );
      contract.on(
        "Refunded",
        (
          campaignId: ethers.BigNumberish,
          contributor: string,
          amount: ethers.BigNumberish
        ) => {
          if (Number(campaignId) === Number(id)) fetchData();
        }
      );
      contract.on(
        "Contributed",
        (
          campaignId: ethers.BigNumberish,
          contributor: string,
          amount: ethers.BigNumberish
        ) => {
          if (Number(campaignId) === Number(id)) fetchData();
        }
      );
      contract.on(
        "FundsReleased",
        (
          campaignId: ethers.BigNumberish,
          creator: string,
          amount: ethers.BigNumberish
        ) => {
          if (Number(campaignId) === Number(id)) fetchData();
        }
      );
    };

    setupEventListeners();
    const pollingInterval = setInterval(fetchData, 5000);
    return () => clearInterval(pollingInterval);
  }, [id]);

  const contribute = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const contributionValue = Number(contribution);
    if (!contribution || isNaN(contributionValue) || contributionValue <= 0) {
      toast.error("Please enter a valid positive number for contribution.", {});
      return;
    }
    setContributeLoading(true);
    try {
      const contract = await getContract();
      const tx = await contract.contribute(Number(id), {
        value: ethers.parseEther(contribution),
      });
      await tx.wait();
      toast.success("Contribution Successful", {});
      setContribution("");
      setLastTxHash(String(tx.hash));
      setShowSuccess(true);
      await fetchData();
    } catch (error) {
      console.error("Error contributing:", error);
      toast.error("Failed to contribute", {});
    } finally {
      setContributeLoading(false);
    }
  };

  const refund = async () => {
    setRefundLoading(true);
    try {
      const contract = await getContract();
      const tx = await contract.refund(Number(id), { gasLimit: 1000000 });
      await tx.wait();
      toast.success("Refund requested successfully!", {});
      await fetchData();
    } catch (error: any) {
      console.error("Error refunding:", error);
      toast.error("Failed to refund: " + (error.reason || error.message), {});
    } finally {
      setRefundLoading(false);
    }
  };

  const releaseFunds = async () => {
    setReleaseLoading(true);
    try {
      const contract = await getContract();
      const tx = await contract.releaseFunds(Number(id), { gasLimit: 1000000 });
      await tx.wait();
      toast.success("Funds released successfully", {});
      await fetchData();
    } catch (error: any) {
      console.error("Error releasing funds:", error);
      toast.error(
        "Failed to release funds: " + (error.reason || error.message),
        {}
      );
    } finally {
      setReleaseLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedAddress(text);
    setTimeout(() => setCopiedAddress(null), 2000);
    toast.success("Address copied to clipboard", {});
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center">
          <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-primary mb-4"></div>
          <p className="text-lg">Loading campaign details...</p>
        </div>
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <div className="bg-card p-8 rounded-xl shadow-lg text-center border border-border">
          <h2 className="text-2xl font-bold mb-4">Campaign Not Found</h2>
          <p className="mb-6 text-muted-foreground">
            The campaign you are looking for does not exist or has been removed.
          </p>
          <Button
            onClick={() => router.push("/")}
            variant="outline"
          >
            Back to Campaigns
          </Button>
        </div>
      </div>
    );
  }

  const isPubliclyApproved = reviewStatus === "APPROVED";
  const isCampaignCreator =
    !!walletAddress &&
    walletAddress.toLowerCase() === campaign.creator.toLowerCase();

  if (!isPubliclyApproved && !isCampaignCreator) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground px-4">
        <div className="bg-card p-8 rounded-xl shadow-lg text-center border border-border max-w-md">
          <Shield className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
          <h2 className="text-2xl font-bold mb-4 font-outfit">Not listed yet</h2>
          <p className="mb-6 text-muted-foreground">
            This fundraiser is awaiting admin verification. Once approved, it will appear on the main page
            and accept donations.
          </p>
          <Button onClick={() => router.push("/")} variant="outline">
            Back to home
          </Button>
        </div>
      </div>
    );
  }

  const progress = Math.min(
    (Number(campaign.totalFunds) / Number(campaign.goal)) * 100,
    100
  );

  // Status styles
  const statusBadge =
    campaign.status === 0
      ? "bg-primary text-primary-foreground" // Active
      : campaign.status === 1
        ? "bg-secondary text-secondary-foreground" // Completed
        : "bg-destructive text-destructive-foreground"; // Failed/Refunded

  const statusText =
    campaign.status === 0
      ? "Active"
      : campaign.status === 1
        ? "Completed"
        : campaign.status === 2
          ? "Failed"
          : "Refunded";

  const canRelease =
    campaign.status === 1 &&
    !campaign.fundsReleased &&
    walletAddress?.toLowerCase() === campaign.creator.toLowerCase();

  const canRefund =
    campaign.status === 2 && contributions.some((c) => BigInt(c) > 0);

  const isContributor = walletAddress && contributors.includes(walletAddress);

  const contributeDisabled =
    contributeLoading || campaign?.status !== 0 || !isPubliclyApproved;
  const releaseDisabled = releaseLoading || !canRelease;
  const refundDisabled =
    refundLoading ||
    !canRefund ||
    (isContributor &&
      refunded[contributors.indexOf(walletAddress)] !== undefined
      ? refunded[contributors.indexOf(walletAddress)]
      : false);

  const timeLeft = campaign.deadline * 1000 - Date.now();
  const daysLeft = Math.max(0, Math.floor(timeLeft / (1000 * 60 * 60 * 24)));
  const hoursLeft = Math.max(
    0,
    Math.floor((timeLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
  );

  return (
    <div className="min-h-screen bg-background text-foreground py-8 px-4 md:py-12 md:px-6">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mb-8"
        >
          <Button
            onClick={() => router.push("/")}
            variant="ghost"
            className="flex items-center gap-2 transition-colors hover:bg-muted"
          >
            <ArrowLeft size={18} /> Back to Campaigns
          </Button>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          {isCampaignCreator && !isPubliclyApproved && (
            <div
              className={`mb-6 rounded-xl border p-4 text-sm ${
                reviewStatus === "REJECTED"
                  ? "border-destructive/50 bg-destructive/5 text-destructive"
                  : "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-100"
              }`}
            >
              <p className="font-semibold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                {reviewStatus === "REJECTED"
                  ? "Verification rejected"
                  : "Awaiting admin verification"}
              </p>
              <p className="mt-1 opacity-90">
                {reviewStatus === "REJECTED"
                  ? "You can upload new documents from your dashboard and resubmit for review."
                  : "Donors cannot see or fund this page until an admin approves your documents."}
              </p>
              {reviewStatus === "REJECTED" && reviewRejectionReason && (
                <p className="mt-3 text-sm font-medium border-t border-destructive/20 pt-3">
                  Reason: {reviewRejectionReason}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Left Column - Media */}
            <div className="lg:col-span-2">
              <div className="rounded-xl p-[2px] bg-gradient-to-tr from-primary to-secondary shadow-sm">
                <Card className="bg-card border-none shadow-none rounded-xl overflow-hidden">
                  <CardContent className="p-0">
                    <DynamicCarousel campaign={campaign} />
                  </CardContent>
                </Card>
              </div>
            </div>

            {/* Right Column - Details */}
            <div className="lg:col-span-1">
              <div className="rounded-xl p-[2px] bg-gradient-to-tr from-primary to-secondary h-full shadow-sm">
                <Card className="bg-card border-none shadow-none rounded-xl overflow-hidden h-full">
                  <CardHeader className="pb-4 border-b border-border/50">
                    <div className="flex justify-between items-start mb-2 gap-2">
                      <h1 className="text-2xl md:text-3xl font-bold font-outfit leading-tight text-foreground">
                        {campaign.title}
                      </h1>
                      <Badge className={`${statusBadge} whitespace-nowrap`}>{statusText}</Badge>
                    </div>
                    <div className="flex items-center text-muted-foreground text-sm gap-2 flex-wrap">
                      <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">
                        {["Health", "Education", "Economy", "Accident", "Other"][campaign.category]}
                      </Badge>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div
                              className="flex items-center cursor-pointer hover:text-primary transition-colors"
                              onClick={() => copyToClipboard(campaign.creator)}
                            >
                              <span className="mr-1">By</span>
                              <span className="font-mono font-medium">
                                {campaign.creator.slice(0, 6)}...
                                {campaign.creator.slice(-4)}
                              </span>
                              <Copy
                                size={12}
                                className="ml-1 opacity-70"
                              />
                            </div>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Click to copy creator address</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-6 pt-6">
                    <div className="bg-muted/30 rounded-lg p-4 border border-border">
                      <DescriptionSection description={campaign.description} />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-muted/10 border border-border rounded-lg p-3 flex flex-col items-center">
                        <TokenETH
                          className="h-8 w-8 text-primary mb-1"
                          variant="mono"
                        />
                        <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Target</p>
                        <p className="text-lg font-bold text-foreground">
                          {ethers.formatEther(BigInt(campaign.goal))} ETH
                        </p>
                      </div>
                      <div className="bg-muted/10 border border-border rounded-lg p-3 flex flex-col items-center">
                        <TokenETH
                          className="h-8 w-8 text-secondary mb-1"
                          variant="mono"
                        />
                        <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Raised</p>
                        <p className="text-lg font-bold text-foreground">
                          {ethers.formatEther(BigInt(campaign.totalFunds))} ETH
                        </p>
                      </div>
                    </div>

                    {/* Campaign Info */}
                    <div className="bg-card border border-border rounded-lg p-4 shadow-sm">
                      <h3 className="text-sm font-semibold mb-3 border-b border-border pb-2">Campaign Details</h3>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between items-center"><span className="text-muted-foreground">Deadline</span><span className="font-medium">{new Date(campaign.deadline * 1000).toLocaleDateString()}</span></div>
                        <div className="flex justify-between items-center"><span className="text-muted-foreground">Goal</span><span className="font-medium">{ethers.formatEther(BigInt(campaign.goal))} ETH</span></div>
                        <div className="flex justify-between items-center"><span className="text-muted-foreground">Escrow</span>
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="font-mono text-xs cursor-pointer hover:text-primary truncate max-w-[100px]" onClick={() => copyToClipboard(campaign.escrow)}>{campaign.escrow}</span>
                              </TooltipTrigger>
                              <TooltipContent><p>Escrow Address</p></TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-sm font-medium text-muted-foreground">
                          Fundraising Progress
                        </span>
                        <span className="text-sm font-bold text-primary">
                          {progress.toFixed(1)}%
                        </span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-3 overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${progress}%` }}
                          transition={{ duration: 1, ease: "easeOut" }}
                          className="h-full bg-primary rounded-full"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-muted/20 rounded-lg p-3 flex items-center gap-3 border border-border">
                        <Calendar className="h-5 w-5 text-primary" />
                        <div>
                          <p className="text-[10px] text-muted-foreground uppercase font-bold">End Date</p>
                          <p className="text-xs font-medium">
                            {new Date(
                              campaign.deadline * 1000
                            ).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="bg-muted/20 rounded-lg p-3 flex items-center gap-3 border border-border">
                        <Clock className="h-5 w-5 text-orange-500" />
                        <div>
                          <p className="text-[10px] text-muted-foreground uppercase font-bold">Time Left</p>
                          <p className="text-xs font-medium">
                            {campaign.status === 0
                              ? `${daysLeft}d ${hoursLeft}h`
                              : "Ended"}
                          </p>
                        </div>
                      </div>
                    </div>

                    {campaign.status === 0 && isPubliclyApproved && (
                      <form onSubmit={contribute} className="space-y-3 pt-2">
                        <div className="flex flex-col gap-3">
                          <Input
                            type="text"
                            value={contributorName}
                            onChange={(e) => setContributorName(e.target.value)}
                            placeholder="Your Name (Optional)"
                            className="bg-background border-input focus:ring-primary/20"
                          />
                          <div className="flex gap-2">
                            <Input
                              type="number"
                              step="0.01"
                              min={0}
                              value={contribution}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                if (val >= 0 || e.target.value === "") setContribution(e.target.value);
                              }}
                              onKeyDown={(e) => ["-", "e"].includes(e.key) && e.preventDefault()}
                              placeholder="Amount (ETH)"
                              className="bg-background border-input focus:ring-primary/20 font-mono"
                              required
                            />
                            <Button
                              type="submit"
                              disabled={contributeDisabled}
                              className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-6 shadow-sm"
                            >
                              {contributeLoading ? "Processing..." : "Donate"}
                            </Button>
                          </div>
                        </div>
                      </form>
                    )}

                    {canRelease && (
                      <Button
                        onClick={releaseFunds}
                        disabled={releaseDisabled}
                        variant="outline"
                        className="w-full border-primary/20 hover:bg-primary/5 text-primary"
                      >
                        {releaseLoading ? "Releasing..." : "Release Funds"}
                      </Button>
                    )}

                    {canRefund && (
                      <Button
                        onClick={refund}
                        disabled={refundDisabled}
                        variant="destructive"
                        className="w-full"
                      >
                        {refundLoading ? "Refunding..." : "Request Refund"}
                      </Button>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>

          {/* Contributors Section */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="mt-12"
          >
            <Card className="bg-card border-border shadow-sm rounded-xl overflow-hidden">
              <CardHeader className="border-b border-border bg-muted/20">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-primary" />
                  <h2 className="text-xl font-bold font-outfit">Community Contributors</h2>
                </div>
              </CardHeader>
              <CardContent className="p-6">
                {contributors.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {contributors.map((contributor: string, index: number) => (
                      <motion.div
                        key={contributor}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, delay: index * 0.05 }}
                      >
                        <div className="bg-background rounded-lg p-4 border border-border hover:border-primary/50 transition-colors shadow-sm flex flex-col gap-2">
                          <div className="flex justify-between items-center">
                            <div className="flex items-center gap-2">
                              <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
                              <span className="text-sm font-bold text-foreground font-mono">
                                {ethers.formatEther(BigInt(contributions[index] || "0"))} ETH
                              </span>
                            </div>
                            {refunded[index] && (
                              <Badge variant="secondary" className="text-[10px]">Refunded</Badge>
                            )}
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-border/50">
                            <div className="truncate text-xs text-muted-foreground font-mono max-w-[70%]" title={contributor}>
                              {contributor}
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 rounded-full hover:bg-muted"
                              onClick={() => copyToClipboard(contributor)}
                            >
                              <Copy size={12} className="text-muted-foreground" />
                            </Button>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 bg-muted/10 rounded-xl border border-dashed border-border">
                    <Heart className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                    <p className="text-muted-foreground font-medium">
                      No contributors yet. <br />Be the first to spark change!
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>

          {/* Escrow Information */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="mt-8"
          >
            {/* Optional: Add Escrow Details here if needed, or keep it minimal as handled in the main card */}
          </motion.div>
        </motion.div>
      </div>

      {showSuccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.25 }}
            className="bg-card text-card-foreground rounded-2xl shadow-2xl border border-border w-[90%] max-w-md p-6"
          >
            <div className="flex items-center mb-4">
              <div className="h-12 w-12 rounded-full bg-primary/20 flex items-center justify-center mr-4">
                <ShieldCheck className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h3 className="text-xl font-bold font-outfit">Donation Successful!</h3>
                <p className="text-sm text-muted-foreground">Your impact has been recorded.</p>
              </div>
            </div>

            <div className="text-sm bg-muted/30 border border-border rounded-xl p-4 mb-6 space-y-2">
              <div className="flex justify-between"><span className="text-muted-foreground">Campaign</span><span className="font-semibold text-right truncate w-40">{campaign?.title}</span></div>
              {contributorName && (
                <div className="flex justify-between"><span className="text-muted-foreground">Donor</span><span className="font-medium">{contributorName}</span></div>
              )}
              <div className="flex justify-between"><span className="text-muted-foreground">Amount</span><span className="font-bold text-primary">{contribution || contributions.find((c) => c) ? ethers.formatEther(BigInt(contributions.find((c) => c) || "0")) : "—"} ETH</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Tx Hash</span><span className="font-mono text-xs truncate max-w-[120px] bg-background px-1 rounded border border-border" title={lastTxHash}>{lastTxHash}</span></div>
            </div>

            <div className="flex gap-3 justify-end">
              <Button variant="outline" onClick={() => setShowSuccess(false)}>Close</Button>
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90" onClick={() => {
                try {
                  const w = window.open('', '_blank', 'width=800,height=900');
                  if (w) {
                    const now = new Date();
                    w.document.open();
                    w.document.write(`<!doctype html><html><head><title>Donation Receipt</title><style>body{font-family:'Segoe UI',system-ui,sans-serif;padding:40px;color:#1e293b;line-height:1.5}.card{border:1px solid #e2e8f0;border-radius:16px;padding:32px;max-width:600px;margin:0 auto;box-shadow:0 10px 15px -3px rgba(0,0,0,0.1)}.header{text-align:center;margin-bottom:32px;border-bottom:1px solid #e2e8f0;padding-bottom:16px}.header h1{color:#0f172a;margin:0;font-size:24px}.row{display:flex;justify-content:space-between;margin:12px 0;padding:8px 0;border-bottom:1px dashed #e2e8f0}.label{color:#64748b;font-weight:500}.val{font-weight:600;color:#0f172a}.val.highlight{color:#10b981}.footer{margin-top:32px;text-align:center;font-size:12px;color:#94a3b8}</style></head><body><div class="card"><div class="header"><h1>Donation Receipt</h1><p>CrowdFundX Charity</p></div><div class="row"><div class="label">Campaign</div><div class="val">${campaign?.title || ''}</div></div>${contributorName ? `<div class="row"><div class="label">Donor Name</div><div class="val">${contributorName}</div></div>` : ''}<div class="row"><div class="label">Amount</div><div class="val highlight">${contribution || ''} ETH</div></div><div class="row"><div class="label">Date</div><div class="val">${now.toLocaleDateString()} ${now.toLocaleTimeString()}</div></div><div class="row"><div class="label">Transaction ID</div><div class="val" style="font-family:monospace;font-size:11px">${lastTxHash}</div></div><div class="footer">Thank you for your generosity. Using blockchain for transparent giving.</div></div><script>window.print();window.onafterprint=()=>window.close();</script></body></html>`);
                    w.document.close();
                  }
                } catch (e) { }
              }}>Print Receipt</Button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
