# Smart Blood Bank Management System

A responsive academic prototype for blood bank inventory visibility, expiry
monitoring, and hospital request coordination. The frontend includes sample
admin and requester workspaces with demo-only interactions. The Express API
provides JWT authentication, MongoDB persistence, and role-scoped endpoints;
the frontend is not yet connected to the API.

> **Professional verification required:** This application does not provide
> clinical screening or transfusion guidance. Blood compatibility, screening,
> and issue must be verified by authorized healthcare professionals.

## Requirements

- Node.js 18 or newer and npm
- MongoDB running locally, or a MongoDB connection URI
- A MongoDB replica set (including a single-node local replica set) for
  transaction-backed blood issue confirmation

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

The API health check is available at `http://localhost:5000/api/health`. The
server can start without MongoDB configured so the health endpoint can be tested;
database-backed routes return `503` until `MONGODB_URI` is connected. The health
response reports the database connection state.

### MongoDB transaction support

The `POST /api/requests/:id/confirm-issue` operation deducts inventory and marks
the request complete in a single MongoDB transaction. MongoDB standalone servers
do not support transactions; use MongoDB Atlas or configure a local replica set
for confirmed blood issue. Status review and history endpoints also work with a
standalone MongoDB server.

### API overview

All endpoints are under `/api`. Protected endpoints require
`Authorization: Bearer <token>`. Request and response bodies use JSON.

### MongoDB collections

| Model / collection | Main fields |
|---|---|
| `User` / `users` | `name`, unique lowercase `email`, `passwordHash` (not returned by queries), `role`, `phone`, `organizationName`, timestamps |
| `BloodBank` / `bloodbanks` | `name`, `address`, `phone`, unique `adminUserId`, per-group `minimumStockByGroup`, timestamps |
| `BloodInventory` / `bloodinventories` | `bloodBankId`, `unitCode`, `bloodGroup`, `quantity`, `collectionDate`, `expiryDate`, `storageLocation`, `status`, timestamps |
| `BloodRequest` / `bloodrequests` | `requesterUserId`, `bloodBankId`, `patientReferenceId`, `bloodGroup`, `unitsRequested`, `unitsApproved`, `emergencyLevel`, `requiredDateTime`, `status`, `notes`, timestamps |
| `RequestStatusHistory` / `requeststatushistories` | `requestId`, `status`, `updatedByUserId`, `remarks`, `updatedAt` |

Inventory unit codes are unique within each blood bank. Inventory expiry dates
must be after collection dates; quantities are whole numbers and cannot be
negative. Request and inventory records are indexed by their owner and common
lookup fields.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Create an account. `role` is `requester` or `admin`; admin registration also requires `bloodBankName` and `address`. |
| `POST` | `/auth/login` | Public | Validate credentials and return an 8-hour JWT. |
| `GET` | `/auth/me` | Authenticated | Return the current account and its bank association, if it is an admin. |
| `GET` | `/inventory` | Admin | List this admin's bank inventory. Optional `bloodGroup` and `status` filters. |
| `POST` | `/inventory` | Admin | Add inventory with `unitCode`, `bloodGroup`, `quantity`, `collectionDate`, `expiryDate`, and `storageLocation`. |
| `GET` | `/inventory/:id` | Admin | Get one inventory record from the admin's bank. |
| `PATCH` | `/inventory/:id` | Admin | Update an inventory record from the admin's bank. |
| `DELETE` | `/inventory/:id` | Admin | Delete an inventory record from the admin's bank. |
| `GET` | `/inventory/low-stock` | Admin | Compare unexpired available stock with the bank's per-group minimums. |
| `GET` | `/inventory/expiring?days=7` | Admin | List available units expiring within the next 0–90 days. |
| `POST` | `/requests` | Requester | Create a request for a selected `bloodBankId`. |
| `GET` | `/requests` | Admin / Requester | Admins see only their bank's requests; requesters see only their own. Optional `status`, `bloodGroup`, `from`, `to`, and `limit` filters. |
| `GET` | `/requests/:id` | Admin / Requester | Get a request and status history. Admin response also includes eligible stock sorted FEFO. |
| `PATCH` | `/requests/:id/status` | Admin | Approve, partially approve, reject, or mark an approved request ready for collection. |
| `POST` | `/requests/:id/confirm-issue` | Admin | Explicitly confirm an issue for a ready request; deducts stock FEFO and marks it completed transactionally. |

Blood groups are `O+`, `O-`, `A+`, `A-`, `B+`, `B-`, `AB+`, and `AB-`.
Request statuses are `Pending`, `Approved`, `Partially Approved`, `Ready for
Collection`, `Rejected`, and `Completed`. Approval and ready status do not
deduct inventory; a separate explicit confirmation is required to issue units.
The backend records each status change in `RequestStatusHistory`.

Admin registration creates a new blood bank owned by that admin account.
Requester registration requires `organizationName`; a requester supplies the
target bank's `bloodBankId` when creating a request. Blood bank discovery and
verification workflows are not implemented in this academic prototype.

To update a request, admins send `{"status":"Approved"}` or
`{"status":"Partially Approved","unitsApproved":1}` to the status endpoint.
An approved request must be marked `Ready for Collection` before the explicit
issue call. Approval and ready status never reduce stock.

Example request creation:

```json
{
  "bloodBankId": "65a000000000000000000001",
  "patientReferenceId": "HOSP-REF-2048",
  "bloodGroup": "O+",
  "unitsRequested": 2,
  "emergencyLevel": "Urgent",
  "requiredDateTime": "2027-01-10T09:00:00.000Z",
  "notes": "Coordinate with the hospital receiving desk."
}
```

The sign-in screen remains demo-only and is not connected to these endpoints.
Request, inventory, and report values shown in the client are illustrative
sample data. Do not use this prototype to make clinical decisions.

## Run the client

In another terminal, from the project root:

```bash
npm run dev:client
```

Vite prints the local client URL when it starts.

## Build the client

```bash
npm run build
```
