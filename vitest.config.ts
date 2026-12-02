import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "jsdom",
        include: ["source/**/*.test.ts"],
        clearMocks: true,
        coverage: {
            enabled: true,
            exclude: ["**/node_modules/**", "**/mocks/**"],
            // a bit below the current coverage (about 99% / 97%), so it can't slip without notice
            thresholds: {
                statements: 98,
                branches: 95,
                functions: 98,
                lines: 98,
            },
        },
    },
});
