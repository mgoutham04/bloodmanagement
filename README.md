# Smart Blood Bank Management System

A responsive academic prototype for blood product inventory and request
coordination. City-based request submission, bank responses, offer selection,
and bank notifications use the existing Express API. Inventory, stock
thresholds, request queues, expiry monitoring, dashboards, and reports load
their data from MongoDB through that API.

> **Professional verification required:** This website manages inventory and
> requests only. Blood-product issue, compatibility testing, screening, storage,
> and transfusion decisions require authorized healthcare professionals. The
> application stores expiry dates from product labels and does not apply
> product-specific expiry or storage rules.

## Requirements

- Node.js 20.19 or newer and npm
- MongoDB running locally, or a MongoDB connection URI

## Install

From the project root:

```bash
npm install
```

## Configure and run the server

Copy `server/.env.example` to `server/.env` and set values appropriate for your
local environment. Replace the JWT placeholder with a random value of at least
32 bytes. Do not commit `server/.env`.

```bash
npm run dev:server
```

The server reads `MONGODB_URI` from `server/.env` and listens only after MongoDB
connects successfully. The API health check is available at
`http://localhost:5000/api/health` and returns the connection status.

### Deploy the backend to Render

Create a Render Web Service using the repository root as its root directory,
`npm install` as the build command, and
`npm run start --workspace smart-blood-bank-server` as the start command.
Configure `MONGODB_URI`, `JWT_SECRET`, and `CORS_ORIGINS` in the Render
environment settings. Set `CORS_ORIGINS` to the deployed frontend's origin;
do not include localhost origins in production. The service listens on Render's
`PORT` and exposes `/api/health` as its health-check path. Do not configure
`nodemon` as the production start command.

### Development MongoDB persistence checklist

Run the client with `npm run dev:client` from the project root and complete the
following checks against a development database:

1. Register an Admin user with a unique email, organization, city, phone, blood
   bank name, and address. Admin registration creates an inactive, unverified
   associated blood bank.
2. Log in as that Admin and confirm the Admin dashboard loads.
3. Open **My Blood Bank Profile**, complete all required fields, and save. This
   activates and automatically verifies the bank in every environment, then
   assigns any matching pending or under-review requests. The profile shows
   “Automatically verified - eligible to receive city requests.” This is
   application-level access and does not represent official accreditation.
4. Add a `Red Blood Cells` inventory record with a blood group, quantity, unit
   code, collection date, future expiry date, and storage location.
5. Refresh the browser and confirm the inventory record remains on the
   Inventory page.
6. Register a `HospitalRequester` user with a different email, then log in as
   that user.
7. Submit a Blood Product Request with all required fields and note its
   generated `REQ-…` request ID and `Pending` status.
8. Refresh the browser and confirm the request remains in the Requester
   Dashboard with its request ID, product, blood group, requested quantity,
   priority, required time, status, and admin remarks.
9. Log in as the Admin, open the matching request, and update its status (for
   example, approve it or add an admin remark).
10. Log back in as the HospitalRequester, refresh the Requester Dashboard, and
    confirm the saved status and admin remarks are visible.

To exercise city normalization and backfill without adding test-only records
to production, use a development database: save the complete Admin profile
with city `Bellary`, then submit a requester flow using ` BELLARY ` as
the request city. The request should be assigned to that bank and appear after
refresh on the Admin **Blood product requests** and **Incoming City Requests**
pages. Saving the profile after a pending request already exists in the same
city should backfill the missing assignment. Each request/bank pair should
have one `requestrecipients` record.

An isolated Bellary fixture is also available. Set `MONGODB_TEST_URI` to a
disposable MongoDB database whose name ends in `_test`, and set
`CITY_BROADCAST_TEST_PASSWORD` to a demo-account password (8-72 bytes). Then
run:

```powershell
$env:MONGODB_TEST_URI = "mongodb://localhost:27017/sbb_city_broadcast_test"
$env:CITY_BROADCAST_TEST_PASSWORD = "choose-a-local-demo-password"
npm run seed:city-broadcast-test --workspace smart-blood-bank-server
```

The fixture creates/updates only its fixed `example.test` accounts, the
Bellary active/verified bank, and one pending Red Blood Cells request. The
script refuses production mode and database names not ending in `_test`; it
does not use `MONGODB_URI` or delete any records. Use the printed test emails
and your chosen password to log in and confirm the request remains visible
after refreshing.

To confirm persistence in MongoDB Atlas, open the project's cluster, choose
**Browse Collections** (Data Explorer), select the database configured by
`MONGODB_URI`, and inspect these collections:

- `users`: the Admin and HospitalRequester accounts (passwords are stored as
  hashes, not plain text).
- `bloodbanks`: the bank created for the Admin and its `adminUserId`.
- `bloodinventories`: the Red Blood Cells record and its `bloodBankId`.
- `bloodrequests`: the request with its `requestId`, `requesterUserId`, product
  details, status, and timestamps.

Use only a development database for this checklist. Keep the MongoDB connection
URI in the server environment; never put it in frontend configuration.

### Migrate existing blood product inventory

Back up the MongoDB database, then run this idempotent migration from the project
root:

```bash
npm run migrate:blood-inventory --workspace smart-blood-bank-server
```

The script uses `server/.env`, updates existing documents in place, and does not
delete inventory. It backfills missing `productType` with `Whole Blood` and
missing `unitOfMeasure` with `Unit`; it also maps legacy `status` values to
`storageStatus` and fills the new default fields. Existing label expiry dates,
unit codes, quantities, and documents are retained. Rerunning the migration is
safe.

### Migrate existing blood requests

Back up the MongoDB database, then run this idempotent migration before deploying
the updated request model:

```bash
npm run migrate:blood-requests --workspace smart-blood-bank-server
```

The script updates legacy requests in place, derives missing hospital and phone
details from the linked requester account, and maps generic requests to Whole
Blood/Unit along with their requested/approved quantities and priority values.
It does not delete legacy fields or invent contact information; records without
saved contact details are reported for manual review.

### Blood product inventory fields

`BloodInventory` stores:

- `bloodBankId`, `unitCode` (unique within its blood bank), and `productType`
- `bloodGroup`, `quantity`, and `unitOfMeasure` (`Unit`, `Bag`, or `Pack`)
- `collectionDate`, optional `processingDate`, and label `expiryDate`
- `storageLocation`, `storageStatus`, `testStatus`, and `notes`
- `createdAt` and `updatedAt`

Supported product types are `Whole Blood`, `Red Blood Cells`, `Platelets`,
`Plasma`, and `Cryoprecipitate`. Blood groups are `A+`, `A-`, `B+`, `B-`,
`AB+`, `AB-`, `O+`, and `O-`. Storage statuses are `Available`, `Reserved`,
`Issued`, `Expired`, and `Discarded`. Test statuses are `Pending Verification`,
`Verified`, and `Hold`.

The model has indexes on `productType`, `bloodGroup`, `expiryDate`, and
`storageStatus`, in addition to the blood-bank/unit-code and inventory lookup
indexes. Expiry is recorded from the product label; no expiry comparisons or
clinical eligibility decisions are encoded in the inventory model.

### Expiry monitoring and FEFO

The expiry monitoring page groups records by product type and blood group and
shows recorded label dates within 3 days, within 7 days (including the 3-day
records), and before today's date. These are administrative date displays, not
product-specific expiry or clinical eligibility rules. FEFO recommendations
are limited to positive-quantity inventory with unreserved units, marked
`Available` or partially `Reserved`, with verified test and label statuses whose
label date is today or later, and are ordered by label expiry date within each
product type and blood group. The
`/inventory/expiry-review` API response includes these in its
`fefoRecommendations` array. Recommendations never reserve or issue products.
An authorized admin must confirm every reservation and issue, and expiry
information must be checked against the physical label and blood-bank procedure.

### Product stock settings

`ProductStockSettings` stores editable thresholds per `bloodBankId`,
`productType`, and `bloodGroup`. Each setting includes `minimumQuantity`,
`warningQuantity`, `unitOfMeasure`, `updatedBy`, and `updatedAt`; the bank,
product type, and blood group combination is unique. Values are administrative
configuration, not fixed clinical recommendations. The API does not provide
default threshold values.

The inventory page reads and manages persisted settings through:

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/product-stock-settings` | List settings for the admin's blood bank. |
| `PUT` | `/product-stock-settings` | Create or update a setting by product type and blood group. |
| `DELETE` | `/product-stock-settings/:id` | Delete a setting belonging to the admin's blood bank. |

`GET /inventory/low-stock` compares available inventory with configured
minimum and warning quantities, matching product type, blood group, and unit
of measure. No thresholds are assumed when a setting is absent.

### MongoDB collections

| Model / collection | Main fields |
|---|---|
| `User` / `users` | `name`, unique lowercase `email`, bcrypt `passwordHash`, `role` (`Admin` or `HospitalRequester`), `phone`, `organizationName`, `city`, timestamps |
| `BloodBank` / `bloodbanks` | `name`, `address`, normalized `city`, `state`, `pincode`, `isActive`, `isVerified`, `supportedProductTypes`, `phone`, unique `adminUserId`, timestamps |
| `BloodInventory` / `bloodinventories` | `bloodBankId`, `unitCode`, `productType`, `bloodGroup`, `quantity`, `reservedQuantity`, `unitOfMeasure`, collection/processing/label expiry dates, storage and test statuses, notes, timestamps |
| `BloodRequest` / `bloodrequests` | Unique human-readable `requestId`, requester reference, city/state/pincode, hospital name/address/reference and contact details, additional notes, recipient banks with independent status/approved quantity/remarks, patient reference ID only (no patient name or diagnosis), product type, blood group, requested quantity, unit of measure, priority, required date/time, broadcast status/time, optional selected bank/offer IDs, aggregate status, timestamps |
| `RequestRecipient` / `requestrecipients` | `requestId`, `bloodBankId`, normalized `city`, `recipientStatus`, `offeredQuantity`, `unitOfMeasure`, `adminRemarks`, optional expected collection time, responder/response time, offer selector/time, closer/time, timestamps |
| `Notification` / `notifications` | `userId`, `requestId`, request-broadcast/response/offer-selected type, title/message, optional `readAt`, `createdAt` |
| `RequestStatusHistory` / `requeststatushistories` | `requestId`, optional `bloodBankId`, `status`, `updatedByUserId`, `remarks`, `updatedAt` |
| `RequestAllocation` / `requestallocations` | `requestId`, `bloodBankId`, `inventoryId`, `allocatedQuantity`, `allocatedBy`, `allocationStatus`, `createdAt` |
| `ProductStockSettings` / `productstocksettings` | `bloodBankId`, `productType`, `bloodGroup`, `minimumQuantity`, `warningQuantity`, `unitOfMeasure`, `updatedBy`, `updatedAt` |

Blood-bank, user, request, and recipient city values are stored trimmed and
lowercase for matching; legacy values are normalized during matching as well.
`isActive` and `isVerified` default to `false`, and
`supportedProductTypes` defaults to an empty array. A request requires its
hospital city and is distributed to every active, verified bank in that city.
Each recipient bank has its own review status and approved quantity; the
request-level status summarizes their progress. A submitted request starts as
`Not Broadcast`. After recipient rows are created, it is saved as `Broadcasted`
with a broadcast timestamp. The create endpoint returns the recipient count;
requests with no eligible banks remain `Not Broadcast`. Each new
`RequestRecipient` has `recipientStatus: "New"`. Bank-facing request data
includes the patient reference ID and request details, but no patient name or
other patient identity fields. Bank endpoints authorize against
`RequestRecipient` assignments for that bank, and reject inactive or unverified
banks. Bank projections omit the hospital contact phone, selected-bank IDs, and
other banks' responses; inventory quantities are calculated only for the
authenticated bank. Requester endpoints scope reads and offer selection to the
authenticated request owner. Requests and recipient responses retain creation,
update, broadcast/response, and actor audit fields.

Admin profiles are managed through **My Blood Bank Profile**. Saving all
required profile fields activates and automatically verifies the bank in every
environment, then synchronizes matching pending and under-review requests.
This application-level verification is not official blood-bank accreditation.
The Admin Requests and Incoming City Requests pages synchronize on entry.
Recipient assignments are unique per request and blood bank and are the
authorization source for Admin request queues.

### API overview

All endpoints are under `/api`. Protected endpoints require
`Authorization: Bearer <token>`. Request and response bodies use JSON.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Persist an account with a bcrypt password hash. The client sends `requester` or `admin`; MongoDB stores `HospitalRequester` or `Admin`. Admin registration also requires `bloodBankName` and `address`. Duplicate emails return `Email already registered`. |
| `POST` | `/auth/login` | Public | Validate credentials and return an 8-hour JWT. |
| `GET` | `/auth/me` | Authenticated | Return the current account and its bank association, if it is an admin. |
| `GET` | `/blood-banks/profile` | Admin | Load the signed-in Admin's bank profile and assignment count. |
| `PUT` | `/blood-banks/profile` | Admin | Save required bank profile fields, activate and automatically verify the bank, and synchronize matching pending and under-review requests. |
| `POST` | `/blood-banks/profile/demo-verify` | Admin | Development/demo-only verification; requires a complete profile and synchronizes matching city requests. |
| `POST` | `/blood-banks/me/sync-city-requests` | Admin | Idempotently reconcile pending and under-review city requests with the Admin's linked bank; development responses include sync diagnostics. |
| `GET` | `/inventory` | Admin | List this admin's blood product inventory. Optional `productType`, `bloodGroup`, and `storageStatus` filters. |
| `POST` | `/inventory` | Admin | Add inventory with product type, group, quantity, unit of measure, dates, storage details, and statuses. |
| `GET` | `/inventory/:id` | Admin | Get one inventory record from the admin's bank. |
| `PUT` | `/inventory/:id` | Admin | Update an inventory record from the admin's bank. |
| `DELETE` | `/inventory/:id` | Admin | Delete an inventory record from the admin's bank. |
| `GET` | `/inventory/low-stock` | Admin | Compare available quantities with configured product-and-group stock settings. |
| `GET` | `/inventory/expiry-review` | Admin | List this bank's inventory and advisory, same-product/group FEFO recommendations. |
| `POST` | `/requests` | Requester | Create a request with a `city` and hospital/contact details. It is shared with every active, verified bank in that city; each bank reviews its own recipient status. |
| `GET` | `/requests/my-requests` | Requester | List only the authenticated requester's saved requests, with optional `productType`, `bloodGroup`, `status`, `from`, `to`, and `limit` filters. |
| `GET` | `/requests/offers` | Requester | List the requester's requests and matching-city blood-bank responses. |
| `POST` | `/requests/:requestId/offers/:offerId/select` | Requester | Select an Available or Partially Available offer. Other recipient offers are closed, and the selected bank is notified. |
| `GET` | `/requests/incoming` | Admin | List requests assigned to the admin's bank through `RequestRecipient`. Supports `productType`, `bloodGroup`, `priorityLevel`, `recipientStatus`, required-date `from`/`to`, and `limit` filters. |
| `GET` | `/requests/incoming/:recipientId` | Admin | Get an assigned request, recipient response, and current matching inventory quantity. |
| `PATCH` | `/requests/incoming/:recipientId/response` | Admin | Record an Available, Partially Available, or Not Available response without reserving or reducing inventory. |
| `GET` | `/requests` | Admin / Requester | Admins see only their bank's requests; the Admin Requests page requests `recipientStatuses=New,Viewed,Available,Partially Available`. Requesters see only their own. Optional `productType`, `bloodGroup`, `status`, `from`, `to`, and `limit` filters. |
| `GET` | `/requests/:id` | Admin / Requester | Get a request by MongoDB ID or public `requestId`, plus status history. Admin responses include a matching inventory quantity. |
| `PUT` | `/requests/:id/status` | Admin | Approve, partially approve, reject, mark ready, reserve matching inventory, or confirm issue with `confirmIssue: true`. |
| `PATCH` | `/requests/:id/status` | Admin (legacy) | Backward-compatible alias for the status update endpoint. |
| `GET` | `/notifications` | Admin / Requester | List the authenticated user's in-app notifications. |
| `PATCH` | `/notifications/:id/read` | Admin / Requester | Mark one of the authenticated user's notifications as read. |
| `GET` | `/product-stock-settings` | Admin | List this bank's configurable product stock settings. |
| `PUT` | `/product-stock-settings` | Admin | Create or update a minimum/warning quantity by product type and blood group. |
| `DELETE` | `/product-stock-settings/:id` | Admin | Delete this bank's product stock setting. |

Request statuses are `Pending`, `Under Review`, `Partially Approved`,
`Approved`, `Reserved`, `Ready for Collection`, `Rejected`, `Completed`, and
`Cancelled`. `RequestAllocation` records a request, owning blood bank, product
inventory record, allocated quantity, authorizing user, and allocation status.
Requests do not reserve or reduce inventory when submitted or approved. An
authorized admin reserves the approved quantity from matching product type,
blood group, and unit-of-measure inventory in FEFO order. Reservations use
MongoDB transactions and a per-inventory `reservedQuantity` counter, so concurrent
requests cannot reserve the same available quantity. The stock quantity changes
only after the admin confirms issue; that transaction marks allocations `Issued`,
reduces inventory quantity, and updates the request status. Inventory records
with outstanding reservations cannot be edited or deleted. These operations
make no clinical compatibility, screening, storage-temperature, or transfusion
decisions; staff must verify all product handling.

The requester can compare city-matched responses on the Blood Bank Offers page.
Selecting an offer marks its `RequestRecipient` as `Offer Selected`, saves the
selected bank and offer on `BloodRequest`, closes the other recipients, and
creates an in-app notification for the selected bank admin. Selection does not
reserve stock or guarantee availability; bank verification is required before
issue. Notification updates appear in the bank admin's notification menu.

Socket.IO delivers authenticated, user-scoped live notifications for new city
requests, bank responses, and selected offers. The client also loads persisted
notifications at login and periodically refreshes them, so alerts are still
available if a user was offline. The notification badge and menu are shared by
requester and bank-admin workspaces.

Login, registration, requester and admin dashboards, inventory CRUD, stock
threshold settings, request approvals/status updates, bank responses, offer
selection, expiry monitoring, and reports use the existing API. Passwords are
stored as bcrypt hashes; configure a private `JWT_SECRET` and MongoDB Atlas
connection string in `server/.env`. Do not use this prototype to make clinical
decisions.

## Run the client

In another terminal, from the project root:

```bash
npm run dev:client
```

Vite prints the local client URL when it starts.
The client signs in through the API and defaults to `http://localhost:5000/api`.
Set `VITE_API_URL` before starting Vite to use a different API URL. For local
development, the provided `client/.env.example` sets it to
`http://localhost:5000/api`.

## Build the client

```bash
npm run build
```
