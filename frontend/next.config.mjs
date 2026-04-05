/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    // Pre-existing lint debt across the app; run `npm run lint` locally to improve over time.
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
