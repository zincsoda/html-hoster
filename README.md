# HTML Hoster

A small serverless app for uploading, listing, and sharing HTML files via pre‑signed URLs on AWS.

## High‑level architecture

- **Frontend**: React (Vite) single‑page app hosted on private S3 + CloudFront.
- **Auth**: Amazon Cognito User Pool + Identity Pool.
- **Storage**: Private S3 bucket with per‑identity prefixes (`private/<cognito-identity-id>/...`).
- **CI uploads**: CI job uploads HTML reports directly into a specific user’s prefix.
- **IaC**: Terraform for all AWS resources.

## Layout

- `infrastructure/` – Terraform configuration for S3, Cognito, IAM, CloudFront.
- `frontend/` – React app for uploading/listing/generating share links.
- `.github/workflows/` – GitHub Actions workflow for CI uploads.

## Getting started

1. **Provision AWS resources**

   ```bash
   cd infrastructure
   terraform init
   terraform apply
   ```

2. **Configure the frontend**

   Take the outputs from Terraform and create `frontend/.env`:

   ```bash
   cd ../frontend
   cp .env.example .env
   # edit .env with your values from terraform outputs
   ```

3. **Create a Cognito test user**

   ```bash
   aws cognito-idp sign-up \
     --region <aws_region> \
     --client-id <cognito_user_pool_client_id> \
     --username you@example.com \
     --password 'YourStrongPassword123!'
   ```

   Then confirm the user in AWS Console (or with `admin-confirm-sign-up`).

4. **Run the frontend locally**

   ```bash
   npm install
   npm run dev
   ```

5. **Configure CI (optional)**

- Add `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` as repo secrets.
- Set the S3 bucket name and target user ID in the workflow or via env vars.

## Deploying

### One‑shot infra + frontend deploy (from your machine)

From the repo root:

```bash
./deploy-all.sh
```

This will:

- run `terraform init -upgrade && terraform apply -auto-approve` in `infrastructure/`
- build the Vite app in `frontend/`
- sync `frontend/dist` to the frontend S3 bucket
- invalidate the CloudFront cache

### Frontend‑only deploy (infra already applied)

```bash
./deploy-frontend.sh
```

This will build `frontend`, sync `dist/` to the frontend bucket, and invalidate CloudFront using the Terraform outputs.

## Hosted UI auth notes

- Terraform configures Cognito Hosted UI callback/logout URLs for:
  - `http://localhost:5173`
  - your CloudFront frontend URL
- Local/dev and deployed builds need these env vars in `frontend/.env`:
  - `VITE_AWS_REGION`
  - `VITE_S3_BUCKET_NAME`
  - `VITE_COGNITO_USER_POOL_ID`
  - `VITE_COGNITO_USER_POOL_CLIENT_ID`
  - `VITE_COGNITO_IDENTITY_POOL_ID`
  - `VITE_COGNITO_DOMAIN`
- The deploy script uses Terraform outputs and injects these values at build time automatically.

