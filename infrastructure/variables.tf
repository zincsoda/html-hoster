variable "aws_region" {
  description = "AWS region to deploy into"
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Project name prefix for resources"
  type        = string
  default     = "html-hoster"
}

variable "bucket_name" {
  description = "Globally-unique S3 bucket name for HTML storage"
  type        = string
}

variable "frontend_bucket_name" {
  description = "Optional override for frontend hosting bucket name"
  type        = string
  default     = null
}

