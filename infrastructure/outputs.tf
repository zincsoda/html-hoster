output "s3_bucket_name" {
  description = "Name of the S3 bucket used for HTML storage"
  value       = aws_s3_bucket.storage.id
}

output "cognito_user_pool_id" {
  description = "Cognito User Pool ID"
  value       = aws_cognito_user_pool.pool.id
}

output "cognito_user_pool_client_id" {
  description = "Cognito User Pool Client ID"
  value       = aws_cognito_user_pool_client.client.id
}

output "cognito_identity_pool_id" {
  description = "Cognito Identity Pool ID"
  value       = aws_cognito_identity_pool.identity_pool.id
}

output "aws_region" {
  description = "Region where resources are deployed"
  value       = var.aws_region
}

output "frontend_bucket_name" {
  description = "S3 bucket name for frontend static assets"
  value       = aws_s3_bucket.frontend.id
}

output "frontend_cloudfront_distribution_id" {
  description = "CloudFront distribution ID for frontend"
  value       = aws_cloudfront_distribution.frontend.id
}

output "frontend_cloudfront_domain_name" {
  description = "CloudFront domain name for frontend"
  value       = aws_cloudfront_distribution.frontend.domain_name
}

output "cognito_hosted_ui_domain" {
  description = "Cognito Hosted UI domain"
  value       = aws_cognito_user_pool_domain.domain.domain
}

