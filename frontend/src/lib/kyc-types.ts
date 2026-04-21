export type ReviewStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface KYCRequest {
  campaignId: number;
  status: ReviewStatus;
  aadharDocumentUrl: string;
  legitimacyProofUrl: string;
  /** @deprecated legacy single-document field */
  documentUrl?: string;
  submittedAt: string;
  rejectionReason?: string;
}
