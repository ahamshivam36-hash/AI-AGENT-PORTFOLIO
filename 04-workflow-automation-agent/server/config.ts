import dotenv from "dotenv";
import {
  GROQ_MODEL,
  MAX_AGENT_STEPS,
  MAX_FILE_BYTES,
  MAX_PROMPT_TOKENS,
  SAMPLE_FIXED_AS_OF_DATE,
} from "../shared/schema.js";

dotenv.config({ quiet: true });

export interface ServerConfig {
  port: number;
  groqApiKey: string;
  groqConfigured: boolean;
  model: string;
  maxFileBytes: number;
  maxPromptTokens: number;
  maxAgentSteps: number;
  sampleFixedAsOfDate: string;
}

export function getServerConfig(groqApiKeyOverride?: string): ServerConfig {
  const groqApiKey =
    groqApiKeyOverride !== undefined
      ? groqApiKeyOverride.trim()
      : (process.env.GROQ_API_KEY ?? "").trim();

  const rawPort = Number(process.env.PORT ?? 3001);
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 3001;

  return {
    port,
    groqApiKey,
    groqConfigured: groqApiKey.length > 0,
    model: GROQ_MODEL,
    maxFileBytes: MAX_FILE_BYTES,
    maxPromptTokens: MAX_PROMPT_TOKENS,
    maxAgentSteps: MAX_AGENT_STEPS,
    sampleFixedAsOfDate: SAMPLE_FIXED_AS_OF_DATE,
  };
}
