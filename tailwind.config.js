/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontSize: {
        board: ["clamp(1.25rem, 2.2vw, 2.25rem)", { lineHeight: "1.1" }],
        "board-lg": ["clamp(2rem, 4vw, 4rem)", { lineHeight: "1.05" }],
        clock: ["clamp(3rem, 7.5vw, 7.5rem)", { lineHeight: "1.08" }],
      },
      minHeight: { touch: "88px" },
      minWidth: { touch: "88px" },
    },
  },
  plugins: [],
};
