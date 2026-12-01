import Link from "next/link";

export const metadata = { title: "Thank you" };

export default async function PayThanksPage({
  searchParams,
}: {
  searchParams: Promise<{ canceled?: string }>;
}) {
  const { canceled } = await searchParams;

  return (
    <main className="page">
      <section className="card mx-auto max-w-md text-center">
        <div className="text-5xl" aria-hidden>
          {canceled ? "🪶" : "🎉"}
        </div>
        <h1 className="h-display mt-3 text-3xl">
          <span className="h-gradient">
            {canceled ? "Payment canceled" : "Thank you!"}
          </span>
        </h1>
        <p className="mt-2 text-[var(--ink-soft)]">
          {canceled
            ? "No charge was made. You can try again any time."
            : "Your $1 payment went through. Ms. Feather Pop says thank you!"}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {canceled ? (
            <a href="/pay" className="btn btn-gold">
              Try again
            </a>
          ) : null}
          <Link href="/" className="btn btn-ghost">
            Go to Ms. Feather Pop
          </Link>
        </div>
      </section>
    </main>
  );
}
