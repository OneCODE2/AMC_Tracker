import { readFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { applyOclpImport } from "../src/modules/imports/oclp-importer";
import { parseOclpWorkbookBuffer } from "../src/modules/imports/oclp-parser";

const prisma = new PrismaClient();

async function main() {
  const filePath = path.resolve(process.cwd(), "docs/source/AMC_Tracker_OCLP.xlsx");
  const buffer = await readFile(filePath);
  const parsed = await parseOclpWorkbookBuffer(buffer);

  const company = await prisma.company.findUniqueOrThrow({ where: { code: "OCLP" } });
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase() || "admin@oclp.local";
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } });

  const result = await applyOclpImport(prisma, parsed, {
    companyId: company.id,
    actorId: admin.id,
    filename: "AMC_Tracker_OCLP.xlsx",
    fileBuffer: buffer,
  });

  console.log("OCLP import applied:", JSON.stringify(result, null, 2));
}

main()
  .catch((err) => {
    console.error("import-oclp failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
