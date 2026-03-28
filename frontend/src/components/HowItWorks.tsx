"use client";

import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ShieldCheck, Lock, Users, TrendingDown, Zap, Globe, Coins, FileText } from "lucide-react";

export default function HowItWorks() {
    const benefits = [
        {
            icon: <Globe className="w-6 h-6 text-primary" />,
            title: "Trustless Decentralization",
            description: "Blockchain technology eliminates centralized trust issues and intermediaries, ensuring a direct connection between creators and contributors."
        },
        {
            icon: <Lock className="w-6 h-6 text-secondary" />,
            title: "Automated Fund Escrow",
            description: "Smart contracts enable automatic, conditional fund release and refunds, ensuring funds are used only when milestones are met."
        },
        {
            icon: <ShieldCheck className="w-6 h-6 text-emerald-500" />,
            title: "Robust Fraud Prevention",
            description: "Immutable ledgers and smart contracts combat fraud and mismanagement, providing a transparent record of all transactions."
        },
        {
            icon: <TrendingDown className="w-6 h-6 text-blue-500" />,
            title: "Reduced Costs & Bureaucracy",
            description: "Decentralization significantly cuts operational fees and overhead, allowing more funds to go directly to the cause."
        },
        {
            icon: <Coins className="w-6 h-6 text-yellow-500" />,
            title: "Mitigated Crypto Volatility",
            description: "Stablecoins and efficient mechanisms offer a solution to protect contributor funds from market fluctuations."
        },
        {
            icon: <Users className="w-6 h-6 text-purple-500" />,
            title: "Enhanced Contributor Control",
            description: "Decentralized governance and transparent ledgers empower backers with oversight, voting capabilities, and real-time tracking."
        }
    ];

    return (
        <Sheet>
            <SheetTrigger asChild>
                <Button variant="outline" className="h-14 px-8 text-lg rounded-full border-2 border-border hover:bg-secondary/5 text-foreground hover:text-primary transition-colors cursor-pointer">
                    Learn How it Works
                </Button>
            </SheetTrigger>
            <SheetContent className="w-full sm:max-w-md md:max-w-xl lg:max-w-2xl xl:max-w-2xl bg-background text-foreground overflow-y-auto border-l border-border shadow-2xl">
                <SheetHeader className="mb-8 text-left">
                    <SheetTitle className="text-3xl font-bold font-outfit text-foreground">
                        How CrowdFundX Works
                    </SheetTitle>
                    <SheetDescription className="text-muted-foreground text-base">
                        Discover how we leverage blockchain technology to create a transparent, secure, and efficient crowdfunding ecosystem.
                    </SheetDescription>
                </SheetHeader>

                <div className="space-y-10 pb-10">
                    {/* Introduction Section */}
                    <section className="space-y-4 bg-muted/30 p-6 rounded-xl border border-border/50">
                        <h3 className="text-xl font-bold flex items-center gap-2 font-outfit text-foreground">
                            <Zap className="w-5 h-5 text-yellow-500" />
                            The Power of Crowdfunding
                        </h3>
                        <p className="text-muted-foreground leading-relaxed">
                            Crowdfunding has the power to democratize capital and fund diverse projects, from creative endeavors to entrepreneurial ventures.
                        </p>
                        <div className="grid md:grid-cols-2 gap-4 mt-4">
                            <div className="p-4 bg-background rounded-lg border border-border">
                                <h4 className="font-semibold text-foreground mb-1 text-sm">Current Challenges</h4>
                                <ul className="text-sm text-muted-foreground list-disc pl-4 space-y-1">
                                    <li>Centralized trust issues</li>
                                    <li>Risk of fund misuse</li>
                                    <li>High platform fees</li>
                                </ul>
                            </div>
                            <div className="p-4 bg-primary/5 rounded-lg border border-primary/10">
                                <h4 className="font-semibold text-primary mb-1 text-sm">Our Solution</h4>
                                <ul className="text-sm text-muted-foreground list-disc pl-4 space-y-1">
                                    <li>Transparent Ledger</li>
                                    <li>Smart Contract Security</li>
                                    <li>Lower Costs</li>
                                </ul>
                            </div>
                        </div>
                    </section>

                    {/* Key Benefits Section */}
                    <section>
                        <h3 className="text-xl font-bold font-outfit text-foreground mb-6 flex items-center gap-2">
                            <FileText className="w-5 h-5 text-primary" />
                            Key Benefits
                        </h3>
                        <div className="grid gap-6">
                            {benefits.map((benefit, index) => (
                                <div key={index} className="flex gap-4 p-4 rounded-xl bg-card border border-border shadow-sm hover:shadow-md transition-shadow">
                                    <div className="flex-shrink-0 mt-1">
                                        <div className="w-12 h-12 rounded-full bg-muted/50 flex items-center justify-center border border-border">
                                            {benefit.icon}
                                        </div>
                                    </div>
                                    <div>
                                        <h4 className="text-lg font-semibold text-foreground mb-1">{benefit.title}</h4>
                                        <p className="text-muted-foreground text-sm leading-relaxed">{benefit.description}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* Closing Sentence */}
                    <div className="p-6 bg-gradient-to-r from-primary/10 to-transparent rounded-xl border border-primary/20 text-center">
                        <p className="text-lg font-medium text-foreground italic">
                            "We built CrowdFundX to ensure every contribution counts, bringing trust back to fundraising through the power of decentralization."
                        </p>
                    </div>
                </div>
            </SheetContent>
        </Sheet>
    );
}
