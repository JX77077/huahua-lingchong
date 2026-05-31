import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        pixel: ['"Press Start 2P"', "monospace"],
      },
      colors: {
        leaf: {
          50: "#f1f8ec",
          100: "#dcefce",
          300: "#a8d676",
          500: "#6fb13a",
          700: "#4a7d22",
          900: "#2c4d12",
        },
        soil: "#7a5230",
        sky: "#bfe3f0",
      },
      keyframes: {
        float: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
        blink: {
          "0%,90%,100%": { transform: "scaleY(1)" },
          "95%": { transform: "scaleY(0.1)" },
        },
        pop: {
          "0%": { transform: "scale(0)", opacity: "0" },
          "60%": { transform: "scale(1.15)", opacity: "1" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        shake: {
          "0%,100%": { transform: "translateX(0) rotate(0)" },
          "25%": { transform: "translateX(-2px) rotate(-3deg)" },
          "75%": { transform: "translateX(2px) rotate(3deg)" },
        },
        sparkle: {
          "0%,100%": { opacity: "0.2", transform: "scale(0.8)" },
          "50%": { opacity: "1", transform: "scale(1.2)" },
        },
      },
      animation: {
        float: "float 3s ease-in-out infinite",
        blink: "blink 4s linear infinite",
        pop: "pop 0.5s cubic-bezier(0.18,0.89,0.32,1.28) forwards",
        shake: "shake 0.4s ease-in-out infinite",
        sparkle: "sparkle 1.5s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
