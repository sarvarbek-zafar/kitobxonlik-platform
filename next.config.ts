import type { NextConfig } from "next";

// /api/py/* so'rovlari Python (FastAPI) funksiyasiga yo'naltiriladi.
// Lokal: uvicorn (port 8000). Vercel: api/index.py serverless funksiyasi.
const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/py/:path*",
        destination:
          process.env.NODE_ENV === "development"
            ? "http://127.0.0.1:8000/api/py/:path*"
            : "/api/",
      },
    ];
  },
};

export default nextConfig;
