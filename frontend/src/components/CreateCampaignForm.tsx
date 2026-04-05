"use client";

import type React from "react";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  CROWDFUNDING_CONTRACT_ADDRESS,
  getContract,
} from "@/lib/contract";
import { ethers } from "ethers";
import { CloudUpload, Video, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export default function CreateCampaignSheet() {
  const router = useRouter();
  const [title, setTitle] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [goal, setGoal] = useState<string>("");
  const [duration, setDuration] = useState<string>("");
  const [category, setCategory] = useState<string>("Health");
  const [files, setFiles] = useState<File[]>([]);
  const [aadharFile, setAadharFile] = useState<File | null>(null);
  const [legitimacyFile, setLegitimacyFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [submittedModalOpen, setSubmittedModalOpen] = useState(false);

  // Filter to allow only images and videos
  const filterFiles = (files: File[]) =>
    files.filter(
      (file) => file.type.startsWith("image/") || file.type.startsWith("video/")
    );

  // Handle file selection via input
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const validFiles = filterFiles(Array.from(e.target.files));
      setFiles(validFiles);
    }
  };

  // Handle drag-and-drop file uploads
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files) {
      const validFiles = filterFiles(Array.from(e.dataTransfer.files));
      setFiles(validFiles);
    }
  };

  // Upload files to Pinata and return IPFS hashes
  const uploadFilesToPinata = async (files: File[]): Promise<string[]> => {
    if (files.length === 0) return [];

    const formData = new FormData();
    files.forEach((file) => {
      formData.append("files", file);
    });

    try {
      const response = await fetch("/api/uploadToPinata", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Failed to upload files to Pinata");
      }

      const data = await response.json();
      return data.ipfsHashes;
    } catch (error) {
      console.error("Error uploading files:", error);
      throw error;
    }
  };

  const uploadSingleToPinata = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append("files", file);
    const response = await fetch("/api/uploadToPinata", {
      method: "POST",
      body: formData,
    });
    if (!response.ok) throw new Error("Failed to upload document");
    const data = await response.json();
    return data.ipfsHashes[0] as string;
  };

  const hashToGatewayUrl = (hash: string) =>
    `https://gateway.pinata.cloud/ipfs/${hash}`;

  /** Avoid `tx.wait()` when MetaMask caches a stale block number (e.g. Hardhat reset → "invalid block tag 4"). */
  const waitForReceipt = async (provider: ethers.Provider, txHash: string) => {
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline) {
      const receipt = await provider.getTransactionReceipt(txHash);
      if (receipt) return receipt;
      await new Promise((r) => setTimeout(r, 400));
    }
    throw new Error(
      "Transaction was not mined in time. Check Hardhat is running and try again."
    );
  };

  const campaignIdFromReceipt = (
    receipt: ethers.TransactionReceipt,
    iface: ethers.Interface
  ): number | null => {
    const fragment = iface.getEvent("CampaignCreated");
    if (!fragment) return null;
    const topic0 = fragment.topicHash;
    const target = CROWDFUNDING_CONTRACT_ADDRESS.toLowerCase();
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== target) continue;
      if (log.topics[0] !== topic0 || !log.topics[1]) continue;
      return Number(BigInt(log.topics[1]));
    }
    return null;
  };

  // Handle campaign creation submission
  const handleSubmit = async () => {
    if (!title || !description || Number(goal) <= 0 || Number(duration) <= 0) {
      toast.error("Please fill in all fields correctly.", {});
      return;
    }
    if (!aadharFile || !legitimacyFile) {
      toast.error(
        "Please upload your self-attested Aadhaar copy and a legitimacy document (e.g. hospital bill).",
        {}
      );
      return;
    }
    setLoading(true);
    try {
      const mediaHashes = await uploadFilesToPinata(files);
      const [aadharHash, proofHash] = await Promise.all([
        uploadSingleToPinata(aadharFile),
        uploadSingleToPinata(legitimacyFile),
      ]);
      const aadharDocumentUrl = hashToGatewayUrl(aadharHash);
      const legitimacyProofUrl = hashToGatewayUrl(proofHash);

      // Duration in seconds as expected by the contract
      const durationInSeconds = Number(duration) * 24 * 60 * 60;

      const contract = await getContract();
      const runner = contract.runner;
      const provider =
        runner && "provider" in runner && runner.provider
          ? runner.provider
          : new ethers.BrowserProvider(window.ethereum);
      const categoryIndex = ["Health", "Education", "Economy", "Accident", "Other"].indexOf(category);
      if (categoryIndex < 0) {
        throw new Error("Invalid category selected.");
      }

      const deployedCode = await provider.getCode(CROWDFUNDING_CONTRACT_ADDRESS);
      if (!deployedCode || deployedCode === "0x") {
        throw new Error(
          `No contract bytecode at ${CROWDFUNDING_CONTRACT_ADDRESS}. Start Hardhat and run: npx hardhat run scripts/deploy.ts --network localhost`
        );
      }

      // createCampaign deploys a nested Escrow contract; wallets often underestimate gas → Hardhat -32603.
      const createOverrides = { gasLimit: 4_000_000n };

      try {
        await contract.createCampaign.staticCall(
          title,
          description,
          ethers.parseEther(goal),
          durationInSeconds,
          categoryIndex,
          mediaHashes,
          createOverrides
        );
      } catch (simErr: unknown) {
        const msg = simErr instanceof Error ? simErr.message : String(simErr);
        throw new Error(
          `Campaign would fail on-chain: ${msg}. If the contract is not deployed at the configured address, run the deploy script on your local node.`
        );
      }

      const tx = await contract.createCampaign(
        title,
        description,
        ethers.parseEther(goal),
        durationInSeconds,
        categoryIndex,
        mediaHashes,
        createOverrides
      );
      const receipt = await waitForReceipt(provider, tx.hash);
      if (receipt.status === 0) {
        throw new Error("Transaction reverted on-chain.");
      }
      let newCampaignId = campaignIdFromReceipt(receipt, contract.interface);
      if (newCampaignId === null) {
        try {
          const count = await contract.campaignCount({ blockTag: "latest" });
          newCampaignId = Number(count) - 1;
        } catch {
          throw new Error(
            "Could not read new campaign id from receipt. If you restarted Hardhat, reset MetaMask: Settings → Advanced → Clear activity tab data for this network."
          );
        }
      }

      const kycRes = await fetch("/api/kyc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: newCampaignId,
          aadharDocumentUrl,
          legitimacyProofUrl,
        }),
      });
      resetForm();
      setOpen(false);

      if (!kycRes.ok) {
        const err = await kycRes.json().catch(() => ({}));
        console.error("KYC submit failed:", err);
        toast.error(
          "Campaign was created but verification upload failed. Complete documents from your dashboard.",
          {}
        );
      } else {
        setSubmittedModalOpen(true);
      }
    } catch (error) {
      console.error("Error creating campaign:", error);
      const msg =
        error instanceof Error ? error.message : String(error);
      const staleBlock =
        /invalid block tag|block tag|latest block number is/i.test(msg);
      toast.error(
        staleBlock
          ? "Wallet is out of sync with your local node. Restart Hardhat, then in MetaMask: Settings → Advanced → Clear activity tab data (for Localhost), refresh the page, and try again."
          : msg.length < 120
            ? msg
            : "Failed to create campaign. Check the console for details.",
        {}
      );
    } finally {
      setLoading(false);
    }
  };

  // Reset form fields
  const resetForm = () => {
    setTitle("");
    setDescription("");
    setGoal("");
    setDuration("");
    setCategory("Health");
    setFiles([]);
    setAadharFile(null);
    setLegitimacyFile(null);
  };

  // Remove all selected files
  const clearFiles = () => setFiles([]);

  // Handle number input validation
  const handleNumberInput = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    const value = e.target.value;
    // Allow only positive numbers or empty string
    if (
      value === "" ||
      (/^\d*\.?\d*$/.test(value) && Number.parseFloat(value) >= 0)
    ) {
      setter(value);
    }
  };

  return (
    <>
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button className="h-14 px-8 text-lg rounded-full bg-foreground text-background hover:bg-foreground/90 transition-transform hover:scale-105 active:scale-95 shadow-lg flex items-center gap-2">
          <Sparkles className="h-4 w-4" /> Start Your Journey
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-md md:max-w-xl lg:max-w-2xl xl:max-w-3xl bg-background text-foreground border-border overflow-y-auto shadow-2xl">
        <SheetHeader className="mb-6 pt-6">
          <SheetTitle className="text-3xl font-bold font-outfit text-foreground">
            Start a Fundraiser
          </SheetTitle>
          <SheetDescription className="text-muted-foreground text-base">
            Share your story and raise funds for what matters. Upload verification documents; an admin will
            review before your campaign is visible to donors.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 pb-6">
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="title" className="text-foreground font-medium">
                  Campaign Title
                </Label>
                <Input
                  id="title"
                  type="text"
                  placeholder="e.g. Help build a community school"
                  className="bg-background border-input text-foreground focus:ring-2 focus:ring-primary/20 transition-all font-outfit"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="category" className="text-foreground font-medium">
                  Category
                </Label>
                <select
                  id="category"
                  className="w-full h-10 px-3 py-2 bg-background border border-input rounded-md text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option>Health</option>
                  <option>Education</option>
                  <option>Economy</option>
                  <option>Accident</option>
                  <option>Other</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="goal" className="text-foreground font-medium">
                  Goal Target (ETH)
                </Label>
                <div className="relative">
                  <Input
                    id="goal"
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    className="bg-background border-input text-foreground focus:ring-2 focus:ring-primary/20 font-mono pl-8"
                    value={goal}
                    onChange={(e) => handleNumberInput(e, setGoal)}
                  />
                  <span className="absolute left-3 top-2.5 text-muted-foreground text-sm font-semibold">Ξ</span>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="duration" className="text-foreground font-medium">
                  Duration (Days)
                </Label>
                <Input
                  id="duration"
                  type="text"
                  inputMode="numeric"
                  placeholder="30"
                  className="bg-background border-input text-foreground focus:ring-2 focus:ring-primary/20 font-mono"
                  value={duration}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    handleNumberInput(e, setDuration)
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description" className="text-foreground font-medium">
                Story
              </Label>
              <Textarea
                id="description"
                placeholder="Tell your story... Why is this cause important?"
                className="min-h-[150px] bg-background border-input text-foreground focus:ring-2 focus:ring-primary/20 resize-none leading-relaxed"
                value={description}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                  setDescription(e.target.value)
                }
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="aadharUpload" className="text-foreground font-medium">
                  Self-attested Aadhaar copy <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="aadharUpload"
                  type="file"
                  accept="image/*,application/pdf"
                  className="bg-background border-input text-foreground cursor-pointer"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    setAadharFile(f ?? null);
                  }}
                />
                <p className="text-xs text-muted-foreground">
                  Clear scan or photo of your self-attested Aadhaar (image or PDF).
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="proofUpload" className="text-foreground font-medium">
                  Legitimacy proof <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="proofUpload"
                  type="file"
                  accept="image/*,application/pdf"
                  className="bg-background border-input text-foreground cursor-pointer"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    setLegitimacyFile(f ?? null);
                  }}
                />
                <p className="text-xs text-muted-foreground">
                  e.g. hospital bill, fee notice, or other document supporting your fundraiser.
                </p>
              </div>
            </div>

            {/* File Upload Area */}
            <div className="space-y-2">
              <Label className="text-foreground font-medium">Campaign Media</Label>
              <div
                className="w-full p-8 border-2 border-dashed border-muted-foreground/20 rounded-xl bg-muted/5 flex flex-col items-center justify-center cursor-pointer hover:bg-muted/10 transition-colors group"
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
              >
                <input
                  type="file"
                  multiple
                  accept="image/*, video/*"
                  className="hidden"
                  id="fileUpload"
                  onChange={handleFileChange}
                />
                <label
                  htmlFor="fileUpload"
                  className="text-center cursor-pointer flex flex-col items-center"
                >
                  <div className="bg-background p-3 rounded-full shadow-sm mb-3 group-hover:scale-110 transition-transform">
                    <CloudUpload className="w-6 h-6 text-primary" />
                  </div>
                  <p className="text-sm font-medium text-foreground">
                    Click to upload or drag and drop
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    SVG, PNG, JPG or GIF (max. 800x400px)
                  </p>
                </label>
              </div>
            </div>
          </div>

          {/* File Previews */}
          {files.length > 0 && (
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <Label className="text-muted-foreground text-xs uppercase tracking-wider font-semibold">
                  Selected Files ({files.length})
                </Label>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFiles}
                  className="text-destructive hover:bg-destructive/10 h-8 px-2 text-xs"
                >
                  Clear All
                </Button>
              </div>
              <div className="flex flex-wrap gap-3 max-h-[200px] overflow-y-auto p-1">
                {files.map((file, index) => {
                  const isImage = file.type.startsWith("image/");
                  return (
                    <div
                      key={index}
                      className="relative group flex flex-col items-center bg-card p-1 rounded-lg border border-border shadow-sm overflow-hidden"
                    >
                      {isImage ? (
                        <img
                          src={URL.createObjectURL(file) || "/placeholder.svg"}
                          alt={file.name}
                          className="w-20 h-20 object-cover rounded-md"
                        />
                      ) : (
                        <div className="w-20 h-20 flex flex-col items-center justify-center bg-muted rounded-md">
                          <Video className="w-6 h-6 text-muted-foreground" />
                          <p className="text-[10px] text-center text-muted-foreground mt-1 truncate max-w-[70px] px-1">
                            {file.name}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Submit Button */}
          <div className="flex justify-end pt-4 border-t border-border">
            <Button
              onClick={handleSubmit}
              disabled={loading}
              className="w-full sm:w-auto px-8 py-6 text-lg bg-primary hover:bg-primary/90 text-primary-foreground rounded-full font-bold shadow-lg shadow-primary/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></span>
                  Launching...
                </span>
              ) : (
                "Submit for review"
              )}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>

    <Dialog open={submittedModalOpen} onOpenChange={setSubmittedModalOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl font-outfit pr-6">
            Submitted for review
          </DialogTitle>
          <DialogDescription className="text-base text-foreground/90 leading-relaxed pt-2">
            Your campaign is submitted for approval. To track the status, kindly go to your dashboard.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-2">
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            onClick={() => setSubmittedModalOpen(false)}
          >
            Close
          </Button>
          <Button
            type="button"
            className="w-full sm:w-auto"
            onClick={() => {
              setSubmittedModalOpen(false);
              router.push("/dashboard");
            }}
          >
            Go to dashboard
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}