#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INFRA_DIR="${ROOT_DIR}/infrastructure"
FRONTEND_DIR="${ROOT_DIR}/frontend"

echo "Building frontend..."
echo "Fetching Terraform outputs..."
AWS_REGION="$(cd "${INFRA_DIR}" && terraform output -raw aws_region)"
S3_BUCKET_NAME="$(cd "${INFRA_DIR}" && terraform output -raw s3_bucket_name)"
COGNITO_USER_POOL_ID="$(cd "${INFRA_DIR}" && terraform output -raw cognito_user_pool_id)"
COGNITO_USER_POOL_CLIENT_ID="$(cd "${INFRA_DIR}" && terraform output -raw cognito_user_pool_client_id)"
COGNITO_IDENTITY_POOL_ID="$(cd "${INFRA_DIR}" && terraform output -raw cognito_identity_pool_id)"
COGNITO_HOSTED_UI_DOMAIN="$(cd "${INFRA_DIR}" && terraform output -raw cognito_hosted_ui_domain)"
FRONTEND_BUCKET="$(cd "${INFRA_DIR}" && terraform output -raw frontend_bucket_name)"
DISTRIBUTION_ID="$(cd "${INFRA_DIR}" && terraform output -raw frontend_cloudfront_distribution_id)"

# Terraform may output only the Cognito domain prefix. Normalize to full hosted UI domain.
if [[ "${COGNITO_HOSTED_UI_DOMAIN}" != *".amazoncognito.com" ]]; then
  COGNITO_HOSTED_UI_DOMAIN="${COGNITO_HOSTED_UI_DOMAIN}.auth.${AWS_REGION}.amazoncognito.com"
fi

cd "${FRONTEND_DIR}"
npm install
VITE_AWS_REGION="${AWS_REGION}" \
VITE_S3_BUCKET_NAME="${S3_BUCKET_NAME}" \
VITE_COGNITO_USER_POOL_ID="${COGNITO_USER_POOL_ID}" \
VITE_COGNITO_USER_POOL_CLIENT_ID="${COGNITO_USER_POOL_CLIENT_ID}" \
VITE_COGNITO_IDENTITY_POOL_ID="${COGNITO_IDENTITY_POOL_ID}" \
VITE_COGNITO_DOMAIN="${COGNITO_HOSTED_UI_DOMAIN}" \
  npm run build

echo "Syncing dist/ to s3://${FRONTEND_BUCKET}..."
aws s3 sync "${FRONTEND_DIR}/dist" "s3://${FRONTEND_BUCKET}" --delete

echo "Invalidating CloudFront cache (${DISTRIBUTION_ID})..."
aws cloudfront create-invalidation \
  --distribution-id "${DISTRIBUTION_ID}" \
  --paths "/*"

echo "Deployed. Frontend URL:"
cd "${INFRA_DIR}"
terraform output -raw frontend_cloudfront_domain_name

