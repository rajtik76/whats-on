import { defineConfig } from "vite-plus";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  pack: {
    entry: { index: "src/index.ts", ics: "src/ics/index.ts" },
    dts: {
      generator: "tsrs",
    },
    exports: true,
  },
  lint: {
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  test: {
    coverage: {
      provider: "v8",
      include: ["src/**"],
      thresholds: { 100: true },
    },
  },
  fmt: {},
});
