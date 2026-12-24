import tailwindcss from "@tailwindcss/vite";
export default {
  build: {
    rolldownOptions: {
      onLog(level, log, handler) {
        if (log.code !== "MODULE_LEVEL_DIRECTIVE") handler(level, log);
      },
    },
  },
  plugins: [tailwindcss()],
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
};
