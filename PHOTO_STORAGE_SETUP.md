# Patient photo storage setup

Patient images are stored in a private Cloudflare R2 bucket. Neon stores only the photo's patient ID, date, file metadata, and private object key.

## Cloudflare R2

1. In Cloudflare, open **Storage & databases → R2** and create a Standard storage bucket named `prime-care-patient-photos`.
2. Keep **Public Development URL** and public bucket access disabled.
3. Create an R2 API token scoped only to this bucket with object read and write permission.
4. Copy these entries into your real `.env` file and replace the placeholders. Do not put real credentials in `.env.example`:

```env
R2_ACCOUNT_ID="your-cloudflare-account-id"
R2_ACCESS_KEY_ID="your-bucket-scoped-access-key-id"
R2_SECRET_ACCESS_KEY="your-bucket-scoped-secret-access-key"
R2_BUCKET_NAME="prime-care-patient-photos"
```

5. Restart the server. It creates the `patient_photos` metadata table automatically.

`npm run dev` loads the local `.env` automatically and restarts when backend files change. In production, add the same four values in the deployment provider's environment-variable settings and redeploy the application.

No R2 CORS rule is required. Browsers upload to and read from the authenticated Prime Care API; the bucket is never exposed directly.

## Security notes

- Never commit `.env` or R2 credentials.
- Use a bucket-scoped token instead of an account-wide token.
- Patient photo responses use `private, no-store` browser caching.
- Free storage quotas do not by themselves provide healthcare regulatory compliance. Confirm the legal and contractual requirements that apply to the clinic before storing real patient images.

Official references: [R2 pricing](https://developers.cloudflare.com/r2/pricing/), [R2 API tokens](https://developers.cloudflare.com/r2/api/tokens/), and [private/public bucket behavior](https://developers.cloudflare.com/r2/buckets/public-buckets/).
