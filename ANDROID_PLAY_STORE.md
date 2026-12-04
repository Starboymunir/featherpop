# Google Play Store: Android app runbook

## How the app is built

The Android app is a **Trusted Web Activity (TWA)**: a small Android app that
opens `https://play.msfeatherpop.com` full-screen in Chrome, with no address
bar. The app's code is the live website.

- Any change pushed to the website shows up in the app straight away. A new
  Play release is needed only to change the app's name, icon or version.
- It runs in Chrome, not a WebView, so Clerk sign-in, Google sign-in, the
  camera (QR scanning), audio and Stripe all behave as they do on the website.
- We build it with **PWABuilder** (pwabuilder.com), so no Android Studio is
  needed. The other option, Bubblewrap CLI, needs a JDK and the Android SDK.

### Already done in the code
| Piece | Where |
| --- | --- |
| Web app manifest (name, icons, colors, portrait) | `src/app/manifest.ts` → `/manifest.webmanifest` |
| Android icons (192, 512, maskable 512) | `public/icons/` |
| Play Store listing icon (512×512) | `public/icons/play-store-icon-512.png` |
| Digital Asset Links (proves app and site have the same owner) | `src/app/.well-known/assetlinks.json/route.ts`, set by env vars |
| Public privacy policy + account-deletion instructions | `/privacy` (`/privacy#delete-account`) |
| In-app account deletion | `/account` → Security → Delete account (Clerk) |

---

## 1. Google Play developer account (owner)

- Sign up at play.google.com/console. There is a **one-time $25** fee and
  identity verification.
- Open it in **Ms. Feather Pop's / Chanel's name**, not a developer's. Whoever
  owns the account owns the app listing.
- **Personal or organization account:**
  - *Organization* (needs a D-U-N-S number for the business): can publish
    after review.
  - *Personal* (new accounts): must first run a **closed test with at least
    12 testers for 14 days in a row** before production access is granted.
    Plan for this, because it is the longest part of the timeline. Check the
    current number in the Console, as Google has changed it before.

## 2. Generate the Android package (PWABuilder)

1. Go to pwabuilder.com, enter `https://play.msfeatherpop.com`, then
   **Package for stores → Android → Generate package**.
2. Options:
   - **Package ID:** `com.msfeatherpop.app` (this can never change after the
     first upload)
   - **App name:** `Ms. Feather Pop` · **Launcher name:** `Feather Pop`
   - **Version code:** `1` · **Version name:** `1.0.0`
   - **Start URL:** `/?twa=1` ⚠️ required: this tells the site it is
     running in the Android app, so it hides prices and the Subscribe button
     (see section 6)
   - **Display mode:** standalone · **Orientation:** portrait
   - **Notification delegation:** **on** (PWABuilder calls it "Enable
     notifications"). The daily reminder then shows under the app's own name
     and icon, and Android 13+ asks for the notification permission inside
     the app. With it off, reminders still arrive but look like they come
     from Chrome.
   - **Signing key:** *Create new*
3. Download the zip. It contains the `.aab` (upload this to Play), the
   `.apk` (for testing on a phone), `signing.keystore` and
   `signing-key-info.txt`.
4. ⚠️ **Back up `signing.keystore` and `signing-key-info.txt` somewhere safe**
   (password manager or private drive), **not in git**. Every future update
   must be signed with this key.

## 3. Link the app to the website (Digital Asset Links)

Without this step the app shows a browser address bar at the top.

1. Play Console → create the app → upload the `.aab` to **Testing → Internal
   testing**. Accept **Play App Signing**.
2. Play Console → **Test and release → App integrity → App signing**. Copy
   the **SHA-256 fingerprint** of both the **App signing key** and the
   **Upload key**.
3. In Vercel → Settings → Environment Variables (Production), set:

   | Name | Value |
   | --- | --- |
   | `ANDROID_PACKAGE_NAME` | `com.msfeatherpop.app` |
   | `ANDROID_SHA256_FINGERPRINTS` | `AA:BB:…,CC:DD:…` (both, comma-separated) |

4. Redeploy, then open https://play.msfeatherpop.com/.well-known/assetlinks.json.
   It should list the package and both fingerprints. (Until the env vars are
   set it returns `[]`, which is expected.)
5. Install from the internal test link. It should open with **no address bar**.

## 4. Store listing (Grow → Store presence → Main store listing)

- **App name** (30 chars): `Ms. Feather Pop`
- **Short description** (80 chars), suggestion:
  `Magical word adventures for kids: sort feathers, hunt words, hatch eggs!`
- **Full description** (up to 4000 chars): describe Feather Match, Park Hunt,
  Letter Pop, eggs, Golden Feather, the printables, and ages 3–11.
- **App icon:** `public/icons/play-store-icon-512.png`
- **Feature graphic:** `store-assets/feature-graphic-1024x500.png` ✅
- **Phone screenshots (1080×1920):** `store-assets/screenshots/1-…6-….png` ✅,
  uploaded in that order: Home, Feather Match, Letter Pop, Park Hunt, Magic
  Eggs, Prizes. Plain versions without captions are in
  `store-assets/screenshots/raw/`. They were captured from a local production
  build signed in as a demo parent (child "Zara") in app view (`?twa=1`), so
  no prices are shown.
- **Category:** Education · **Contact email:** admin@msfeatherpop.com
- **Privacy policy URL:** https://play.msfeatherpop.com/privacy

## 5. App content (Policy → App content): fill in every item

- **Privacy policy:** URL above.
- **Ads:** No ads.
- **App access:** the whole app needs sign-in, so **give Google a reviewer
  login**: a test parent account with one child profile, and an active
  membership so reviewers can reach everything. Without this the review is
  rejected.
- **Content rating:** fill in the questionnaire. It should come out as
  "Everyone".
- **Target audience:** includes **under 13**, so the app follows the
  **Families policy**: no ads SDKs, a privacy policy, nothing inappropriate,
  and children are never asked for personal info. The app already does all
  of this.
- **Data safety form**, from what the app actually collects:
  - Collected: **email address** and **name** (parent account management),
    **purchase history** (membership status), **app activity / in-app
    progress** (app functionality).
  - Not collected: location, photos/videos (QR scanning stays on the phone),
    contacts, device IDs for ads.
  - Optional daily reminder: if a parent turns it on, the app stores that
    device's push-notification address (declare under **Device or other
    IDs**, purpose *app functionality*, optional). Reminders are never ads:
    they only mention the child's own progress.
  - Data is encrypted in transit: **Yes**. Users can request deletion: **Yes**.
  - Shared with third parties: **No** (Clerk, Stripe and Vercel are service
    providers, not "sharing").
- **Account deletion URL:** https://play.msfeatherpop.com/privacy#delete-account
- Check that **Clerk dashboard → User & authentication → Restrictions /
  Account deletion** has *"Allow users to delete their accounts"* turned **on**.

## 6. Payments in the Android app (decided: hide purchasing)

Google Play requires **digital** subscriptions bought *inside* an Android app
to go through Google Play Billing. **Decision (2026-12-01): the Android app
does not sell the membership.** Families subscribe on the website and sign in
on the app, where everything is unlocked.

How it works (`src/lib/use-android-app.tsx`):
- The app is detected by `document.referrer` = `android-app://…` or the
  `?twa=1` start URL, and remembered per tab in sessionStorage. It is not
  stored in a cookie, because the app shares cookies with the phone's Chrome
  browser.
- In the app, these are hidden: prices, the Subscribe/checkout button, the
  Stripe "Manage subscription" portal, "See plans", and the "Subscribe for
  $9.99" wording, which becomes neutral "members only" text. The membership
  page still describes the features but offers no way to buy.
- Until detection runs, the page shows the neutral (app) version, so prices
  never flash in the app. The website is unchanged.
- **Preview the app view in any browser:** open
  `https://play.msfeatherpop.com/?twa=1`. It lasts for that tab only.
- The **$1 Park Adventure Pass** pays for a live, in-person event, which
  counts as a real-world service, so Stripe is allowed. It isn't linked from
  the app anyway.

## 7. Release checklist

- [ ] Play developer account created (owner's name), identity verified
- [ ] Package generated, keystore backed up safely
- [ ] App created in Console, `.aab` uploaded to internal testing
- [ ] `ANDROID_PACKAGE_NAME` + `ANDROID_SHA256_FINGERPRINTS` set in Vercel → assetlinks verified
- [x] Payments: purchasing hidden in the Android app
- [x] Store listing: feature graphic + screenshots
- [ ] App content: all sections done, reviewer login provided
- [ ] Closed test: 12+ testers × 14 days (personal accounts)
- [ ] Apply for production → submit for review
