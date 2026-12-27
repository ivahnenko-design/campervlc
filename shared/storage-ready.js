// Is there a way into the storage here? On Vercel the store is connected without a
// token: the platform signs the function in, only BLOB_STORE_ID is set. The token is
// for a computer (scripts/backup.mjs). Without either (a local build) pages use the code.
export const storageReady = (env = process.env) =>
  Boolean(env.BLOB_READ_WRITE_TOKEN || env.BLOB_STORE_ID);
