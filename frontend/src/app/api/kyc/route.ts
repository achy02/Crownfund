import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import type { KYCRequest, ReviewStatus } from "@/lib/kyc-types";

const dataFilePath = path.join(process.cwd(), "data", "kyc-data.json");
const legacyFilePath = path.join(process.cwd(), "data", "kyc-status.json");

interface Data {
  requests: KYCRequest[];
}

function gatewayUrlFromHash(hash: string) {
  if (!hash) return "";
  if (hash.startsWith("http")) return hash;
  return `https://gateway.pinata.cloud/ipfs/${hash}`;
}

function normalizeRequest(raw: Record<string, unknown>): KYCRequest {
  const campaignId = Number(raw.campaignId);
  const status = (raw.status as ReviewStatus) || "PENDING";
  const submittedAt = (raw.submittedAt as string) || new Date().toISOString();
  let aadhar =
    (raw.aadharDocumentUrl as string) ||
    (raw.documentUrl as string) ||
    "";
  const docHash = raw.documentHash as string | undefined;
  if (!aadhar && docHash) {
    aadhar = gatewayUrlFromHash(docHash);
  }
  const legitimacy = (raw.legitimacyProofUrl as string) || "";
  return {
    campaignId,
    status,
    aadharDocumentUrl: aadhar,
    legitimacyProofUrl: legitimacy,
    documentUrl: raw.documentUrl as string | undefined,
    submittedAt,
    rejectionReason: raw.rejectionReason as string | undefined,
  };
}

function readData(): Data {
  if (!fs.existsSync(dataFilePath)) {
    if (fs.existsSync(legacyFilePath)) {
      try {
        const oldData = JSON.parse(fs.readFileSync(legacyFilePath, "utf-8"));
        const migratedRequests = (oldData.verifiedCampaigns || []).map(
          (id: number) => ({
            campaignId: id,
            status: "APPROVED" as const,
            aadharDocumentUrl: "",
            legitimacyProofUrl: "",
            submittedAt: new Date().toISOString(),
          })
        );
        return { requests: migratedRequests };
      } catch {
        /* empty */
      }
    }
    return { requests: [] };
  }
  const fileContent = fs.readFileSync(dataFilePath, "utf-8");
  try {
    const parsed = JSON.parse(fileContent) as { requests?: Record<string, unknown>[] };
    const requests = (parsed.requests || []).map((r) => normalizeRequest(r));
    return { requests };
  } catch {
    return { requests: [] };
  }
}

function writeData(data: Data) {
  if (!fs.existsSync(path.dirname(dataFilePath))) {
    fs.mkdirSync(path.dirname(dataFilePath), { recursive: true });
  }
  fs.writeFileSync(dataFilePath, JSON.stringify(data, null, 2));
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const isAdmin = searchParams.get("admin") === "true";
  const data = readData();

  if (isAdmin) {
    return NextResponse.json({ requests: data.requests });
  }

  const verifiedCampaigns = data.requests
    .filter((r) => r.status === "APPROVED")
    .map((r) => r.campaignId);

  const statusMap = data.requests.reduce(
    (acc, curr) => {
      acc[curr.campaignId] = curr.status;
      return acc;
    },
    {} as Record<number, string>
  );

  const rejectionReasons = data.requests.reduce(
    (acc, curr) => {
      if (curr.status === "REJECTED" && curr.rejectionReason) {
        acc[curr.campaignId] = curr.rejectionReason;
      }
      return acc;
    },
    {} as Record<number, string>
  );

  return NextResponse.json({ verifiedCampaigns, statusMap, rejectionReasons });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const campaignId = body.campaignId;
    const aadharDocumentUrl = body.aadharDocumentUrl as string | undefined;
    const legitimacyProofUrl = body.legitimacyProofUrl as string | undefined;
    const legacyUrl = body.documentUrl as string | undefined;

    if (campaignId === undefined || campaignId === null) {
      return NextResponse.json(
        { success: false, error: "Missing campaignId" },
        { status: 400 }
      );
    }

    const aadhar = aadharDocumentUrl || legacyUrl || "";
    const proof = legitimacyProofUrl || "";

    if (!aadhar || !proof) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Missing aadharDocumentUrl or legitimacyProofUrl (both are required)",
        },
        { status: 400 }
      );
    }

    const data = readData();
    const existingIndex = data.requests.findIndex(
      (r) => r.campaignId === Number(campaignId)
    );

    const newRequest: KYCRequest = {
      campaignId: Number(campaignId),
      status: "PENDING",
      aadharDocumentUrl: aadhar,
      legitimacyProofUrl: proof,
      submittedAt: new Date().toISOString(),
    };

    if (existingIndex >= 0) {
      data.requests[existingIndex] = {
        ...newRequest,
        rejectionReason: undefined,
      };
    } else {
      data.requests.push(newRequest);
    }

    writeData(data);
    return NextResponse.json({ success: true, request: newRequest });
  } catch {
    return NextResponse.json(
      { success: false, error: "Failed to submit verification" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const { campaignId, status, rejectionReason } = body;

    if (
      campaignId === undefined ||
      !["APPROVED", "REJECTED"].includes(status)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid status update" },
        { status: 400 }
      );
    }

    if (status === "REJECTED") {
      const reason =
        typeof rejectionReason === "string" ? rejectionReason.trim() : "";
      if (!reason) {
        return NextResponse.json(
          { success: false, error: "rejectionReason is required when rejecting" },
          { status: 400 }
        );
      }
    }

    const data = readData();
    const requestIndex = data.requests.findIndex(
      (r) => r.campaignId === Number(campaignId)
    );

    if (requestIndex === -1) {
      return NextResponse.json(
        { success: false, error: "Request not found" },
        { status: 404 }
      );
    }

    data.requests[requestIndex].status = status;
    if (status === "REJECTED") {
      data.requests[requestIndex].rejectionReason = String(
        rejectionReason
      ).trim();
    } else {
      delete data.requests[requestIndex].rejectionReason;
    }

    writeData(data);

    return NextResponse.json({
      success: true,
      updatedRequest: data.requests[requestIndex],
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Failed to update status" },
      { status: 500 }
    );
  }
}
