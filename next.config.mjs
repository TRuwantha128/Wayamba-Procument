/** @type {import('next').NextConfig} */
const nextConfig = {
  // Build a self-contained server bundle so the whole system can be copied to
  // the university server (or a Docker image) and started with `node server.js`.
  output: "standalone",

  // Do not write an AGENTS.md file into the project.
  agentRules: false,

  // Node-side libraries used by the API code. They are kept outside the
  // bundler so they behave exactly as they did on the Express server
  // (native modules, font files inside pdfkit, template files, etc.).
  serverExternalPackages: [
    "pg",
    "bcrypt",
    "pdfkit",
    "exceljs",
    "multer",
    "nodemailer",
    "web-push",
    "qrcode",
    "jsonwebtoken",
    "@aws-sdk/client-s3",
  ],


  // Uploaded documents can be large (15-20 MB limits are enforced per route).
  experimental: {
    serverActions: {
      bodySizeLimit: "25mb",
    },
  },
};

export default nextConfig;
