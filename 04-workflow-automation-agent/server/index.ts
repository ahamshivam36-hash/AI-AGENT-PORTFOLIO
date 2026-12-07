import { createApp } from "./app.js";
import { getServerConfig } from "./config.js";

const config = getServerConfig();
const app = createApp();

app.listen(config.port, () => {
  console.log(
    `Exception Desk API listening on http://localhost:${config.port} (Groq key: ${
      config.groqConfigured ? "configured" : "not configured -> template fallback"
    })`
  );
});
