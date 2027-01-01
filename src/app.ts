import cookieParser from "cookie-parser";
import cors from "cors";
import express, { Application, Request, Response } from "express";
import config from "./config";
import { globalErrorHandller } from "./middleware/globalError";
import { notFound } from "./middleware/notFound";
import { authRoutes } from "./modules/auth/auth.route";
import { bookingRoutes } from "./modules/booking/booking.route";
import { campaignRoutes } from "./modules/campaign/campaign.route";
import { categoryRoutes } from "./modules/category/category.route";
import { chatRoutes } from "./modules/chat/chat.route";
import { familyRoutes } from "./modules/family/family.route";
import { insightRoutes } from "./modules/insight/insight.route";
import { invoiceRoutes } from "./modules/invoice/invoice.route";
import { labRoutes } from "./modules/lab/lab.route";
import { notificationRoutes } from "./modules/notification/notification.route";
import { packageRoutes } from "./modules/package/package.route";
import { paymentRoutes } from "./modules/payment/payment.route";
import { reportRoutes } from "./modules/report/report.route";
import { reviewRoutes } from "./modules/review/review.route";
import { sampleRoutes } from "./modules/sample/sample.route";
import { settingRoutes } from "./modules/setting/setting.route";
import { statsRoutes } from "./modules/stats/stats.route";
import { supportRoutes } from "./modules/support/support.route";
import { testRoutes } from "./modules/test/test.route";
import { userRoutes } from "./modules/user/user.route";

const app: Application = express();

app.use(cors({ origin: config.app_url, credentials: true }));
app.use(express.json());
app.use(cookieParser());
// So a handler can read req.body.x even when no body was sent
app.use((req, res, next) => {
    req.body ??= {};
    next();
});

app.get("/", (req: Request, res: Response) => {
    res.json({ success: true, message: "MediConnect API is running" });
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/tests", testRoutes);
app.use("/api/labs", labRoutes);
app.use("/api/packages", packageRoutes);
app.use("/api/family", familyRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/samples", sampleRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/invoices", invoiceRoutes);
app.use("/api/insights", insightRoutes);
app.use("/api/settings", settingRoutes);
app.use("/api/campaigns", campaignRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/support", supportRoutes);

app.use(notFound);
app.use(globalErrorHandller);

export default app;
