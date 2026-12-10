# Shared store phones and staff PINs

Approved by the owner on 2026-12-10. This revision updates the identity and prep parts of PT-01 and PT-03 and the actor checks for PT-02, PT-04, and PT-06.

## Store workflow

- Norcross and Duluth each sign in to the PWA on their store phone. The header, inventory, jars, low-stock flags, count history, count entry, prep, and disposal use the account's store. Trip details remain available for deliveries involving that store.
- A manager creates a four-digit PIN for each employee. An employee uses the same PIN when working at either assigned store. The PIN is independent of the store phone's sign-in.
- A count or batch prompts for the PIN once when the employee sends or saves it. The numeric field masks the digits and opts out of browser autocomplete. The confirmation names the employee. The submitted count shows who counted. The printed labels show who made the batch. A connection failure leaves the form available for retry.
- Both stores can make batches as needed. Staff select the item, storage location, and quantities per jar. The system allocates the jar references and computes the use-by date seven calendar days after the preparation date in Georgia.
- Retire prep assignments from the active workflow. Stock transfers remain a separate workflow. A manager creates a trip and the assigned courier posts the actual delivered quantity with their PIN on a store phone when the delivery is complete. The receiving staff have no confirmation step.

## Manager access

The owner chose a separate manager Supabase Auth account alongside the two store accounts. The manager can see inventory for each store and the combined balance. Their role covers employee records, PIN creation and reset, thresholds, corrections, trips, and personal phone-alert enrollment. Management audit records identify the manager who authorized the action. The staff PIN identifies the employee who performed a count, made a batch, or completed another staff action. The manager signs in and recovers access through Supabase Auth. [Supabase user sessions](https://supabase.com/docs/guides/auth/sessions)

## Identity and posting

The gateway verifies the Supabase Auth session, looks up its assigned store or an active manager's membership, and separately resolves the actor for each operation. Person IDs, names on saved labels, and count and movement associations remain traceable. The assigned store comes from the verified session. The server applies it to inventory reads, count history, writes, and storage area references even when a client requests another store.

Accept PINs as four digits, including leading zeroes. Active PINs are unique across the stores, with one employee identity eligible at both assigned locations. Generate a keyed verifier using a server-side secret and keep the verifier in the private database schema. Limit a store account to five failed guesses in a five-minute window, across its sessions. Resetting or revoking a PIN invalidates its prior value. Accept PINs through the authenticated HTTPS gateway and exclude them from command archives, drafts, diagnostics, and responses. Supabase Auth handles the named manager's password and session. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)

For staff writes, use one request for verification and posting. Resolve the verified person and store before calling the inventory transaction, using a stable operation ID for safe retries. Bind the ID to the verified store, person, and operation. Recheck authorization on retry and return the original result when the identical operation already committed. Retain form data through PIN failures and connection interruptions. Keep count drafts on the active store phone and clear the entered PIN after submission.

## Acceptance checks

| Workflow | Observable result |
| --- | --- |
| The same employee sends counts on both phones | Each report names the employee and the account's store. Each phone shows its own store's stock, jars and reports. |
| A store phone opens an inventory link for the other location | The app shows its assigned store, and the server returns only that store's balances and low-stock flags. |
| The manager signs in | The manager can switch between Norcross, Duluth, and their combined inventory. |
| A Norcross session requests a Duluth batch, count, or disposal | The server rejects the cross-store write and records no stock movement. |
| An employee tries a wrong, reset, or revoked PIN | The form remains available and no record posts. Repeated guesses are limited. Correct PINs work again after the applicable rate limit clears. |
| Duluth makes a two-jar Classic Milk Tea batch | Both jars enter Duluth stock and carry unique jar references, actual quantities, the employee's name, and the Georgia dates. |
| The response to a valid submission is lost | The same employee can retry using the original operation ID. The ledger records the operation once. |
| A staff member opens a manager route with a store session or staff PIN | The server denies access. A manager can manage staff at both locations after their own verification. |
| A courier delivers a whole jar and confirms with their PIN | The transfer debits Norcross and credits Duluth atomically. The record identifies the courier and the jar keeps its reference. |
| A previously submitted count or label is opened after migration | The old record, person attribution, quantities, dates, and jar references remain readable. |

## Implementation and verification sequence

1. Add the store-account and credential mappings in an additive migration. Keep the existing `prep.members` and inventory ledger and exercise compatibility with existing count, label, and transfer history.
2. Add the verified actor and locked-store checks to the gateway and ship the shared phone view with direct count and prep forms. Include employee PIN management for the named manager account. Use synthetic employees and test permitted and denied requests, resets, retries, deliveries, expiries, and concurrent updates.
3. Update the private demo with two clearly labeled sample stores. Verify the store banner, PIN prompt, and actual actor's name on both submitted counts and labels in English and Vietnamese. Verify management and standard operations on the store phones before a live release.

Use the existing PWA, database, and authenticated API under the USD 0 monthly services target. Store-account provisioning, manager recovery, and real device and notification verification belong in the pilot. Before a rollout, test backup and restore of employee mappings and existing business records. A rollback must preserve posted inventory and the deployed store-account access boundaries.
