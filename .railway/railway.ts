// The tldrq project on Railway. Preview changes with `railway config plan`; they take effect
// with `railway config apply`.
import { defineRailway, github, postgres, preserve, project, service } from "railway/iac";

export default defineRailway(() => {
  const db = postgres("Postgres");

  const web = service("web", {
    source: github("pambrose/tldrq", { branch: "master" }),
    build: "npm run build",
    // A failed migration stops the deployment, and the previous one keeps running.
    preDeploy: "npm run db:migrate",
    start: "npm start",
    healthcheck: "/api/health",
    healthcheckTimeout: 60,
    domains: ["tldrq.com"],
    env: {
      DATABASE_URL: db.env.DATABASE_URL,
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
