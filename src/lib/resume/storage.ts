import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { put } from "@vercel/blob";

export async function storeResumePdf(companyId: string, pdfBuffer: Buffer): Promise<string> {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  const key = `resumes/${companyId}/Lucas_Ableson_Resume.pdf`;

  if (token && token.trim().length > 0) {
    const blob = await put(key, pdfBuffer, {
      access: "public",
      contentType: "application/pdf",
      addRandomSuffix: true,
    });
    return blob.url;
  }

  const localDir = path.join(os.tmpdir(), "internship-finder-blobs", companyId);
  fs.mkdirSync(localDir, { recursive: true });
  const localPath = path.join(localDir, "Lucas_Ableson_Resume.pdf");
  fs.writeFileSync(localPath, pdfBuffer);
  return `file://${localPath.replace(/\\/g, "/")}`;
}
