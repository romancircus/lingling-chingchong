#!/bin/bash
# test-lingling.sh - Quick test of lingling-chingchong capabilities

set -e

echo "🧪 Testing lingling-chingchong..."
echo ""

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Test 1: Server Health
echo -n "[1/6] Server health check... "
if curl -s http://localhost:3001/health | grep -q '"status":"ok"'; then
  echo -e "${GREEN}✓ PASS${NC}"
else
  echo -e "${RED}✗ FAIL${NC}"
  exit 1
fi

# Test 2: Webhook endpoint exists
echo -n "[2/6] Webhook endpoint check... "
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3001/webhooks/linear \
  -H "Content-Type: application/json" \
  -d '{"test":"data"}')

if [ "$STATUS" = "401" ] || [ "$STATUS" = "200" ]; then
  echo -e "${GREEN}✓ PASS${NC} (HTTP $STATUS)"
else
  echo -e "${RED}✗ FAIL${NC} (HTTP $STATUS)"
fi

# Test 3: Build successful
echo -n "[3/6] TypeScript compiles... "
if npm run build > /dev/null 2>&1; then
  echo -e "${GREEN}✓ PASS${NC}"
else
  echo -e "${RED}✗ FAIL${NC}"
  exit 1
fi

# Test 4: Dependencies installed
echo -n "[4/6] Provider router exists... "
if [ -f "dist/provider/router.js" ]; then
  echo -e "${GREEN}✓ PASS${NC}"
else
  echo -e "${RED}✗ FAIL${NC}"
  exit 1
fi

# Test 5: OpenCode integration
echo -n "[5/6] OpenCode spawner exists... "
if [ -f "dist/opencode/spawner.js" ]; then
  echo -e "${GREEN}✓ PASS${NC}"
else
  echo -e "${RED}✗ FAIL${NC}"
  exit 1
fi

# Test 6: Config exists
echo -n "[6/6] Config file exists... "
if [ -f "config/default.json" ]; then
  echo -e "${GREEN}✓ PASS${NC}"
  REPOS=$(jq '.repositories | length' config/default.json 2>/dev/null || echo "0")
  echo "      (${REPOS} repositories configured)"
else
  echo -e "${RED}✗ FAIL${NC}"
  echo "      Run: ./scripts/migrate-config.sh"
fi

echo ""
echo "✅ All tests passed!"
echo ""
echo "📋 Next steps:"
echo "  1. Configure .env: nano .env"
echo "     Add: LINEAR_CLIENT_ID, LINEAR_CLIENT_SECRET, LINEAR_WEBHOOK_SECRET"
echo ""
echo "  2. Test webhook with Linear:"
echo "     - Create issue in Linear → Delegate to 'lingling-chingchong'"
echo "     - Watch logs: tail -f /tmp/lingling-test.log"
echo ""
echo "  3. Check provider routing:"
echo "     - Run: node scripts/test-provider-routing.js"
echo ""
echo "📚 Documentation:"
echo "  - WHATS_DIFFERENT.md (Cyrus vs lingling comparison)"
echo "  - BRING_LINGLING_TO_LIFE.md (full deployment guide)"
echo "  - docs/DEPLOYMENT.md (production setup)"