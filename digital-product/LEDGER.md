# Context and preservation plan
## Combined storefront preview
Owner approved combining A (category shopping), B (guided startup) and C (repeat purchasing), with a preview before any release. The local application retains the development workspaces, existing price and quote providers, FLAME sign-in, chat and Stories. Category images are illustrative. Quick order uses the existing item and variant identifiers. Guests can create a quote, while eligible buyers see the resolved account price. Live rollout, changing prices and database migrations are outside this preview.
Base origin/main 83d6a77. Next 15 App Router, Tailwind 4, Supabase, FLAME redirect and push, private chat, Resend and Semaphore. No project AGENTS.md found in the checkout or its parent directories. No live writes or production secrets. Existing plans and historical prototype data are specifications only.

## Directions
1. Product grid first for returning wholesale buyers. Quick, but assumes users already know variants.
2. **Guided commerce (recommended)**. Owner photo, three paths to plan, shop and restock, then existing Stories, catalog and programs. Keep mobile Home, Shop, Cart, Orders and Messages. Use one column on phones, two on tablets, constrained multi-column workspace on desktop. Preserve Outfit, Inter, red, gold and cream.
3. Distributor portal first. Strong for operations, less accessible to first-time visitors.

## Permissions and dependencies
Guest → public guide, branch map, quote, sign-in. Customer → own orders and cases. Approved partner → organization catalog and own attribution. Staff → assigned branches. OIC → triage and payment review in scope. Finance → settlement in scope. Admin → escalations. Super admin → grants. Founder → policy. Marketing → approved campaigns. Other 27-role labels require explicit grants, never trust UI or tier alone.
Order pending → review → paid → processing → ready → shipped → delivered → completed. Confirmed receipts only, no shipment before settlement. Cases open → assigned → escalated → resolved → reopened. Applications draft → review → decision. Commission pending → held → eligible → payout prepared → checked → released or reversed. DTR clock-in → break → resume → clock-out → authorized correction.
First preserve URLs and gate payment. Add buyer tools and audited case transitions. Then verify provider contracts before linking accounts, commissions, listings, POS and employee records. Use additive migrations with synthetic fixtures, backup and restore before any live rollout. Test isolation and duplicate requests, require mobile walkthrough and owner signoff before release.

## Existing routes
Retain all existing titles, forms, CTAs, assets and external links unless separately documented. Dynamic slugs remain under their original paths. Add partner storefronts separately at /stores/[slug].
| URL | Purpose | Risk | Treatment |
|---|---|---|---|
| /about | about | Navigation regression | Preserve in place |
| /account/complete | account | Navigation regression | Preserve in place |
| /account | account | Navigation regression | Preserve in place |
| /account/prices | account | Navigation regression | Preserve in place |
| /admin/accounts/[id] | admin | Deep link collision | Preserve in place |
| /admin | admin | Navigation regression | Preserve in place |
| /api/leads | api | Navigation regression | Preserve in place |
| /api/me | api | Navigation regression | Preserve in place |
| /api/messages/[id]/photo | api | Deep link collision | Preserve in place |
| /api/messages/[id] | api | Deep link collision | Preserve in place |
| /api/messages/translate | api | Navigation regression | Preserve in place |
| /api/messages/unread | api | Navigation regression | Preserve in place |
| /api/stories | api | Navigation regression | Preserve in place |
| /auth/flame/push/confirm | auth | Navigation regression | Preserve in place |
| /auth/flame/push | auth | Navigation regression | Preserve in place |
| /auth/flame | auth | Navigation regression | Preserve in place |
| /auth/flame/start | auth | Navigation regression | Preserve in place |
| /branch/messages | branch | Navigation regression | Preserve in place |
| /branch/orders/[id] | branch | Deep link collision | Preserve in place |
| /branch/orders | branch | Navigation regression | Preserve in place |
| /branch | branch | Navigation regression | Preserve in place |
| /branch/requests/[id] | branch | Deep link collision | Preserve in place |
| /branch/team | branch | Navigation regression | Preserve in place |
| /branches | branches | Navigation regression | Preserve in place |
| /cart | cart | Navigation regression | Preserve in place |
| /checkout | checkout | Navigation regression | Preserve in place |
| /login | login | Navigation regression | Preserve in place |
| /messages/[id] | messages | Deep link collision | Preserve in place |
| /messages/new | messages | Navigation regression | Preserve in place |
| /messages | messages | Navigation regression | Preserve in place |
| /orders/[ref] | orders | Deep link collision | Preserve in place |
| /orders/[ref]/pay | orders | Deep link collision | Preserve in place |
| /orders | orders | Navigation regression | Preserve in place |
| / | Home | Navigation regression | Preserve in place |
| /partners/[slug] | partners | Deep link collision | Preserve in place |
| /partners | partners | Navigation regression | Preserve in place |
| /policies/[slug] | policies | Deep link collision | Preserve in place |
| /quote | quote | Navigation regression | Preserve in place |
| /register | register | Navigation regression | Preserve in place |
| /resources | resources | Navigation regression | Preserve in place |
| /shop/[slug] | shop | Deep link collision | Preserve in place |
| /shop | shop | Navigation regression | Preserve in place |
| /start-a-business | start-a-business | Navigation regression | Preserve in place |
