declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    BLOOP_ADMIN_EMAIL?: string;
    BUCKET: R2Bucket;
  }
}
