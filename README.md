# CloudBox — Backend API

A production-grade REST API for **CloudBox**, a secure cloud storage platform, built with
Node.js, Express, Prisma, PostgreSQL, and Firebase Authentication — matching the architecture
in the project documentation.

## Stack

- **Runtime:** Node.js 18+, Express.js
- **Database:** PostgreSQL via Prisma ORM
- **Auth:** Firebase Authentication (Google Sign-In) — ID tokens verified with Firebase Admin SDK
- **Uploads:** Multer (UUID filenames, category subfolders, no compression); uploads are staged locally, pushed to Cloudinary, and then removed from the uploads folder
- **Validation:** Zod
- **Security:** Helmet, CORS, rate limiting, Firebase token verification, per-user file isolation

## Project structure

```
src/
  config/         # env, Prisma client, Firebase Admin init
  middleware/      # auth guard, upload (multer), validation, error handling
  controllers/     # request/response glue
  services/        # business logic (auth, folder, file, storage)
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

Uploads are first written to `UPLOAD_DIR` as a local staging copy, then uploaded to
Cloudinary once the quota and folder checks pass. The backend stores the Cloudinary secure
URL in `File.path` and the Cloudinary `public_id` in `File.publicId` so deletes can clean up
the remote asset.

Set these env vars in `.env`:

```
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
CLOUDINARY_FOLDER=cloudbox
```

Behavior notes:
- Local staging files are deleted immediately after Cloudinary confirms the upload.
- `GET /api/files/download/:id` redirects to the stored Cloudinary URL for new uploads.
- Older rows that still point at local upload paths continue to work through the local
  uploads folder fallback.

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
- **Category subfolders:** `images|videos|pdf|documents|others`, resolved from MIME type — a disk subfolder under `UPLOAD_DIR` for the staging copy, and a Cloudinary folder prefix for the uploaded asset. `File.path` stores the Cloudinary URL.
- **User isolation:** every query is scoped by `uploadedBy`/`userId`; one user can never read/modify another user's files or folders.
- **Storage usage tracking:** `User.storageUsed` is incremented/decremented transactionally alongside file create/delete, and quota is enforced before writing an upload's metadata (the file already on disk is rolled back if the quota check fails).
- **Cascading delete:** deleting a folder cascades to subfolders and file rows at the DB level (Prisma `onDelete: Cascade`); the corresponding files are then removed from disk and the user's `storageUsed` is decremented.
- **BS fiscal-year billing etc.** from the wider Restrola project are out of scope here — this backend follows the CloudBox documentation only.

## 8. What's intentionally left for you to wire up next

- Shared links / folder sharing
- Refresh-token blacklist persistence if you want logout to be enforced immediately across all backend instances
- CI + Docker (not requested in the doc, but the code has no framework lock-in that would block it)
