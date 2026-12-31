const cloudinaryOff=process.env.CLOUDINARY_DISABLED!=='false'&&Boolean(process.env.R2_PUBLIC_BASE_URL)||process.env.CLOUDINARY_DISABLED==='true';
/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {NEXT_PUBLIC_CLOUDINARY_DISABLED: String(cloudinaryOff), NEXT_PUBLIC_R2_DELIVERY: process.env.NEXT_PUBLIC_R2_DELIVERY || (process.env.R2_PUBLIC_BASE_URL ? 'on' : 'off'), NEXT_PUBLIC_R2_PUBLIC_BASE_URL: process.env.R2_PUBLIC_BASE_URL || 'https://media.momentlymedia.com'},
  serverExternalPackages: ['@sparticuz/chromium', 'playwright-core','ffmpeg-static'],
  outputFileTracingIncludes: {'/api/admin/media/complete':['./node_modules/ffmpeg-static/ffmpeg'],'/api/ai/v2/uploads/complete':['./node_modules/ffmpeg-static/ffmpeg'],'/api/admin/ai/screenshot': ['./node_modules/@sparticuz/chromium/bin/**/*','./public/fonts/*.ttf','./public/ai/invitation-runtime.js']},
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      ...(!cloudinaryOff?[{ protocol: "https", hostname: "res.cloudinary.com" }]:[]),
      {protocol:"https",hostname:"media.momentlymedia.com"},
      { protocol: "https", hostname: "firebasestorage.googleapis.com" },
      { protocol: "https", hostname: "storage.googleapis.com" },
    ],
  },
  outputFileTracingRoot: process.cwd(),
  async headers() {
    return [{source:"/fonts/:path*",headers:[{key:"Access-Control-Allow-Origin",value:"*"}]},{
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
      ],
    }];
  },
};

export default nextConfig;
