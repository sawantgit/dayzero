# Deploying DayZero

The web app, the API and the MCP server are one Next.js app, so there is one deployment and one database.

## Vercel and Neon

1. In Vercel, choose **Add New, Project** and import this repository. Leave the build settings as they are.
2. Before the first deploy, or straight after it fails for lack of a database: open **Storage**, create a **Neon** Postgres database and connect it to the project. This sets `DATABASE_URL`.
3. In **Settings, Environment Variables**, add for Production:

   | Name | Value |
   | --- | --- |
   | `CONTACT_EMAIL` | Optional, shown in the footer |
   | `APP_URL` | Only for a custom domain, for example `https://dayzero.example` |

4. Deploy. The build applies the migrations. The demo needs no setup: anyone can open one at `/demo`.
5. Check that production is public: **Settings, Deployment Protection** must not require a Vercel login on the production address, or Claude can't reach it.

Use a separate database for preview deployments, because every build runs migrations.

## Check it

```bash
curl https://<your-app>/api/health                 # {"status":"ok","database":"ok"}
curl -i -X POST https://<your-app>/mcp             # 401 with a WWW-Authenticate header
BASE_URL=https://<your-app> npm run test:e2e
```

## Somewhere else

Any host that runs Node 20.9+ works: `npm install`, `npm run build`, `npm start`, with `DATABASE_URL` and `APP_URL` set and HTTPS in front. The proxy must set `X-Forwarded-For` itself, because sign-in limits rely on it.

## Password reset emails

These need `NEON_AUTH_BASE_URL`, which Neon's integration sets when Neon Auth is on. Add the site's address to Neon Auth's trusted domains. Without it, the reset page says the site can't send emails.

## Google sign-in (optional)

"Continue with Google" appears on the login, sign-up and admin pages once `GOOGLE_CLIENT_ID` is set. Without it the button is hidden and everything else works as before.

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), create a project and an OAuth client of type **Web application**.
2. Under **Authorized redirect URIs**, add `https://<your-site>/auth/google/callback`, exactly.
3. Under **Audience**, choose **External** and publish the app. In testing mode only listed test users can sign in.
4. Set `GOOGLE_CLIENT_ID` in Vercel and redeploy. DayZero doesn't use the client secret, so don't add it.

DayZero asks only for the person's name and email. If an account with the same email exists but nobody has confirmed that address, the first Google sign-in takes it over: the old password, logins and connected apps stop working. This keeps out anyone who signed up with an address that isn't theirs.
