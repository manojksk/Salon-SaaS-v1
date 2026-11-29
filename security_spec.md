# Firestore Security Specification — Atelier Salon OS

## 1. Data Invariants & Master Source of Truth
- **Master Source of Truth**: `/salons/{salonId}` owns `ownerUid`. Every subcollection document (`centers`, `staff`, `services`, `clients`, `appointments`, `inventory`, `invoices`, `memberships`) MUST belong to an existing parent `/salons/{salonId}` where `ownerUid == request.auth.uid`.
- **PII Isolation**: Client emails/phones (`/salons/{salonId}/clients/{clientId}`) and user profiles (`/users/{userId}/private/profile`) are strictly readable and writable only by the authenticated owner (`request.auth.uid == ownerUid` / `userId`) with `email_verified == true`.
- **Temporal Integrity**: `createdAt == request.time` on creation and immutable thereafter; `updatedAt == request.time` on every creation and update.
- **Terminal State Locking**: Once an appointment reaches `completed`, `cancelled`, or `no_show`, or an invoice reaches `refunded`, non-admin updates are blocked to preserve financial and audit integrity.
- **No `get()` in `allow list`**: List queries evaluate `resource.data.ownerUid == request.auth.uid` directly to prevent O(n) read amplification.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Read `/salons/salon_1/clients/c1` without `request.auth`.
2. **Unverified Email Write**: Create `/salons/salon_1` with `email_verified: false`.
3. **Cross-Tenant Identity Spoofing**: Create `/salons/salon_1/clients/c1` setting `ownerUid: "victim_uid"` while signed in as `"attacker_uid"`.
4. **Orphaned Subcollection Write**: Create `/salons/nonexistent_salon/appointments/a1` when parent `/salons/nonexistent_salon` does not exist.
5. **Shadow / Ghost Field Injection**: Create or update a `Client` with an extra undeclared field `isAdmin: true`.
6. **ID Poisoning (Oversized / Invalid ID)**: Create `/salons/salon_1/services/invalid$id_with_1500_chars` failing `isValidId()`.
7. **Timestamp Forgery**: Create an `Appointment` with a backdated client timestamp `createdAt` instead of `request.time`.
8. **Immutable Field Mutation**: Update an `Appointment` attempting to mutate `ownerUid`, `salonId`, or `createdAt`.
9. **Terminal State Bypass**: Update an `Appointment` whose existing `status == 'completed'` back to `'booked'` as a non-admin.
10. **Value / Type Poisoning**: Update a `Product` setting `stockQty: -500` or `name` to a >140 character string or boolean.
11. **PII Cross-Tenant Scraping (`list`)**: Run a `list` query on `/salons/victim_salon/clients` without `where('ownerUid', '==', attackerUid)`.
12. **Invoice Tampering**: Update an `Invoice` whose existing `status == 'refunded'` to change `grandTotal` or `status`.
