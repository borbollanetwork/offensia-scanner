import { defineConfig } from "@caido-community/dev";

const id = "offensia-scanner";
export default defineConfig({
  id,
  name: "OffensIA Scanner",
  description:
    "Scoped passive and active web/API scanner with bounded discovery and evidence-focused checks",
  version: "3.1.3",
  author: {
    name: "Renato Borbolla",
    email: "borbolla@simulacaoadversarial.com",
    url: "https://renatoborbolla.com",
  },
  plugins: [
    {
      kind: "backend",
      id: "backend",
      root: "packages/backend",
    },
    {
      kind: "frontend",
      id: "frontend",
      root: "packages/frontend",
      backend: {
        id: "backend",
      },
    },
  ],
});
