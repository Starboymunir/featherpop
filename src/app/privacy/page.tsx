import Link from "next/link";

export const metadata = { title: "Privacy Policy" };

// Public (no sign-in) — Google Play requires a reachable privacy policy URL
// and a web page explaining how to delete an account.
// Contact email + effective date: keep in sync with the Play Console listing.
const CONTACT_EMAIL = "admin@msfeatherpop.com";
const EFFECTIVE_DATE = "December 1, 2026";

export default function PrivacyPage() {
  return (
    <main className="page">
      <article className="card mx-auto max-w-2xl space-y-4 leading-relaxed">
        <span className="kicker">Ms. Feather Pop</span>
        <h1 className="h-display text-3xl">
          <span className="h-gradient">Privacy Policy</span>
        </h1>
        <p className="text-sm text-[var(--ink-soft)]">Effective {EFFECTIVE_DATE}</p>

        <p>
          Ms. Feather Pop (&ldquo;we&rdquo;, &ldquo;us&rdquo;) is a literacy and
          adventure app for children ages 3–11, used with a parent or
          guardian. This policy explains what we collect, why, and how you can
          delete it. It applies to the website play.msfeatherpop.com and the
          Ms. Feather Pop Android app.
        </p>

        <h2 className="h-display text-xl">Accounts are for parents</h2>
        <p>
          Only a parent or guardian can create an account. Children do not
          create accounts and are never asked for their name, email, photo,
          location, or other contact information.
        </p>

        <h2 className="h-display text-xl">What we collect</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>
            <strong>Parent account:</strong> email address and, if you choose,
            your name. Sign-in is handled by our authentication provider,
            Clerk.
          </li>
          <li>
            <strong>Child profiles:</strong> a nickname and a chosen cartoon
            avatar that the parent sets up. A nickname does not need to be a
            real name. The nickname, avatar, word count and best Letter Pop
            score can appear on the in-app leaderboards, and in Letter Pop
            challenges between members, that other families see — never a real name,
            photo or contact details.
          </li>
          <li>
            <strong>Game progress:</strong> words found, feathers, eggs
            hatched, rewards and similar in-game progress, so a child can pick
            up where they left off.
          </li>
          <li>
            <strong>Payments:</strong> memberships and passes are paid through
            Stripe. Card details go directly to Stripe; we never see or store
            them. We keep only your membership status.
          </li>
          <li>
            <strong>Mailing list (optional):</strong> if you join our VIP /
            updates list, we store that email address.
          </li>
          <li>
            <strong>Daily reminder (optional):</strong> if you turn on the
            daily reminder, we store the notification address your browser or
            phone gives us for that device, and its time zone, so we can send
            one reminder a day. Turning the reminder off deletes it.
          </li>
        </ul>

        <h2 className="h-display text-xl">Camera</h2>
        <p>
          Park Hunt uses the camera only to scan Ms. Feather Pop QR codes. The
          scan happens on your device; no photos or video are recorded,
          uploaded, or stored.
        </p>

        <h2 className="h-display text-xl">What we don&apos;t do</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>No advertising and no ad tracking.</li>
          <li>No selling or sharing of personal information.</li>
          <li>No location tracking.</li>
          <li>No chat or contact between users.</li>
        </ul>

        <h2 className="h-display text-xl">Who processes data for us</h2>
        <p>
          Clerk (accounts and sign-in), Stripe (payments) and Vercel (hosting)
          process data only to run the service. If you turn on the daily
          reminder, it is delivered by your browser&apos;s own notification
          service (Google, Apple or Mozilla). Data is sent over encrypted
          (HTTPS) connections.
        </p>

        <h2 className="h-display text-xl" id="delete-account">
          Deleting your account and data
        </h2>
        <p>You can delete your account and all of your children&apos;s data at any time:</p>
        <ol className="list-decimal space-y-1 pl-6">
          <li>Sign in and open <strong>Account</strong>.</li>
          <li>Go to <strong>Security</strong> and choose <strong>Delete account</strong>.</li>
        </ol>
        <p>
          Or email <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>{" "}
          from your account email and we will delete it within 30 days.
          Deleting your account removes your profile, child profiles and game
          progress. Stripe may keep payment records as required by law. Cancel
          any active membership first so you are not billed again.
        </p>

        <h2 className="h-display text-xl">Parents&apos; rights</h2>
        <p>
          You can review, correct or delete your child&apos;s information at
          any time from the app or by contacting us. We follow the U.S.
          Children&apos;s Online Privacy Protection Act (COPPA).
        </p>

        <h2 className="h-display text-xl">Changes</h2>
        <p>
          If we change this policy we will update the date above and, for
          important changes, let parents know in the app.
        </p>

        <h2 className="h-display text-xl">Contact</h2>
        <p>
          Questions? Email{" "}
          <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>

        <p className="pt-2">
          <Link href="/" className="btn btn-ghost">Back to Ms. Feather Pop</Link>
        </p>
      </article>
    </main>
  );
}
