import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#17212b",
        paper: "#f7f5ef",
        line: "#d8d3c8",
        moss: "#667761",
        brick: "#a4553f",
        ocean: "#2f6f89",
      },
    },
  },
  plugins: [],
};

export default config;
