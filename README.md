# CloudBox — Backend API

A production-grade REST API for **CloudBox**, a secure cloud storage platform, built with
Node.js, Express, Prisma, PostgreSQL, and Firebase Authentication — matching the architecture
in the project documentation.

## Stack

- **Runtime:** Node.js 18+, Express.js
- **Database:** PostgreSQL via Prisma ORM
- **Auth:** Firebase Authentication (Google Sign-In) — ID tokens verified with Firebase Admin SDK
- **Uploads:** Multer (UUID filenames, category subfolders, no compression); storage backend is pluggable — local disk (default) or S3 / any S3-compatible service (MinIO, DigitalOcean Spaces, Cloudflare R2, ...)
- **Validation:** Zod
- **Security:** Helmet, CORS, rate limiting, Firebase token verification, per-user file isolation

## Project structure

```
src/
  config/         # env, Prisma client, Firebase Admin init
  middleware/      # auth guard, upload (multer), validation, error handling
  controllers/     # request/response glue
  services/        # business logic (auth, folder, file, storage)
    storage/       # storage drivers: local.driver.js (disk), s3.driver.js (S3/MinIO)
  routes/          # Express routers
  validators/      # Zod schemas
  utils/           # ApiError, ApiResponse, asyncHandler, logger, constants
  app.js           # Express app assembly
  server.js        # bootstrap + graceful shutdown
prisma/
  schema.prisma    # User, Folder, File models
uploads/            # local file storage (images/videos/pdf/documents/others)
```

## 1. Prerequisites

- Node.js >= 18
- PostgreSQL instance (local or hosted, e.g. Neon/Supabase/RDS)
- A Firebase project with **Google Sign-In** enabled and a **service account key**

## 2. Setup

```bash
npm install
cp .env.example .env
```

Edit `.env`:

- `DATABASE_URL` — your PostgreSQL connection string
- Firebase credentials — either:
  - `FIREBASE_SERVICE_ACCOUNT_PATH` pointing to a downloaded service account JSON
    (Firebase Console → Project Settings → Service Accounts → Generate new private key), **or**
  - the three inline vars `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`

> `npm install` runs `prisma generate` automatically via `postinstall`. If your network blocks
> `binaries.prisma.sh`, run `npx prisma generate` again once you have normal internet access.

### Storage backend

Set `STORAGE_DRIVER` in `.env` to choose where uploaded files actually live. The rest of the
app (quota checks, DB metadata, delete/cascade logic) is identical either way — only
`src/services/storage.service.js` and the two drivers it wraps care about this setting.

**`STORAGE_DRIVER=local` (default)** — files are written to `UPLOAD_DIR` on disk, under
`images/ videos/ pdf/ documents/ others/`. Nothing else to configure.

**`STORAGE_DRIVER=s3`** — files are uploaded to an S3 bucket (real AWS S3, or any
S3-compatible service). Set:

```
STORAGE_DRIVER=s3
S3_BUCKET=your-bucket-name
S3_REGION=us-east-1
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
```

For **MinIO** (or another self-hosted/non-AWS endpoint), also set:

```
S3_ENDPOINT=http://localhost:9000     # your MinIO/Spaces/R2 endpoint
S3_FORCE_PATH_STYLE=true              # required by MinIO
```

Quick local MinIO for development:

```bash
docker run -p 9000:9000 -p 9001:9001 \
  -e MINIO_ROOT_USER=minioadmin -e MINIO_ROOT_PASSWORD=minioadmin \
  minio/minio server /data --console-address ":9001"
```

Then create the bucket (via the console at `http://localhost:9001`, or `mc mb local/your-bucket-name`)
and point the env vars above at it (`S3_ACCESS_KEY_ID=minioadmin`, `S3_SECRET_ACCESS_KEY=minioadmin`).

Behavior notes:
- Uploads are buffered in memory by Multer, then streamed to the bucket only *after* the
  folder-ownership and quota checks pass — a doomed upload never touches S3.
- `GET /api/files/download/:id` **302-redirects** to a presigned URL (valid for
  `S3_SIGNED_URL_EXPIRY_SECONDS`, default 300s) instead of streaming the file through this
  server, same as it would from a CDN-backed bucket in production.
- Switching `STORAGE_DRIVER` after files already exist does **not** migrate them — existing
  `File.path` values are only valid under the driver they were written with.

## 3. Database

```bash
npx prisma migrate dev --name init   # creates tables from prisma/schema.prisma
npx prisma studio                     # optional: browse data in a GUI
```

## 4. Run

```bash
npm run dev     # nodemon, auto-restart
npm start       # production
```

Server boots on `http://localhost:5000` by default. Health check: `GET /api/health`.

## 5. Authentication flow

The Flutter client signs in with Firebase (`google_sign_in` + `firebase_auth`), gets an
**ID token**, and sends it on every request as:

```
Authorization: Bearer <firebase-id-token>
```

- `POST /api/auth/login` — verifies the token and **creates the user row on first login**
  (or refreshes name/photo on subsequent logins). Call this once right after Firebase sign-in.
- All other routes require the same header and resolve `req.user` from the local DB via the
  `requireAuth` middleware — a valid Firebase token alone isn't enough until the user has
  logged in at least once.

## 6. API reference

### Auth
| Method | Route | Description |
|---|---|---|
| POST | `/api/auth/login` | Verify Firebase token, sync/create local user |
| POST | `/api/auth/logout` | Revoke Firebase refresh tokens |
| GET | `/api/auth/profile` | Get current user + storage usage |

### Folders
| Method | Route | Description |
|---|---|---|
| POST | `/api/folders` | Create folder (`name`, optional `parentFolderId`) |
| GET | `/api/folders?parentFolderId=` | List folders in a directory (`root` or a folder UUID) |
| GET | `/api/folders/:id` | Get one folder |
| PUT | `/api/folders/:id` | Rename / move folder |
| DELETE | `/api/folders/:id` | Delete folder + all nested subfolders/files (cascade) |

### Files
| Method | Route | Description |
|---|---|---|
| POST | `/api/files/upload` | Multipart upload, field name `files` (up to 10), optional `folderId` |
| GET | `/api/files?folderId=&search=&category=&page=&limit=` | List/search files |
| GET | `/api/files/:id` | Get file metadata |
| GET | `/api/files/download/:id` | Download original file |
| PUT | `/api/files/:id` | Rename / move file |
| DELETE | `/api/files/:id` | Delete file |

All responses share the shape:

```json
{ "success": true, "message": "...", "data": { ... } }
```

Errors:

```json
{ "success": false, "message": "...", "code": "NOT_FOUND", "details": [...] }
```

## 7. Design notes matching the documentation

- **No compression/resizing:** files are stored exactly as uploaded, whichever driver is active (no `sharp`/re-encoding step).
- **UUID filenames:** every stored file is renamed to `<uuid>.<ext>` to avoid collisions; the original name is preserved in the DB (`originalName`) for display/download.
- **Category subfolders:** `images|videos|pdf|documents|others`, resolved from MIME type — a disk subfolder under `UPLOAD_DIR` for the local driver, or an object-key prefix for the S3 driver. `File.path` stores this relative key either way.
- **User isolation:** every query is scoped by `uploadedBy`/`userId`; one user can never read/modify another user's files or folders.
- **Storage usage tracking:** `User.storageUsed` is incremented/decremented transactionally alongside file create/delete, and quota is enforced before writing an upload's metadata (the file already on disk is rolled back if the quota check fails).
- **Cascading delete:** deleting a folder cascades to subfolders and file rows at the DB level (Prisma `onDelete: Cascade`); the corresponding files are then removed from disk and the user's `storageUsed` is decremented.
- **BS fiscal-year billing etc.** from the wider Restrola project are out of scope here — this backend follows the CloudBox documentation only.

## 8. What's intentionally left for you to wire up next

- Shared links / folder sharing
- Refresh-token blacklist persistence if you want logout to be enforced immediately across all backend instances
- CI + Docker (not requested in the doc, but the code has no framework lock-in that would block it)
