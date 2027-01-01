// The tldrq project on Railway. Preview changes with `railway config plan`; they take effect
// with `railway config apply`. The tldrq.com domain is added in the dashboard, because custom
// domains can't be registered from this file.
import { defineRailway, github, postgres, preserve, project, service } from "railway/iac";

export default defineRailway(() => {
  const db = postgres("Postgres");

  const web = service("web", {
    // checkSuites is "Wait for CI": a commit deploys only after its checks pass.
    source: github("pambrose/tldrq", { branch: "master", checkSuites: true }),
    build: "npm run build",
    // A failed migration stops the deployment, and the previous one keeps running.
    preDeploy: "npm run db:migrate",
    start: "npm start",
    healthcheck: "/api/health",
    healthcheckTimeout: 60,
    env: {
      DATABASE_URL: db.env.DATABASE_URL,
      // Install exactly what package-lock.json says. Railway's default is `npm install`.
      RAILPACK_NODE_NPM_INSTALL: "npm ci",
      // Set in Railway's dashboard, and kept as they are
      BETTER_AUTH_URL: preserve(),
      BETTER_AUTH_SECRET: preserve(),
      GITHUB_CLIENT_ID: preserve(),
      GITHUB_CLIENT_SECRET: preserve(),
      GOOGLE_CLIENT_ID: preserve(),
      GOOGLE_CLIENT_SECRET: preserve(),
      SLACK_WEBHOOK_URL: preserve(),
    },
  });

  return project("tldrq", { resources: [db, web] });
});
