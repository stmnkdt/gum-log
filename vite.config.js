import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages serves project sites from https://<user>.github.io/<repo>/
// so `base` must match your repo name exactly (with slashes on both sides).
// If you deploy to a custom domain or to <user>.github.io (a "user site" repo
// named exactly "<user>.github.io"), set base back to "/".
export default defineConfig({
  plugins: [react()],
  base: "/gum-log/",
});
