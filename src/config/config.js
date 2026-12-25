import {z} from "zod";
import {dotenv} from "dotenv"
dotenv.config();
const envSchema = z.object({
    NODE_ENV: z.string(),
    JWT_SECRET:z.string(),
    PORT: z.string(),
    DATABASE_URL:z.string()
})

const env = envSchema.parse(process.env);
export const envConfig = {
    ...env
}