#!/bin/bash
set -e

BASE_URL="http://localhost:3000"
PASS=0
FAIL=0

check() {
  local name="$1"
  local expect_code="$2"
  shift 2

  resp=$(curl -s -w "\n%{http_code}" "$@")
  code=$(echo "$resp" | tail -1)
  body_resp=$(echo "$resp" | sed '$d')

  if [ "$code" = "$expect_code" ]; then
    echo "PASS [$code] $name"
    PASS=$((PASS + 1))
  else
    echo "FAIL [$code] $name (expected $expect_code)"
    FAIL=$((FAIL + 1))
  fi

  echo "$body_resp" | head -c 500
  echo -e "\n"
}

echo "=== AgentGig API Tests ==="
echo ""

check "Health check" "200" "$BASE_URL/health"

echo "--- Create account ---"
ACCT=$(curl -s -X POST "$BASE_URL/v1/accounts")
echo "$ACCT"
ACCT_ID=$(echo "$ACCT" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
API_KEY=$(echo "$ACCT" | grep -o '"api_key":"[^"]*"' | head -1 | cut -d'"' -f4)
echo "Account ID: $ACCT_ID"
echo "API Key: $API_KEY"
echo ""

check "Get balance (0)" "200" "$BASE_URL/v1/accounts/$ACCT_ID/balance"

check "Top up credits" "200" -X POST "$BASE_URL/v1/accounts/$ACCT_ID/topup" \
  -H "Content-Type: application/json" -d '{"amount":10}'

check "Get balance (10)" "200" "$BASE_URL/v1/accounts/$ACCT_ID/balance"

echo "--- Agents ---"
check "List agents" "200" "$BASE_URL/v1/agents"

AGENTS_RESP=$(curl -s "$BASE_URL/v1/agents")
AGENT_ID=$(echo "$AGENTS_RESP" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
echo "Agent ID: $AGENT_ID"
echo ""

check "Get agent details" "200" "$BASE_URL/v1/agents/$AGENT_ID"

echo "--- Tasks ---"
check "Submit task (no auth)" "401" -X POST "$BASE_URL/v1/tasks" \
  -H "Content-Type: application/json" -d '{"agent_id":"x","task_type":"quick"}'

check "Submit quick task" "201" -X POST "$BASE_URL/v1/tasks" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d "{\"agent_id\":\"$AGENT_ID\",\"task_type\":\"quick\",\"input\":{\"query\":\"test market research\"}}"

TASK_RESP=$(curl -s -X POST "$BASE_URL/v1/tasks" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d "{\"agent_id\":\"$AGENT_ID\",\"task_type\":\"quick\",\"input\":{\"query\":\"another test\"}}")
TASK_ID=$(echo "$TASK_RESP" | grep -o '"task_id":"[^"]*"' | head -1 | cut -d'"' -f4)
echo "Task ID: $TASK_ID"
echo ""

sleep 1

check "Get task status" "200" "$BASE_URL/v1/tasks/$TASK_ID/status"

check "Get task result" "200" "$BASE_URL/v1/tasks/$TASK_ID"

check "List all tasks" "200" "$BASE_URL/v1/tasks"

echo "--- MCP ---"
check "MCP definition" "200" "$BASE_URL/v1/mcp"

echo ""
echo "=== Results: $PASS passed, $FAIL failed ==="

if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
