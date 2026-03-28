"use client";
import { getContract } from "@/lib/contract";
import type React from "react";

import { ethers } from "ethers";
import { motion } from "motion/react";
import { ArrowRight, Clock, Target, Users, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "./ui/card";
import { Input } from "./ui/input";

interface CampaignProps {
  campaignId: number;
  title: string;
  description: string;
  creator: string;
  goal: string;
  deadline: number;
  totalFunds: string;
  status: number;
  category?: number;
}

const CampaignCard: React.FC<CampaignProps> = ({
  campaignId,
  title,
  description,
  creator,
  goal,
  deadline,
  totalFunds,
  status,
  category,
}) => {
  const router = useRouter();
  const [contribution, setContribution] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [mediaHash, setMediaHash] = useState<string[]>([]);
  const [showReceipt, setShowReceipt] = useState<boolean>(false);
  const [lastTxHash, setLastTxHash] = useState<string>("");
  const [fromAddress, setFromAddress] = useState<string>("");

  useEffect(() => {
    const fetchImages = async () => {
      try {
        const contract = await getContract();
        const { mediaHashes } = await contract.getCampaign(Number(campaignId));
        setMediaHash(mediaHashes);
      } catch (error) {
        console.error("Error fetching images from Pinata:", error);
      }
    };

    fetchImages();
  }, [campaignId]);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const isInteractive =
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLButtonElement;
    if (!isInteractive) {
      router.push(`/campaign/${campaignId}`);
    }
  };

  const contribute = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!contribution || Number(contribution) <= 0) {
      toast.error(
        "Please enter a valid contribution amount greater than 0.",
        {}
      );
      return;
    }
    setLoading(true);
    try {
      const contract = await getContract();
      try {
        const provider = new ethers.BrowserProvider((window as any).ethereum);
        const signer = await provider.getSigner();
        setFromAddress(await signer.getAddress());
      } catch { }
      const tx = await contract.contribute(campaignId, {
        value: ethers.parseEther(contribution),
      });
      await tx.wait();
      toast.success("Contribution Successful", {});
      setLastTxHash(String(tx.hash));
      setShowReceipt(true);
      // Open printable receipt in a new window
      try {
        const receiptWindow = window.open("", "_blank", "width=800,height=900");
        if (receiptWindow) {
          const now = new Date();
          const html = `
            <html>
              <head>
                <title>Contribution Receipt</title>
                <style>
                  body { font-family: Arial, sans-serif; padding: 24px; color: #111827; }
                  .card { border: 1px solid #e5e7eb; border-radius: 12px; padding: 20px; }
                  h1 { font-size: 20px; margin: 0 0 12px; }
                  .row { display: flex; justify-content: space-between; margin: 8px 0; }
                  .label { color: #6b7280; }
                  .val { font-weight: 600; }
                  .footer { margin-top: 20px; font-size: 12px; color: #6b7280; }
                  .title { font-size: 16px; margin-bottom: 4px; }
                </style>
              </head>
              <body>
                <div class="card">
                  <h1>Contribution Receipt</h1>
                  <div class="title">${title}</div>
                  <div class="row"><div class="label">Contributor</div><div class="val">(address will appear in wallet)</div></div>
                  <div class="row"><div class="label">Amount</div><div class="val">${Number(contribution)} ETH</div></div>
                  <div class="row"><div class="label">Date</div><div class="val">${now.toLocaleString()}</div></div>
                  <div class="row"><div class="label">Tx Hash</div><div class="val">${tx.hash}</div></div>
                  <div class="footer">Thank you for supporting this campaign.</div>
                </div>
                <script>window.print(); window.onafterprint = () => window.close();</script>
              </body>
            </html>`;
          receiptWindow.document.open();
          receiptWindow.document.write(html);
          receiptWindow.document.close();
        }
      } catch (_) { }
      setContribution("");
    } catch (error) {
      console.error("Error contributing:", error);
      toast.error("Failed to contribute", {});
    } finally {
      setLoading(false);
    }
  };

  const progress = Math.min((Number(totalFunds) / Number(goal)) * 100, 100);
  const statusText =
    status === 0
      ? "Active"
      : status === 1
        ? "Completed"
        : status === 2
          ? "Failed"
          : "Refunded";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      whileHover={{ y: -5 }}
      className="h-full"
    >
      <Card
        className="h-full flex flex-col w-full bg-card border-border shadow-sm hover:shadow-xl transition-all duration-300 overflow-hidden cursor-pointer group rounded-xl"
        onClick={handleClick}
      >
        <CardHeader className="p-0">
          <div className="relative h-48 overflow-hidden">
            <img
              src={
                mediaHash.length > 0
                  ? `https://gateway.pinata.cloud/ipfs/${mediaHash[0]}`
                  : `https://picsum.photos/seed/${campaignId}/400/300`
              }
              alt={title}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-60"></div>
            <div className="absolute bottom-4 left-4 right-4 text-white">

              <div className="flex items-center gap-1.5 mb-2">
                {typeof category === "number" && (
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider bg-primary/90 text-primary-foreground px-2 py-1 rounded-sm shadow-sm backdrop-blur-sm">
                    {["Health", "Education", "Economy", "Accident", "Other"][category]}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider bg-emerald-500/90 text-white px-2 py-1 rounded-sm shadow-sm backdrop-blur-sm">
                  <ShieldCheck className="w-3 h-3" /> Verified This
                </span>
              </div>
              <h2 className="text-xl font-bold leading-tight font-outfit truncate text-shadow-sm">
                {title}
              </h2>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-5 flex-grow space-y-4 flex flex-col">
          <p className="text-sm text-muted-foreground font-sans line-clamp-2">
            {description}
          </p>

          <div className="mt-auto space-y-3">
            <div className="flex justify-between items-center text-sm font-medium text-foreground/80">
              <div className="flex items-center gap-1.5">
                <Target className="w-4 h-4 text-primary" />
                <span>Goal: {ethers.formatEther(BigInt(goal))} ETH</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-orange-500" />
                <span>{new Date(deadline * 1000).toLocaleDateString()}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold uppercase tracking-wide">
                <span className="text-primary">{progress.toFixed(0)}% Funded</span>
                <span className="text-muted-foreground">{ethers.formatEther(BigInt(totalFunds))} ETH Raised</span>
              </div>
              <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-primary rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 1, ease: "easeOut" }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
              <div className="flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />
                <span>{statusText}</span>
              </div>
              <span className="truncate max-w-[100px]" title={creator}>by {creator.slice(0, 6)}...</span>
            </div>
          </div>
        </CardContent>
        <CardFooter className="p-5 pt-0 mt-auto border-t-0">
          <Button
            onClick={(e) => {
              e.stopPropagation();
              router.push(`/campaign/${campaignId}`);
            }}
            className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-5 rounded-lg shadow-sm transition-all flex items-center justify-center gap-2"
          >
            {status === 0 ? "Donate Now" : "View Details"}
            <ArrowRight className="w-4 h-4" />
          </Button>
        </CardFooter>
      </Card>

      {showReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setShowReceipt(false)}>
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-card text-card-foreground rounded-2xl shadow-2xl w-[90%] max-w-md p-6 border border-border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center mb-4">
              <div className="h-12 w-12 rounded-full bg-green-100 flex items-center justify-center mr-4">
                <svg className="h-6 w-6 text-green-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
              </div>
              <div>
                <h3 className="text-xl font-bold font-outfit">Thank You!</h3>
                <p className="text-sm text-muted-foreground">Your contribution makes a difference.</p>
              </div>
            </div>

            <div className="text-sm bg-muted/50 border border-border rounded-xl p-4 mb-6 space-y-2">
              <div className="flex justify-between"><span className="text-muted-foreground">Campaign</span><span className="font-semibold text-right truncate w-40">{title}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Amount</span><span className="font-bold text-primary">{contribution || "—"} ETH</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Tx Hash</span><span className="font-mono text-xs truncate max-w-[120px] bg-white px-1 rounded border" title={lastTxHash}>{lastTxHash}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Date</span><span>{new Date().toLocaleDateString()}</span></div>
            </div>

            <div className="flex gap-3 justify-end">
              <Button variant="outline" onClick={() => setShowReceipt(false)}>Close</Button>
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90" onClick={() => {
                try {
                  const w = window.open('', '_blank', 'width=800,height=900');
                  if (w) {
                    const now = new Date();
                    w.document.open();
                    w.document.write(`<!doctype html><html><head><title>Contribution Receipt</title><style>body{font-family:'Segoe UI',system-ui,sans-serif;padding:40px;color:#1e293b;line-height:1.5}.card{border:1px solid #e2e8f0;border-radius:16px;padding:32px;max-width:600px;margin:0 auto;box-shadow:0 4px 6px -1px rgba(0,0,0,0.1)}.header{text-align:center;margin-bottom:32px;border-bottom:1px solid #e2e8f0;padding-bottom:16px}.header h1{color:#0f172a;margin:0;font-size:24px}.row{display:flex;justify-content:space-between;margin:12px 0;padding:8px 0;border-bottom:1px dashed #e2e8f0}.label{color:#64748b;font-weight:500}.val{font-weight:600;color:#0f172a}.val.highlight{color:#10b981}.footer{margin-top:32px;text-align:center;font-size:12px;color:#94a3b8}</style></head><body><div class="card"><div class="header"><h1>Contribution Receipt</h1><p>CrowdFundX Charity</p></div><div class="row"><div class="label">Campaign</div><div class="val">${title}</div></div><div class="row"><div class="label">Amount</div><div class="val highlight">${contribution} ETH</div></div><div class="row"><div class="label">Date</div><div class="val">${now.toLocaleDateString()} ${now.toLocaleTimeString()}</div></div><div class="row"><div class="label">Transaction ID</div><div class="val" style="font-family:monospace;font-size:11px">${lastTxHash}</div></div><div class="footer">Thank you for your generosity. This receipt confirms your contribution to the blockchain.</div></div><script>window.print();window.onafterprint=()=>window.close();</script></body></html>`);
                    w.document.close();
                  }
                } catch (e) { }
              }}>Print Receipt</Button>
            </div>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
};

export default CampaignCard;
