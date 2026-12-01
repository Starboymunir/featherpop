// GET /.well-known/assetlinks.json
// Digital Asset Links: proves to Android that the Play Store app
// (Trusted Web Activity) and this website have the same owner, so the app
// opens full-screen with no browser address bar.
//
// Configure in Vercel (see ANDROID_PLAY_STORE.md):
//   ANDROID_PACKAGE_NAME          e.g. com.msfeatherpop.app
//   ANDROID_SHA256_FINGERPRINTS   comma-separated SHA-256 cert fingerprints
//                                 (Play App Signing key + upload key)

export const dynamic = "force-dynamic";

export function GET() {
  const pkg = process.env.ANDROID_PACKAGE_NAME?.trim();
  const fingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS ?? "")
    .split(",")
    .map((f) => f.trim().toUpperCase())
    .filter(Boolean);

  const body =
    pkg && fingerprints.length
      ? [
          {
            relation: ["delegate_permission/common.handle_all_urls"],
            target: {
              namespace: "android_app",
              package_name: pkg,
              sha256_cert_fingerprints: fingerprints,
            },
          },
        ]
      : [];

  return Response.json(body, {
    headers: { "cache-control": "public, max-age=3600" },
  });
}
