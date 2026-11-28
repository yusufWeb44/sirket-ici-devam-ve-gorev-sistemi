import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f1f6f8",
          100: "#dce8ee",
          600: "#244c63",
          700: "#1e3a4c",
          800: "#162b38",
          900: "#0f1e28",
        },
      },
    },
  },
  plugins: [],
};
export default config;
