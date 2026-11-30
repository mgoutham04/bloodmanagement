// Enables the React JSX transform and Fast Refresh in Vite.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
});
