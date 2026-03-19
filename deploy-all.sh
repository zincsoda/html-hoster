#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INFRA_DIR="${ROOT_DIR}/infrastructure"

echo "Applying Terraform infrastructure..."
cd "${INFRA_DIR}"
terraform init -upgrade
terraform apply -auto-approve

cd "${ROOT_DIR}"
./deploy-frontend.sh

