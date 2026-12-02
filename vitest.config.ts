import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "jsdom",
        include: ["source/**/*.test.ts"],
        clearMocks: true,
        coverage: {
            enabled: true,
            exclude: ["**/node_modules/**", "**/mocks/**"],
            // a bit below the current coverage (about 100% / 99%), so it can't slip without notice
            thresholds: {
                statements: 99,
                branches: 98,
                functions: 99,
                lines: 99,
            },
        },
    },
});
