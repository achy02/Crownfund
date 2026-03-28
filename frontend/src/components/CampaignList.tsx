"use client";
import { getContract } from "@/lib/contract";
import type React from "react";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import CampaignCard from "./CampaignCard";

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

const CampaignList: React.FC = () => {
  const [ongoingCampaigns, setOngoingCampaigns] = useState<Campaign[]>([]);
  const [pastCampaigns, setPastCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>("All");

  const fetchData = async () => {
    try {
      // Fetch verified IDs first
      const kycRes = await fetch("/api/kyc");
      const kycData = await kycRes.json();
      const verifiedIds = kycData.verifiedCampaigns || [];

      const contract = await getContract();
      const campaignCount = Number(await contract.campaignCount());
      const ongoing: Campaign[] = [];
      const past: Campaign[] = [];

      for (let i = 0; i < campaignCount; i++) {
        // Skip if not verified
        if (!verifiedIds.includes(i)) continue;

        const campaign = await contract.getCampaign(i);
        const campaignData: Campaign = {
          campaignId: i,
          creator: campaign[0],
          title: campaign[1],
          description: campaign[2],
          goal: campaign[3].toString(),
          deadline: Number(campaign[4]),
          totalFunds: campaign[5].toString(),
          status: Number(campaign[6]),
          // fundsReleased: campaign[7]
          category: Number(campaign[8]),
          mediaHashes: campaign[9],
        };

        if (campaignData.status === 0) {
          ongoing.push(campaignData);
        } else {
          past.push(campaignData);
        }
      }

      setOngoingCampaigns(ongoing);
      setPastCampaigns(past);
    } catch (error) {
      console.error("Error fetching campaigns:", error);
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
        (campaignId: number, newStatus: number) => {
          fetchData();
        }
      );
      contract.on(
        "Contributed",
        (campaignId: number, contributor: string, amount: string) => {
          fetchData();
        }
      );
    };

    setupEventListeners();

    const pollingInterval = setInterval(fetchData, 5000);

    return () => clearInterval(pollingInterval);
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-32 w-32 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: {
      y: 0,
      opacity: 1,
    },
  };

  return (
    <div className="p-4 space-y-12">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-card p-4 rounded-xl shadow-sm border border-border">
        <label className="text-foreground font-semibold font-outfit text-lg">
          Filter Causes that Matter to You:
        </label>
        <select
          className="bg-background text-foreground border border-input rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary focus:outline-none transition-shadow"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option>All</option>
          <option>Health</option>
          <option>Education</option>
          <option>Economy</option>
          <option>Accident</option>
          <option>Other</option>
        </select>
      </div>

      <section>
        <div className="flex items-center gap-3 mb-8">
          <h2 className="text-3xl font-bold text-foreground font-outfit">
            Ongoing Campaigns
          </h2>
          <div className="h-1 flex-grow bg-gradient-to-r from-primary/30 to-transparent rounded-full ml-4"></div>
        </div>

        {ongoingCampaigns.length > 0 ? (
          <motion.div
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8"
            variants={containerVariants}
            initial="hidden"
            animate="visible"
          >
            {ongoingCampaigns
              .filter((c) => {
                if (categoryFilter === "All") return true;
                const idx = ["Health", "Education", "Economy", "Accident", "Other"].indexOf(categoryFilter);
                return c.category === idx;
              })
              .map((campaign) => (
                <motion.div key={campaign.campaignId} variants={itemVariants} className="h-full">
                  <CampaignCard {...campaign} />
                </motion.div>
              ))}
          </motion.div>
        ) : (
          <div className="text-center py-12 bg-muted/30 rounded-xl border border-dashed border-muted-foreground/20">
            <p className="text-muted-foreground font-outfit text-lg">
              No ongoing campaigns found at the moment.
            </p>
          </div>
        )}
      </section>

      <section>
        <div className="flex items-center gap-3 mb-8">
          <h2 className="text-3xl font-bold text-foreground/80 font-outfit">
            Past Campaigns
          </h2>
          <div className="h-1 flex-grow bg-gradient-to-r from-muted to-transparent rounded-full ml-4"></div>
        </div>
        {pastCampaigns.length > 0 ? (
          <motion.div
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8"
            variants={containerVariants}
            initial="hidden"
            animate="visible"
          >
            {pastCampaigns
              .filter((c) => {
                if (categoryFilter === "All") return true;
                const idx = ["Health", "Education", "Economy", "Accident", "Other"].indexOf(categoryFilter);
                return c.category === idx;
              })
              .map((campaign) => (
                <motion.div key={campaign.campaignId} variants={itemVariants} className="h-full">
                  <CampaignCard {...campaign} />
                </motion.div>
              ))}
          </motion.div>
        ) : (
          <div className="text-center py-12">
            <p className="text-muted-foreground/60 font-outfit">
              No past campaigns history.
            </p>
          </div>
        )}
      </section>
    </div>
  );
};

export default CampaignList;
