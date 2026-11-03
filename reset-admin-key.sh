#!/usr/bin/env bash
# Reset Admin Password for Grievance / Still With Me Admin Portal
# Usage:
#   ./reset-admin-key.sh "YourNewPassword"
# or run interactively:
#   ./reset-admin-key.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_DIR="${SCRIPT_DIR}/data"
KEY_FILE="${DATA_DIR}/admin.key"
RECOVERY_FILE="${DATA_DIR}/recovery.key"

mkdir -p "${DATA_DIR}"

NEW_KEY="${1:-}"

if [ -z "${NEW_KEY}" ]; then
  echo "=========================================================="
  echo "  Grievance / Still With Me Admin Key Reset Utility"
  echo "=========================================================="
  echo ""
  read -r -s -p "Enter new admin password (minimum 6 characters): " NEW_KEY
  echo ""
  read -r -s -p "Confirm new admin password: " CONFIRM_KEY
  echo ""
  if [ "${NEW_KEY}" != "${CONFIRM_KEY}" ]; then
    echo "Error: Passwords do not match. No changes made." >&2
    exit 1
  fi
fi

# Trim whitespace
NEW_KEY="$(echo "${NEW_KEY}" | xargs)"

if [ ${#NEW_KEY} -lt 6 ]; then
  echo "Error: Password must be at least 6 characters long." >&2
  exit 1
fi

# Write key file with strict permissions
echo "${NEW_KEY}" > "${KEY_FILE}"
chmod 600 "${KEY_FILE}"

echo "=========================================================="
echo " [OK] Admin master password updated successfully!"
echo "----------------------------------------------------------"
echo "  Key File      : ${KEY_FILE}"
echo "  New Password  : ${NEW_KEY}"
if [ -f "${RECOVERY_FILE}" ]; then
  echo "  Emergency Code: $(cat "${RECOVERY_FILE}")"
fi
echo "----------------------------------------------------------"
echo " The running server hot-reloads this key immediately."
echo " You can now sign in at /admin with this new password."
echo "=========================================================="
