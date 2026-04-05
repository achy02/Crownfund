"use client";
import Link from "next/link";
import CampaignList from "@/components/CampaignList";
import CreateCampaignSheet from "@/components/CreateCampaignForm";
import HowItWorks from "@/components/HowItWorks";
import { Button } from "@/components/ui/button";
import { connectWallet } from "@/lib/contract";
import { AnimatePresence, motion } from "motion/react";
import { Heart, Loader2, Globe, ShieldCheck, LayoutDashboard } from "lucide-react";
import Image from "next/image";
import type React from "react";
import { useEffect, useState } from "react";
import { Slide, toast } from "react-toastify";

// Charity Quotes
const QUOTES = [
  "We make a living by what we get, but we make a life by what we give.",
  "Charity sees the need, not the cause.",
  "No one has ever become poor by giving.",
  "The simplest acts of kindness are by far more powerful than a thousand heads bowing in prayer.",
  "Happiness doesn't result from what we get, but from what we give.",
];

const App: React.FC = () => {
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [currentQuoteIndex, setCurrentQuoteIndex] = useState(0);

  // Rotate quotes
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentQuoteIndex((prev) => (prev + 1) % QUOTES.length);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  // Retrieve stored wallet address on mount
  useEffect(() => {
    const storedAddress = localStorage.getItem("walletAddress");
    if (storedAddress) {
      setWalletAddress(storedAddress);
    }
  }, []);

  // Listen for wallet account changes
  useEffect(() => {
    if (window.ethereum) {
      const handleAccountsChanged = (accounts: string[]) => {
        if (accounts.length === 0) {
          setWalletAddress(null);
          localStorage.removeItem("walletAddress");
          toast.info("Wallet disconnected or locked", { position: "bottom-right", theme: "light" });
        } else {
          setWalletAddress(accounts[0]);
          localStorage.setItem("walletAddress", accounts[0]);
          toast.success("Wallet unlocked", { position: "bottom-right", theme: "light" });
        }
      };

      window.ethereum.on("accountsChanged", handleAccountsChanged);
      return () => {
        window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
      };
    }
  }, []);

  const handleConnectWallet = async () => {
    setIsConnecting(true);
    try {
      const address = await connectWallet();
      setWalletAddress(address);
      localStorage.setItem("walletAddress", address);
      toast.success("Wallet connected successfully", { position: "bottom-right", theme: "light" });
    } catch (error) {
      console.error("Error connecting wallet:", error);
      toast.error("Failed to connect wallet.", { position: "bottom-right", theme: "light" });
    } finally {
      setIsConnecting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-primary/20">
      {/* Navbar */}
      <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/80 backdrop-blur-md">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 select-none">
            <div className="bg-primary/10 p-2 rounded-full">
              <Heart className="w-5 h-5 text-primary fill-current" />
            </div>
            <h1 className="text-xl font-bold tracking-tight font-outfit text-foreground">
              CrowdFund<span className="text-primary">X</span>
            </h1>
          </div>
          <div className="flex items-center gap-4">
            {!walletAddress ? (
              <Button
                onClick={handleConnectWallet}
                disabled={isConnecting}
                className="bg-primary hover:bg-primary/90 text-primary-foreground font-medium transition-colors shadow-sm rounded-full px-6"
              >
                {isConnecting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Connecting...
                  </>
                ) : (
                  "Connect Wallet"
                )}
              </Button>
            ) : (
              <div className="flex items-center gap-4">
                <Link href="/dashboard">
                  <Button variant="ghost" className="font-outfit font-medium hover:bg-muted">
                    Dashboard
                  </Button>
                </Link>
                <div className="flex items-center space-x-2 bg-secondary/5 px-4 py-2 rounded-full border border-secondary/20 shadow-sm">
                  <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></div>
                  <span className="text-sm font-medium text-foreground/80 font-mono">
                    {walletAddress.slice(0, 6)}...{walletAddress.slice(-4)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-16 pb-24 lg:pt-32 lg:pb-40">
        <div className="absolute inset-0 -z-10">
          <div className="absolute top-0 right-0 -mr-20 -mt-20 w-96 h-96 rounded-full bg-primary/10 blur-3xl"></div>
          <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-80 h-80 rounded-full bg-secondary/10 blur-3xl"></div>
        </div>

        <div className="container mx-auto px-4 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="inline-block py-1 px-3 bg-primary/10 text-primary text-sm font-semibold rounded-full mb-6 border border-primary/20">
              Empowering Communities Together
            </span>
            <h1 className="text-5xl md:text-7xl font-bold font-outfit mb-8 leading-tight tracking-tight text-foreground">
              Fund the Future,<br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-secondary">
                Ignite Hope.
              </span>
            </h1>
          </motion.div>

          <div className="h-24 md:h-20 mb-10 flex items-center justify-center">
            <AnimatePresence mode="wait">
              <motion.p
                key={currentQuoteIndex}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.5 }}
                className="text-xl md:text-2xl text-muted-foreground font-light italic max-w-2xl mx-auto"
              >
                "{QUOTES[currentQuoteIndex]}"
              </motion.p>
            </AnimatePresence>
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-4 flex-wrap"
          >
            {walletAddress ? (
              <CreateCampaignSheet />
            ) : (
              <Button
                onClick={handleConnectWallet}
                className="h-14 px-8 text-lg rounded-full bg-foreground text-background hover:bg-foreground/90 transition-transform hover:scale-105 active:scale-95 shadow-lg"
              >
                Start Your Journey
              </Button>
            )}
            <Button
              variant="outline"
              className="h-14 px-8 text-lg rounded-full border-2 border-border hover:bg-secondary/5 text-foreground hover:text-primary transition-colors shadow-sm inline-flex items-center gap-2"
              asChild
            >
              <Link href="/dashboard">
                <LayoutDashboard className="h-5 w-5" />
                Dashboard
              </Link>
            </Button>
            <HowItWorks />
          </motion.div>

          <div className="mt-16 flex justify-center gap-12 text-muted-foreground/50">
            <div className="flex flex-col items-center gap-2">
              <Globe className="w-8 h-8" />
              <span className="text-sm font-semibold uppercase tracking-wider">Global Reach</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <ShieldCheck className="w-8 h-8" />
              <span className="text-sm font-semibold uppercase tracking-wider">Secure & Transparent</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <Heart className="w-8 h-8" />
              <span className="text-sm font-semibold uppercase tracking-wider">Community Driven</span>
            </div>
          </div>
        </div>
      </section>

      {/* Campaigns Section */}
      <main className="container mx-auto px-4 pb-20">
        <CampaignList />
      </main>

      {/* Footer */}
      <footer className="border-t border-border mt-12 py-12 bg-muted/30">
        <div className="container mx-auto px-4 text-center">
          <div className="flex items-center justify-center gap-2 mb-6 opacity-80">
            <Heart className="w-6 h-6 text-primary fill-current" />
            <h2 className="text-2xl font-bold font-outfit text-foreground">CrowdFundX</h2>
          </div>
          <p className="text-muted-foreground max-w-md mx-auto mb-8">
            Decentralized crowdfunding platform built for transparency, trust, and global impact. Join us in making a difference.
          </p>
          <div className="text-sm text-muted-foreground/60 flex flex-col items-center gap-2">
            <span>&copy; {new Date().getFullYear()} CrowdFundX. All rights reserved.</span>
            <Link href="/admin" className="text-xs hover:text-foreground opacity-50 hover:opacity-100 transition-opacity">
              Admin Access
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
