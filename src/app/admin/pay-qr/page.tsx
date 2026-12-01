import Link from "next/link";
import { isOwner } from "@/lib/owner";
import { appBaseUrl } from "@/lib/game-data";
import { PAY_LINK_LABEL } from "@/lib/stripe";
import { PayQrClient } from "@/components/admin/PayQrClient";

export const metadata = { title: "Park Adventure Pass QR" };
export const dynamic = "force-dynamic";

export default async function PayQrPage() {
  if (!(await isOwner())) {
    return (
      <main className="page">
        <section className="card mx-auto max-w-md text-center">
          <span className="kicker">Owners only</span>
          <h1 className="h-display mt-2 text-3xl">Park Adventure Pass</h1>
          <p className="mt-2 text-[var(--ink-soft)]">
            Sign in with the owner account to view this page.
          </p>
          <Link href="/" className="btn btn-gold mt-5">
            Back home
          </Link>
        </section>
      </main>
    );
  }

  return <PayQrClient url={`${appBaseUrl}/pay`} label={PAY_LINK_LABEL} />;
}
