import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    // メールの HTML は Worker（Workflow）の中で作るため、DOM のない環境で確かめる
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
