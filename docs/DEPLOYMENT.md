# Deployment Guide

## Prerequisites
- Docker Engine / Docker Desktop with Compose v2
- Node.js LTS & `pnpm` (`corepack` or global `pnpm`)
- Secondary backup volume mounted at `BACKUP_ROOT` (separate disk or offsite sync)
- Reverse proxy with TLS (Caddy / Nginx / cloud ingress) forwarding to port `3000`

## Safe Deployment Flow
```bash
./scripts/deploy.sh
```
Steps performed:
1. Runs `./scripts/backup.sh PRE_DEPLOY` (aborts if backup or restore verification fails).
2. Runs `pnpm run db:migrate` (additive-first Prisma migrations; never drops user data in the same release).
3. Runs `pnpm run build` (`next build --webpack`).
4. Polls `GET /api/v1/health` and fails loudly if unhealthy so the operator can roll back.

## Environment Variables
Copy `.env.example` → `.env` and populate strong secrets (`openssl rand -hex 32` for `SESSION_SECRET`). Never commit `.env`.

## Honest Maintenance Boundary
- **Non-technical Admin / Manager (Web UI):** warehouses, catalog, equipment lists, schedule, visits, work orders, approvals, compliance dates, Excel import/export, users/roles, settings, audit log, system health, and read-only backup status.
- **Technical Maintainer (CLI / Ops):** deployments, TLS/reverse proxy, `.env` secrets, SMTP alerts, cron scheduling, disk capacity, and running `./scripts/restore.sh`.
