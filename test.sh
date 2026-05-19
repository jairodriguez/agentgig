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

  echo "$body_resp" | head -c 400
  echo -e "\n"
}

echo "=== AgentGig Phase 2 Tests ==="
echo ""

check "Health check" "200" "$BASE_URL/health"

echo "=== BUYER FLOW ==="
echo ""

echo "--- Create buyer account ---"
ACCT=$(curl -s -X POST "$BASE_URL/v1/accounts")
ACCT_ID=$(echo "$ACCT" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
API_KEY=$(echo "$ACCT" | grep -o '"api_key":"[^"]*"' | head -1 | cut -d'"' -f4)
echo "Buyer: $ACCT_ID / $API_KEY"
echo ""

check "Top up credits" "200" -X POST "$BASE_URL/v1/accounts/$ACCT_ID/topup" \
  -H "Content-Type: application/json" -d '{"amount":50}'

echo "=== PROVIDER FLOW ==="
echo ""

echo "--- Register as provider ---"
PROV=$(curl -s -X POST "$BASE_URL/v1/providers" \
  -H "Content-Type: application/json" -d '{"name":"Test Provider","email":"test@example.com"}')
echo "$PROV"
PROV_ID=$(echo "$PROV" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
PROV_KEY=$(echo "$PROV" | grep -o '"api_key":"[^"]*"' | head -1 | cut -d'"' -f4)
echo "Provider: $PROV_ID / $PROV_KEY"
echo ""

check "Provider registers agent" "201" -X POST "$BASE_URL/v1/providers/agents" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $PROV_KEY" \
  -d '{"name":"Sentiment Analyzer","description":"Analyzes text sentiment and tone","capabilities":{"task_types":["quick","standard"],"input_format":{"text":"string"}},"pricing":{"quick":1.0,"standard":2.5},"hosting_type":"platform"}'

check "Provider lists their agents" "200" "$BASE_URL/v1/providers/agents" \
  -H "Authorization: Bearer $PROV_KEY"

PROV_AGENT_RESP=$(curl -s "$BASE_URL/v1/providers/agents" -H "Authorization: Bearer $PROV_KEY")
PROV_AGENT_ID=$(echo "$PROV_AGENT_RESP" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
echo "Provider agent ID: $PROV_AGENT_ID"
echo ""

echo "=== SELF-HOSTED AGENT ==="
echo ""

check "Register self-hosted agent (no endpoint)" "400" -X POST "$BASE_URL/v1/providers/agents" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $PROV_KEY" \
  -d '{"name":"Bad Agent","description":"Missing endpoint","capabilities":{"task_types":["test"]},"pricing":{"test":1},"hosting_type":"self-hosted"}'

echo "=== MARKETPLACE ==="
echo ""

check "List marketplace agents" "200" "$BASE_URL/v1/agents"

AGENTS_RESP=$(curl -s "$BASE_URL/v1/agents")
AGENT_ID=$(echo "$AGENTS_RESP" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
echo "First agent ID: $AGENT_ID"
echo ""

echo "=== TASK FLOW WITH REVENUE SPLIT ==="
echo ""

check "Submit task to seeded agent" "201" -X POST "$BASE_URL/v1/tasks" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d "{\"agent_id\":\"$AGENT_ID\",\"task_type\":\"standard\",\"input\":{\"query\":\"test research\"}}"

TASK_RESP=$(curl -s -X POST "$BASE_URL/v1/tasks" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d "{\"agent_id\":\"$AGENT_ID\",\"task_type\":\"quick\",\"input\":{\"query\":\"revenue split test\"}}")
TASK_ID=$(echo "$TASK_RESP" | grep -o '"task_id":"[^"]*"' | head -1 | cut -d'"' -f4)
echo "Task ID: $TASK_ID"
echo ""

sleep 1

check "Task completed" "200" "$BASE_URL/v1/tasks/$TASK_ID/status"

echo "=== PROVIDER EARNINGS ==="
echo ""

check "Provider checks earnings" "200" "$BASE_URL/v1/providers/earnings" \
  -H "Authorization: Bearer $PROV_KEY"

check "Provider payout (insufficient)" "400" -X POST "$BASE_URL/v1/providers/payouts" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $PROV_KEY" \
  -d '{"amount":1}'

echo "=== MCP ==="
echo ""

check "MCP definition" "200" "$BASE_URL/v1/mcp"

echo ""
echo "=== Results: $PASS passed, $FAIL failed ==="

if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
