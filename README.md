# lingling-chingchong

OpenCode-native Linear agent that replicates Cyrus's autonomous execution capabilities with multi-tier fallback routing.

## Overview

A custom Linear agent that replicates Cyrus's core functionality but uses OpenCode (with GLM 4.7/Kimi k2.5) as the primary AI provider instead of Anthropic. Built with multi-tier fallback: Claude Code subscription → OpenCode → Claude Code API.

## Architecture

```
Linear Webhook → Router Engine → Session Manager → Worktree Manager → OpenCode Spawner
```

**Built-in Multi-Tier Provider Routing:**
1. **Primary:** Claude Code subscription (your Claude sub)
2. **Fallback 1:** OpenCode GLM 4.7 / Kimi k2.5
3. **Fallback 2:** Claude Code API key

## Key Features

| Feature | Cyrus | lingling-chingchong |
|---------|-------|-------------------|
| AI SDK | Claude Agent SDK | OpenCode SDK |
| Providers | Anthropic only | Multi-tier routing |
| Health Checks | ❌ | ✅ (circuit breaker) |
| Rate Limit Handling | Manual | Auto-fallback |
| Session Tracking | Custom | Minimal |

## Installation

```bash
cd ~/Applications/lingling-chingchong
npm install
npm run build
# Systemd setup
./scripts/setup.sh
```

## Configuration

Environment variables:
```bash
CLAUDE_CODE_ACCESS_TOKEN=sk-ant-xxxxx
OPENCODE_API_KEY=sk-z2IfQcckYqGzWalhfdorEFp96yuERMbWja
CLAUDE_CODE_API_KEY=sk-ant-yyyy
```

Repository routing: Reuses `~/.cyrus/config.json`.

## Usage

1. Delegate issue in Linear to "lingling-chingchong"
2. Webhook received → routes to repository
3. Creates git worktree → spawns OpenCode session
4. Auto-commits on completion → posts updates to Linear

## Status

**Phase 1-4:** 22 issues tracked in Linear project "lingling-chingchong"

- ROM-163 to ROM-167: Foundation (webhook, routing, OpenCode SDK)
- ROM-168 to ROM-172: Multi-tier provider routing
- ROM-173 to ROM-177: Session manager & scheduler
- ROM-178 to ROM-183: Testing & production deployment

See [PLAN.md](PLAN.md) for full implementation details.

## Reusing Cyrus Components (Apache 2.0)

- LinearEventTransport - Webhook verification
- RepositoryRouter - Issue routing logic
- GitService - Worktree operations

## License

Apache 2.0 (reuses Cyrus infrastructure)