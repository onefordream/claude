# AI MY COACH — Design document (golf edition → expanding to other industries)

> "Your own personal coach that runs alongside you." Find your issues from swing videos and scores, and build the practice to reach your goal. Records stay on your device and keep growing.

## 1. Who it's for and what it delivers

| Who | Pain point | What AI MY COACH does |
| --- | --- | --- |
| People who can't afford lessons | Lessons cost around ¥5,000 per session | On-device analysis is free from ¥0; the full report is ¥980/month |
| People with no one to teach them | Don't know what to fix | Narrows issues to 3, in priority order, as "cause → what to change → expected result → practice volume" |
| People who want to see their growth | Practicing without knowing if they're improving | Score and metric trends, progress toward the goal, practice log and consistency |

## 2. Feature list (golf edition)

### Swing analysis (`public/coach/js/verticals/golf/swing-metrics.js`)
Estimates the skeleton from a phone video **on the device** (MediaPipe Pose) and automatically detects address, top, impact and finish.

| Item | Camera angle | Method |
| --- | --- | --- |
| Rhythm (backswing:downswing), swing time | both | Elapsed time between phases (ideal 3:1) |
| Forward-tilt angle / tilt retention (lift-up) | behind | Hip-center → shoulder-center line angle at address, top and impact |
| Hip thrust toward the ball (early extension) | behind | Forward movement of the hip center |
| Axis sway (head up/down, forward/back, side to side) | both | Nose movement converted to cm (using height) |
| Hip sway | front | Lateral movement of the hip center |
| Shoulder and hip turn, X-factor | front (behind is a rough guide) | Front: shrinkage of apparent width / behind: depth |
| Weight shift and distribution (top, impact, finish) | front | Centre-of-gravity estimate between the feet → left/right ratio |
| Swing path (outside-in / inside-out) | behind | Compares the hands' backswing and downswing paths at the same height |
| Speed delivery (where peak acceleration happens, transition order) | both | Hand speed peak, order of hip → shoulder → hands |
| Head speed and carry (estimates) | both | Hand speed × club-specific factor (launch-monitor values take priority if entered) |
| Face angle, launch angle, strike quality, smash factor | — | Not visible in the video, so judged from **entered ball flight / launch-monitor values** (ball-flight laws) |

→ `coach-engine.js` generates the issues (20 types) and the prescription (25 drills): **what to change and how, what shot that produces, what results to expect, how many weeks and how many times a week**.

### Round analysis (`round-stats.js`)
- Score entry for each hole (strokes, putts, penalty strokes, tee shot FW/left/right/OB/penalty, direction of missed green, greenside bunker). Can also be filled in from a **photo of the scorecard** (AI).
- Fairway hit rate, GIR rate, putts, 3-putts, scrambling, sand saves, OB and penalties, average by par, front/back nine, chained blow-ups
- **Estimates how many strokes were lost** on tee shots, second shots, around the green, putting and OB/penalties
- Compares against the average stats of players at the target score → turns "strokes that can be saved" into a priority order

### Goals and practice plan (`planner.js`)
Enter "score X by when" plus weekly practice hours → allocates time to each category in proportion to the strokes it costs, plus the swing issues → weekly menu, 3-phase roadmap, milestones every 4 weeks, and a check for how realistic the goal is.

### Record notes (shared)
Swings, rounds, practice, notes and goal changes are all kept in **one timeline**. The AI coach reads this history and gives advice that reflects changes since last time.

### AI coach (Claude)
- Swing: metrics + 4 still frames + history + goal → advice equivalent to one lesson
- Round: stats + strokes lost → where the score falls apart, next round's strategy, practice
- Consultation: free-form questions (answers based on your records)
- Scorecard reading (image → hole-by-hole scores)
- Structured output (JSON Schema), adaptive thinking, server-side fallback on refusal

## 3. A design where the operator carries no cost or risk

```
User's device (browser / PWA)
 ├─ App itself … static files (GitHub Pages: ¥0)
 ├─ Skeleton estimation … runs on device (MediaPipe WASM / GPU): ¥0
 ├─ Records, videos, goals … IndexedDB on the device: ¥0 (backup = JSON export)
 ├─ Billing check … signed license code verified on device: ¥0 (no server)
 └─ AI coach
     ├─ Pro: the user's own Claude API key (BYOK) → billed directly by Anthropic: operator ¥0
     └─ Pro+AI: operator relay (Cloudflare Workers, free tier) → per-month cap, fixed fee covers API cost
```

- **No servers, no DB, no personal data stored**: no account registration. Records never leave the device → minimal privacy risk.
- **Payments are handled by an external service** (Stripe Payment Links / BASE / Gumroad, etc.). After purchase, a "license code" is sent by email.
- **AI cost cannot run into a loss**: with BYOK it is fully user-paid. With Pro+AI the relay enforces a hard per-month cap per license. Also set a monthly spend limit in the Anthropic Console.
- Note: on-device feature limits can be bypassed by technical users (accepted trade-off of a serverless design). The paid value (AI) is protected by the relay.

### Plans (can be changed in `config.js`)

| | Free ¥0 | Pro ¥980/month | Pro+AI ¥1,980/month |
| --- | --- | --- | --- |
| Swing analysis (on device) | 3/month | Unlimited | Unlimited |
| Issues and prescription | 1st issue only | All | All |
| Round entry and basic stats | ✓ | ✓ | ✓ |
| Detailed round analysis (strokes lost) | 1 note | ✓ | ✓ |
| Goals and practice plan / trends / full history | — | ✓ | ✓ |
| AI coach | — | Own API key | 40/month + own key |
| Backup | ✓ | ✓ | ✓ |

Cost per AI call (guide): with Claude Opus 5.5, swing analysis (4 images + metrics) is roughly a few yen to around ten yen per call. At 40 calls/month for ¥1,980 the margin is large. If you want it cheaper, use Sonnet / Haiku (selectable in Settings).

## 4. Steps to start selling

1. `node tools/license/issue-license.mjs init` → paste the public key into `LICENSE_PUBLIC_KEY_JWK` in `public/coach/js/config.js`
2. Create payment links with Stripe or similar → put them in `CHECKOUT_URLS`
3. After purchase, `node tools/license/issue-license.mjs issue --plan pro --days 31 --id <order number>` → email the code
   (later this can be automated with a Stripe webhook plus a small Worker that issues the code)
4. (If offering Pro+AI) deploy `server/ai-proxy` → `AI_PROXY_URL`
5. Push to `main` → published on GitHub Pages at `https://onefordream.github.io/claude/coach/`

## 5. Expanding to other industries (architecture)

```
public/coach/js/
 ├─ core/          ← Shared across all industries: storage (db), plans and billing (plan / license), AI connection (ai), UI parts
 ├─ app.js         ← Shared screens: home, record notes, coach consultation, settings, plan purchase
 └─ verticals/
     ├─ registry.js
     └─ golf/      ← Golf only: analysis logic, issue catalogue, drills, round stats, screens, prompts
         (tennis/  running/  fitness/  sales/ … added with the same shape)
```

A new industry only needs a module with `{ tabs, routes, quickActions, entryView, currentIssues, homeStats, consultContext, goalKey, profileFields }`.
Pose estimation (`pose.js`) can be reused as-is for movement-based sports (tennis, baseball, running form, training form).
Non-sport fields (sales, studying, music, etc.) are built the same way, as "record → analysis → issues → goal → practice plan → record notes".

## 6. Limitations and next steps

- Analysis is from 2D video on one phone, so all values are **estimates**. 60fps recording and correct camera placement (behind: in line with the target from behind / front: facing the navel) are recommended.
- Club face and ball flight are input-based. Future work: club head detection, integration with launch monitors (CSV import).
- Data migration between devices is done by backup file. Future work: users' own cloud (backup to iCloud Drive / Google Drive).
- App store distribution: it already installs as a PWA ("Add to Home Screen"). If needed, wrap it with Capacitor and submit (in-app purchase rules apply).
