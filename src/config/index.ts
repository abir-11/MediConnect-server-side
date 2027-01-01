import dotenv from "dotenv";
import path from "path";

dotenv.config({
    path: path.join(process.cwd(), ".env"),
});

export default {
    port: process.env.PORT || "5000",
    database_url: process.env.DATABASE_URL,
    redis_url: process.env.REDIS_URL,
    app_url: process.env.APP_URL || "http://localhost:3000",
    bcrypt_salt_rounds: process.env.BCRYPT_SALR_ROUNDS || "10",
    jwt_access_secret: process.env.JWT_ACCESS_SECRET!,
    jwt_refresh_secret: process.env.JWT_REFRESH_SECRET!,
    jwt_access_exprires_in: process.env.JWT_ACCESS_EXPRIRES_IN || "1d",
    jwt_refresh_exprires_in: process.env.JWT_REFRESH_EXPRIRES_IN || "7d",
    stripe_secret_key: process.env.STRIPE_SECRET_KEY,
    stripe_webhook_secret: process.env.STRIPE_WEBHOOK_SECRET,
};
