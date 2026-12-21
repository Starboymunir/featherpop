import Link from "next/link";
import { notFound } from "next/navigation";
import { isOwner } from "@/lib/owner";
import { appBaseUrl } from "@/lib/game-data";
import { codeOf, formatCode, getGiftBatch, isUsed } from "@/lib/gift-codes";
import { PrintableGiftCodes } from "@/components/print/PrintableGiftCodes";

export const metadata = { title: "Print · Gift codes" };
export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export default async function PrintGiftCodesPage({ params }: RouteParams) {
  if (!(await isOwner())) {
    return (
      <main className="page">
        <section className="card mx-auto max-w-md text-center">
          <span className="kicker">Owners only</span>
          <h1 className="h-display mt-2 text-3xl">Gift codes</h1>
          <Link href="/" className="btn btn-gold mt-5">
            Back home
          </Link>
        </section>
      </main>
    );
  }
  const { id } = await params;
  const batch = await getGiftBatch(id);
  if (!batch) notFound();
  const codes = Array.from({ length: batch.n }, (_, i) => ({ code: formatCode(codeOf(batch, i)), used: isUsed(batch, i) }));
  return <PrintableGiftCodes label={batch.label} months={batch.months} codes={codes} site={appBaseUrl.replace(/^https?:\/\//, "")} />;
}
