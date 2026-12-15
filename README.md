# The Collection

This is the export for your own GitHub and Cloudflare accounts. The storefront is at `/`; the seller web app is at `/admin/`.

## Deploy as a Cloudflare Worker from GitHub

1. Unzip and push the **contents** of this ZIP to the root of a GitHub repository you control. Keep the `dist/` folder in the repository; it contains the finished site.
2. In **Cloudflare → Workers & Pages → Create application → GitHub**, select your repository and `main` (or your default branch).
3. Name the Worker **the-collection** to match `wrangler.toml`, or change the name in both places. Use the repository root, leave **Build command** blank, and set **Deploy command** to `npx wrangler deploy`.
4. Deploy and check the storefront URL and `/admin/`. The Cloudflare deployment is separate from the private preview: treat the new URL as public unless you configure Cloudflare access restrictions. The app still enforces the allowlisted Supabase seller login.

Alternatively, for a **Cloudflare Pages** Git project, choose no framework, leave **Build command** blank, and set **Build output directory** to `dist`. Choose one hosting option, not both.

## Sign in and test

- This export already points to your Supabase project. `dist/config.js` contains only the project URL and the public browser key. Do not add secret keys or passwords to GitHub. `supabase/setup.sql` is included for reference; don't rerun it on the already configured project.
- The seller types just their username (such as `admin`) and password. The app discards everything after the first @ and signs in to `USERNAME@collection-admin.example.com`. Create the Supabase user with that exact internal address and make sure the user's UUID is in `collection_sellers`. No invitation or mailbox is needed for a confirmed user.
- From `/admin/` in Android Chrome, install **The Collection Admin** to the home screen. Test sign-in, reopen the app to test the remembered login, and publish one throwaway watch photo. Check the listing on a separate device, then remove it. Do not share the URL with buyers before those checks pass.
- No password or authenticated photo upload was tested with your seller account. The catalog read returned HTTP 200 and the site build passed its username, remembered-login, sign-out, revoked-access, and install-manifest tests.

Cloudflare references: [Git-connected Workers builds](https://developers.cloudflare.com/workers/ci-cd/builds/), [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/), [Pages build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/).
