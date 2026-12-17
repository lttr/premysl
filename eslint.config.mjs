// @ts-check
// ESLint covers only what oxlint (`vp lint`) can't read: Vue <template> rules.
import prettier from "eslint-config-prettier/flat"
import oxlint from "eslint-plugin-oxlint"
import { withNuxt } from "./.nuxt/eslint.config.mjs"

export default withNuxt({
  ignores: ["**/*.{js,mjs,cjs,ts,mts,cts}"],
  rules: {
    "vue/multi-word-component-names": "off",
    "vue/require-default-prop": "off",
  },
})
  .append(oxlint.buildFromConfigFile("./vite.config.ts"))
  .append(prettier)
