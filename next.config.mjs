const storage = process.env.NEXT_PUBLIC_SUPABASE_URL

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The Placements page shows headshots with next/image, which resizes them
  // (some originals are over 10 MB). Only this project's own storage is allowed:
  // a *.supabase.co pattern would let anyone push images from any Supabase
  // project through our optimizer.
  images: {
    remotePatterns: storage
      ? [{ protocol: 'https', hostname: new URL(storage).hostname, pathname: '/storage/v1/object/public/**' }]
      : [],
    deviceSizes: [640, 828, 1200],
    imageSizes: [128, 256, 384],
    minimumCacheTTL: 31 * 86_400,
  },

  // The old shared-key admin panel and member hub now live in the member portal.
  async redirects() {
    return [
      { source: '/hub', destination: '/portal', permanent: false },
      { source: '/hub/resources', destination: '/portal/resources', permanent: false },
      { source: '/hub/tools', destination: '/portal', permanent: false },
      { source: '/admin', destination: '/portal/admin', permanent: false },
      { source: '/admin/members', destination: '/portal/admin/members', permanent: false },
      { source: '/admin/users', destination: '/portal/admin/members', permanent: false },
      { source: '/admin/content', destination: '/portal/content', permanent: false },
      { source: '/admin/resources', destination: '/portal/resources', permanent: false },
      { source: '/admin/announcements', destination: '/portal', permanent: false },
      { source: '/portal/admin/transition', destination: '/portal/admin/settings', permanent: false },
      // Markets moved to the Dashboard, the password to My Profile.
      { source: '/portal/tools', destination: '/portal', permanent: false },
      { source: '/portal/account', destination: '/portal/profile#password', permanent: false },
    ]
  },

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        ],
      },
    ]
  },
}

export default nextConfig
