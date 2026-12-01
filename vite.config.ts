import { resolve } from "node:path";
import { writeFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createAdminMiddleware } from "./server/adminApi";
import { createAccountRegistrationMiddleware } from "./server/accountRegistrationApi";
import { createAuthMiddleware } from "./server/auth";
import { createCardImageMiddleware } from "./server/cardImageApi";
import { createComparisonMiddleware } from "./server/comparisonApi";
import { createHareruyaBuyMiddleware } from "./server/hareruyaBuyApi";
import { createPopPlacementMiddleware } from "./server/popPlacementApi";
import { createTweetHistoryMiddleware } from "./server/tweetHistoryApi";
import { startComparisonSourceWatch } from "./server/comparisonSourceWatch";
import { startDailyRefreshSchedule } from "./server/dailyRefreshSchedule";
import { startHareruyaPriceSchedule } from "./server/hareruyaPriceSchedule";
import { ensureAccountStoreFile } from "./server/accountStore";
import { ensureAdminSettingsFile } from "./server/adminStore";
import { ensureComparisonDataFile } from "./server/config";
import { ensurePopPlacementDataFile } from "./server/popPlacementBackup";

const isProductionBuild = process.env.NODE_ENV === "production";
const appBuildId = isProductionBuild
  ? `${process.env.RENDER_GIT_COMMIT ?? "unknown"}-${Date.now()}`
  : "dev";

export default defineConfig({
  define: {
    __APP_BUILD_ID__: JSON.stringify(appBuildId),
  },
  plugins: [
    react(),
    {
      name: "pop-build-id",
      closeBundle() {
        if (!isProductionBuild) return;
        writeFileSync(resolve("dist/build-id.txt"), appBuildId, "utf8");
      },
    },
    {
      name: "pop-tool-api",
      configureServer(server) {
        ensureComparisonDataFile();
        ensurePopPlacementDataFile();
        ensureAdminSettingsFile();
        ensureAccountStoreFile();

        server.middlewares.use(createAccountRegistrationMiddleware());
        server.middlewares.use(createAuthMiddleware());
        server.middlewares.use(createComparisonMiddleware());
        server.middlewares.use(createHareruyaBuyMiddleware());
        server.middlewares.use(createCardImageMiddleware());
        server.middlewares.use(createAdminMiddleware());
        server.middlewares.use(createTweetHistoryMiddleware());
        server.middlewares.use(createPopPlacementMiddleware());

        const stopComparisonWatch = startComparisonSourceWatch();
        const stopDailyRefresh = startDailyRefreshSchedule();
        const stopHareruyaPriceSchedule = startHareruyaPriceSchedule();
        server.httpServer?.once("close", () => {
          stopComparisonWatch();
          stopDailyRefresh();
          stopHareruyaPriceSchedule();
        });
      },
      configurePreviewServer(server) {
        server.middlewares.use(createAccountRegistrationMiddleware());
        server.middlewares.use(createAuthMiddleware());
        server.middlewares.use(createComparisonMiddleware());
        server.middlewares.use(createHareruyaBuyMiddleware());
        server.middlewares.use(createCardImageMiddleware());
        server.middlewares.use(createAdminMiddleware());
        server.middlewares.use(createTweetHistoryMiddleware());
        server.middlewares.use(createPopPlacementMiddleware());
      },
    },
  ],
  server: {
    port: 5173,
    open: true,
  },
});
