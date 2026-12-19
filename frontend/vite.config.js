import { viteSingleFile } from "vite-plugin-singlefile";

export default {
  plugins: [viteSingleFile()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/health": "http://127.0.0.1:8000",
    },
  },
};
