# Kanban Task: Quantify AI Waitlist & Admin Dashboard

## Task Overview
- **Title**: Implement waitlist feature and admin dashboard
- **Assignee**: glm profile
- **Status**: In progress
- **Priority**: High
- **Due Date**: December 2026

## What's Done
1. ✅ Created waitlist database migration (003_waitlist.sql)
2. ✅ Added WaitlistRecord type to database types
3. ✅ Added store methods: insertWaitlist(), listWaitlist()
4. ✅ Created API routes: POST /api/waitlist, GET /api/waitlist
5. ✅ Created WaitlistForm component with hallmark UI
6. ✅ Updated admin dashboard page to show waitlist signups
7. ✅ Created hallmark-ui skill

## What's Left
- [ ] Test the waitlist API endpoints
- [ ] Verify pm2 status for quantify-ai apps
- [ ] Notify to telegram when complete

## Hallmark UI Skill
Created at: /home/deploy/.hermes/skills/creative/hallmark-ui/SKILL.md

## API Endpoints
- POST /api/waitlist - Add email to waitlist
- GET /api/waitlist - List all waitlist entries

## Frontend Components
- /apps/web/src/components/hallmark/waitlist.tsx - Waitlist signup form
- /apps/web/src/app/(app)/dashboard/page.tsx - Admin dashboard with waitlist section
