
import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const dataFilePath = path.join(process.cwd(), "data", "kyc-data.json");
const legacyFilePath = path.join(process.cwd(), "data", "kyc-status.json");

interface KYCRequest {
    campaignId: number;
    status: "PENDING" | "APPROVED" | "REJECTED";
    documentUrl: string;
    submittedAt: string;
}

interface Data {
    requests: KYCRequest[];
}

function readData(): Data {
    if (!fs.existsSync(dataFilePath)) {
        // Migrate old data if it exists or start fresh
        if (fs.existsSync(legacyFilePath)) {
            try {
                const oldData = JSON.parse(fs.readFileSync(legacyFilePath, "utf-8"));
                const migratedRequests = (oldData.verifiedCampaigns || []).map((id: number) => ({
                    campaignId: id,
                    status: "APPROVED",
                    documentUrl: "",
                    submittedAt: new Date().toISOString(),
                }));
                return { requests: migratedRequests };
            } catch (e) { }
        }
        return { requests: [] };
    }
    const fileContent = fs.readFileSync(dataFilePath, "utf-8");
    try {
        return JSON.parse(fileContent);
    } catch (error) {
        return { requests: [] };
    }
}

function writeData(data: Data) {
    fs.writeFileSync(dataFilePath, JSON.stringify(data, null, 2));
}

// GET: 
// 1. ?admin=true -> Returns all requests (for Admin Panel)
// 2. Default -> Returns { verifiedCampaigns: [ids], requests: [only relevant to user or general status map] }
export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const isAdmin = searchParams.get("admin") === "true";
    const data = readData();

    if (isAdmin) {
        return NextResponse.json({ requests: data.requests });
    }

    // Public/User view: verified IDs list + status map for dashboard
    const verifiedCampaigns = data.requests
        .filter(r => r.status === "APPROVED")
        .map(r => r.campaignId);

    const statusMap = data.requests.reduce((acc, curr) => {
        acc[curr.campaignId] = curr.status;
        return acc;
    }, {} as Record<number, string>);

    return NextResponse.json({ verifiedCampaigns, statusMap });
}

// POST: Submit a new KYC Request
export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { campaignId, documentUrl } = body;

        if (campaignId === undefined || !documentUrl) {
            return NextResponse.json({ success: false, error: "Missing campaignId or documentUrl" }, { status: 400 });
        }

        const data = readData();
        const existingIndex = data.requests.findIndex(r => r.campaignId === campaignId);

        const newRequest: KYCRequest = {
            campaignId,
            status: "PENDING",
            documentUrl,
            submittedAt: new Date().toISOString(),
        };

        if (existingIndex >= 0) {
            // Update existing request (resubmission)
            data.requests[existingIndex] = newRequest;
        } else {
            data.requests.push(newRequest);
        }

        writeData(data);
        return NextResponse.json({ success: true, request: newRequest });
    } catch (error) {
        return NextResponse.json({ success: false, error: "Failed to submit KYC" }, { status: 500 });
    }
}

// PUT: Update Status (Admin Action or Auto-Verify)
export async function PUT(request: Request) {
    try {
        const body = await request.json();
        const { campaignId, status } = body;

        if (campaignId === undefined || !["APPROVED", "REJECTED"].includes(status)) {
            return NextResponse.json({ success: false, error: "Invalid status update" }, { status: 400 });
        }

        const data = readData();
        const requestIndex = data.requests.findIndex(r => r.campaignId === campaignId);

        if (requestIndex === -1) {
            return NextResponse.json({ success: false, error: "Request not found" }, { status: 404 });
        }

        data.requests[requestIndex].status = status;
        writeData(data);

        return NextResponse.json({ success: true, updatedRequest: data.requests[requestIndex] });
    } catch (error) {
        return NextResponse.json({ success: false, error: "Failed to update status" }, { status: 500 });
    }
}
