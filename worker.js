/**
 * Dr3amy Pages — OAuth backend (Worker)
 * ------------------------------------------------------------
 * Serves static site assets, public pages stored in users' GitHub repos,
 * and handles GitHub OAuth.
 *
 * Flow:
 *   dashboard.html (served by this Worker)
 *     → links to   https://<this-worker>.workers.dev/auth/github
 *     → Worker redirects to GitHub's real authorize screen
 *     → GitHub redirects back to  .../auth/callback  (still this Worker)
 *     → Worker exchanges the code for a token server-side (secret stays here)
 *     → Worker redirects to  https://dr3amy.creepers.pro/dashboard.html?gh_token=...&gh_login=...
 *     → dashboard.html picks up the token and signs in
 *
 * Required Worker secrets:
 *   GITHUB_CLIENT_ID
 *   GITHUB_CLIENT_SECRET
 *
 * The GitHub OAuth App's "Authorization callback URL" must be set to
 * this Worker's own URL + /auth/callback — e.g.
 *   https://dr3amy-pages.<your-subdomain>.workers.dev/auth/callback
 * The Worker serves the site and published pages on the configured domain.
 */

const SITE_URL = "https://dr3amy.creepers.pro";

function safePart(value) {
  return /^[a-zA-Z0-9_.-]+$/.test(value) && value !== "." && value !== "..";
}

async function servePublishedPage(owner, slug, remainder) {
  if (!safePart(owner) || !safePart(slug) || (remainder && remainder.split("/").some((part) => !safePart(part)))) {
    return new Response("Not Found", { status: 404 });
  }
  const path = remainder || "index.html";
  const upstream = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/dr3amy-pages/main/p/${encodeURIComponent(slug)}/${path.split("/").map(encodeURIComponent).join("/")}`;
  const response = await fetch(upstream);
  if (!response.ok) return new Response("Page not found. Check that the repository is public and the page was published.", { status: 404 });
  const headers = new Headers(response.headers);
  const extension = path.split(".").pop().toLowerCase();
  const contentTypes = {
    html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8",
    css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8",
    json: "application/json; charset=utf-8", svg: "image/svg+xml",
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
    webp: "image/webp", ico: "image/x-icon", txt: "text/plain; charset=utf-8",
    woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", mp4: "video/mp4",
  };
  headers.set("Content-Type", contentTypes[extension] || "application/octet-stream");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Cache-Control", "public, max-age=60, s-maxage=300");
  return new Response(response.body, { status: 200, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Published URLs include the GitHub owner because each person's page is
    // stored in their own repository: /p/<owner>/<slug>/[asset path].
    const pageMatch = url.pathname.match(/^\/p\/([^/]+)\/([^/]+)(?:\/(.*))?\/?$/);
    if (pageMatch && request.method === "GET") {
      return servePublishedPage(pageMatch[1], pageMatch[2], pageMatch[3] || "");
    }

    // ── Kick off GitHub's authorize screen ──
    if (url.pathname === "/auth/github") {
      const redirectUri = `${url.origin}/auth/callback`;
      const authorizeUrl = new URL("https://github.com/login/oauth/authorize");
      authorizeUrl.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
      authorizeUrl.searchParams.set("redirect_uri", redirectUri);
      authorizeUrl.searchParams.set("scope", "public_repo");
      authorizeUrl.searchParams.set("allow_signup", "true");
      return Response.redirect(authorizeUrl.toString(), 302);
    }

    // ── GitHub redirects back here with ?code= ──
    if (url.pathname === "/auth/callback") {
      const code = url.searchParams.get("code");
      if (!code) {
        return Response.redirect(`${SITE_URL}/dashboard.html?auth_error=missing_code`, 302);
      }

      try {
        const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            client_id: env.GITHUB_CLIENT_ID,
            client_secret: env.GITHUB_CLIENT_SECRET,
            code,
            redirect_uri: `${url.origin}/auth/callback`,
          }),
        });
        const tokenData = await tokenRes.json();

        if (tokenData.error || !tokenData.access_token) {
          return Response.redirect(
            `${SITE_URL}/dashboard.html?auth_error=${encodeURIComponent(tokenData.error_description || tokenData.error || "token_exchange_failed")}`,
            302
          );
        }

        const userRes = await fetch("https://api.github.com/user", {
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`,
            Accept: "application/vnd.github+json",
            "User-Agent": "dr3amy-pages-worker",
          },
        });
        const user = await userRes.json();

        const redirectTo = new URL(`${SITE_URL}/dashboard.html`);
        redirectTo.searchParams.set("gh_token", tokenData.access_token);
        redirectTo.searchParams.set("gh_login", user.login);
        return Response.redirect(redirectTo.toString(), 302);
      } catch (e) {
        return Response.redirect(
          `${SITE_URL}/dashboard.html?auth_error=${encodeURIComponent(e.message)}`,
          302
        );
      }
    }

    return env.ASSETS.fetch(request);
  },
};
