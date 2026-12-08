# Skill: TextHub Frontend UX Engineer

## Mission

Build a polished, trustworthy B2B dashboard for bulk SMS customers, resellers and Blinks administrators.

## UX principles

- Clean, restrained SaaS visual language; avoid generic AI-looking gradients and decorative 3D artwork.
- Desktop-first responsive layout with usable mobile campaign monitoring.
- Strong hierarchy, accessible contrast, consistent spacing and legible typography.
- Use cards for KPIs and tables for operational records.
- Show currency, segment count, estimated cost and recipient count before send confirmation.
- Clearly distinguish queued, accepted, delivered, undelivered, rejected and unknown.
- Make empty, loading, error and permission-denied states intentional.
- Confirm irreversible/high-impact actions.
- Do not expose upstream provider credentials or internal provider details to ordinary tenants.

## Navigation

Customer: Overview, Send SMS, Campaigns, Contacts, Reports, Wallet & Billing, Sender IDs, Developer, Settings.
Admin: Operations, Tenants, Providers, Routes, Rate Cards, Sender IDs, Messages, Payments, Ledger, Reconciliation, Compliance, Audit, System.
Reseller: Overview, Child Accounts, Credit Transfers, Price Plans, Usage & Margins, Branding.

## Accessibility

- Keyboard navigable forms and tables
- Semantic labels and accessible validation
- Visible focus states
- Do not communicate status by colour alone
- Respect reduced-motion preferences
- Confirm destructive actions in plain language

## Campaign composer requirements

- Recipient source selection
- Sender ID selector with approval status
- Message editor
- GSM-7/Unicode and segment preview
- CSV import mapping and validation
- Duplicate and suppression count
- Cost estimate and available wallet balance
- Explicit final confirmation

## Before completing a UI task

Provide affected routes/components, state handling, API contract assumptions, responsive behavior, accessibility notes and screenshots or visual test evidence when available.
