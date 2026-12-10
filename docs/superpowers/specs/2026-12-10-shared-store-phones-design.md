# Shared store phones and staff PINs

Date 2026-12-10. Status proposed for owner review. This revision updates the identity and prep parts of PT-01 and PT-03 and the actor checks for PT-02, PT-04, and PT-06.

## Store workflow

- Norcross and Duluth each sign in to the PWA on their store phone. The header shows the active store. Count entry, prep, and disposal use that account's store. Staff retain read access to inventory for both stores.
- A manager creates a four-digit PIN for each employee. An employee uses the same PIN when working at either assigned store. The PIN is independent of the store phone's sign-in.
- A count or batch prompts for the PIN once when the employee sends or saves it. The confirmation names the employee. The submitted count shows who counted. The printed labels show who made the batch. A connection failure leaves the form available for retry.
- Both stores can make batches as needed. Staff select the item, storage location, and quantities per jar. The system allocates the jar references and computes the use-by date seven calendar days after the preparation date in Georgia.
- Retire prep assignments from the active workflow. Stock transfers remain a separate workflow. A manager creates a trip and the assigned courier posts the actual delivered quantity with their PIN on a store phone when the delivery is complete. The receiving staff have no confirmation step.

## Manager access

The proposal uses the two store accounts and a separate manager password to open the management area. Manager access can span both stores and covers employee records, PIN creation and reset, thresholds, corrections, and trips. The elevated session expires automatically. Management audit records identify the manager who authorized the action. The staff PIN establishes who performed a count, made a batch, or completed another staff action.

A dedicated manager Supabase Auth login would simplify separate management sessions, password recovery, and enrollment for phone alerts. It would add a sign-in outside the two store accounts. The manager-password proposal follows the two-account preference and requires server-managed privileged sessions. Confirm the approach with the owner before changing authorization. Keep phone-alert enrollment restricted to a manager-approved device and confirm reception and revocation in the pilot.

## Identity and posting

The current gateway assumes the Supabase user ID identifies the person in `prep.members`. The proposed gateway verifies the Supabase Auth session, looks up its assigned store or a valid manager session, and separately resolves the actor for each operation. Keep person IDs, names on saved labels, and count and movement associations. The assigned store comes from the verified session, with server enforcement on writes and storage-area references even when a client requests another store.

Accept PINs as four digits, including leading zeroes. Active PINs are unique across the stores, with one employee identity eligible at both assigned locations. Generate a keyed verifier using a server-side secret and keep the verifier in the private database schema. Rate-limit failed attempts across each store account and session. Changing a PIN or deactivating an employee invalidates their prior credential. Accept PINs through the authenticated HTTPS gateway and exclude them from command payload archives, device drafts, diagnostics, and responses. Protect manager passwords with a password verifier and separate rate limits. Neither credential enters the frontend bundle.

For staff writes, use one request for verification and posting. Resolve the verified person and store before calling the inventory transaction, using a stable operation ID for safe retries. Bind the ID to the verified store, person, and operation. Recheck authorization on retry and return the original result when the identical operation already committed. Retain form data through PIN failures and connection interruptions. Keep count drafts on the active store phone and clear the entered PIN after submission.

## Acceptance checks

| Workflow | Observable result |
| --- | --- |
| The same employee sends counts on both phones | Each report names the employee and the phone's own store. Both stores' stock remains visible for lookup. |
| A Norcross session requests a Duluth batch, count, or disposal | The server rejects the cross-store write and records no stock movement. |
| An employee tries a wrong, reset, or revoked PIN | The form remains available and no record posts. Repeated guesses are limited. Correct PINs work again after the applicable rate limit clears. |
| Duluth makes a two-jar Classic Milk Tea batch | Both jars enter Duluth stock and carry unique jar references, actual quantities, the employee's name, and the Georgia dates. |
| The response to a valid submission is lost | The same employee can retry using the original operation ID. The ledger records the operation once. |
| A staff member opens a manager route with a store session or staff PIN | The server denies access. A manager can manage staff at both locations after their own verification. |
| A courier delivers a whole jar and confirms with their PIN | The transfer debits Norcross and credits Duluth atomically. The record identifies the courier and the jar keeps its reference. |
| A previously submitted count or label is opened after migration | The old record, person attribution, quantities, dates, and jar references remain readable. |

## Implementation and verification sequence

1. Add the store-account and credential mappings in an additive migration. Keep the existing `prep.members` and inventory ledger and exercise compatibility with existing count, label, and transfer history.
2. Add the verified actor and locked-store checks to the gateway and ship the shared phone view with direct count and prep forms. Include manager credential and PIN management. Use synthetic employees and test all permitted and denied requests, resets, retries, deliveries, expiries, and concurrent updates.
3. Update the private demo with two clearly labeled sample stores. Verify the store banner, PIN prompt, and actual actor's name on both submitted counts and labels in English and Vietnamese. Verify management and standard operations on the store phones before a live release.

Use the existing PWA, database, and authenticated API under the USD 0 monthly services target. Store-account provisioning, manager recovery, and real device and notification verification belong in the pilot. Before a rollout, test backup and restore of employee mappings and existing business records. A rollback must preserve posted inventory and the deployed store-account access boundaries.
