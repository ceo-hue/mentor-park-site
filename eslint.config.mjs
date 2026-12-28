import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // 일부러 안 쓰는 값(_로 시작)과 나머지를 골라낼 때 빼 둔 값은 괜찮다
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true }],
    },
  },
  {
    // 홈페이지 3D 장면·모션 효과: 따로 손볼 때까지 경고로만 알린다
    files: ["src/components/**", "src/motion/**"],
    rules: {
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "@next/next/no-html-link-for-pages": "warn",
    },
  },
  globalIgnores([".next/**", "assets/dive-preview/**", "out/**", "build/**", ".data/**", ".claude/**", "next-env.d.ts"]),
]);
