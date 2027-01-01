import cron from "node-cron";
import app from "./app";
import config from "./config";
import { prisma } from "./lib/prisma";
import { connectRedis } from "./lib/redis";
import { sendVisitReminders } from "./modules/booking/booking.reminder";
import { publishDueCampaigns } from "./modules/campaign/campaign.service";

const main = async () => {
    const missing = (["database_url", "jwt_access_secret", "jwt_refresh_secret"] as const).filter((key) => !config[key]);
    if (missing.length) {
        console.log(`Missing in .env: ${missing.map((key) => key.toUpperCase()).join(", ")}`);
        process.exit(1);
    }

    try {
        await prisma.$connect();
        console.log("Connected to the database successfully");
        connectRedis();

        cron.schedule("* * * * *", () => {
            publishDueCampaigns().catch((error) => console.log("Campaign job failed:", error.message));
        });
        cron.schedule(
            "0 18 * * *",
            () => {
                sendVisitReminders().catch((error) => console.log("Reminder job failed:", error.message));
            },
            { timezone: "Asia/Dhaka" },
        );

        app.listen(Number(config.port), () => {
            console.log(`Server is running on port ${config.port}`);
        });
    } catch (error) {
        console.log("Error starting the server:", error);
        await prisma.$disconnect();
        process.exit(1);
    }
};

main();
