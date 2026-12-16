# ANIBEATS Backend (Parts 1 & 2: Auth + Library + POPs)

Standalone Java 17 + Spring Boot backend service for ANIBEATS.

- **Stack:** Java 17, Spring Boot 3.4, Spring Security, Spring Data JPA, Jakarta Bean Validation, JJWT (HS256), BCrypt (work factor 12), PostgreSQL, Flyway, Maven.
- **Auth Authority:** Spring Boot is the sole authentication authority. Supabase is used strictly for hosted PostgreSQL (no Supabase Auth, Firebase Auth, or third-party auth). The React frontend never connects directly to the database.
- **Current Scope:** Flyway migrations (`users`, `refresh_tokens`, `liked_songs`, `playlists`, `playlist_songs`, `pops`), auth endpoints, liked songs, playlists, POPs, and health check. Redis, HttpOnly cookies, CSRF protection, and admin endpoints are deferred to Part 3.

## Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check (`200 OK`) |
| `POST` | `/api/auth/signup` | Public | Register a new `USER` account (`201 Created`) |
| `POST` | `/api/auth/login` | Public | Authenticate and receive 15-minute access token + 7-day refresh token (`200 OK`) |
| `POST` | `/api/auth/refresh` | Public | Rotate refresh token and issue a new access token; reuse revokes all active tokens for that user (`200 OK`) |
| `POST` | `/api/auth/logout` | Public | Revoke a refresh token (`200 OK`) |
| `GET` | `/api/auth/me` | Bearer JWT | Return current user profile (`id`, `username`, `email`, `role`, `createdAt`) |
| `GET` | `/api/users/me/liked` | Bearer JWT | Paginated liked songs for the authenticated user (`page`, `size` max 50) |
| `POST` | `/api/users/me/liked` | Bearer JWT | Like a song; prevents duplicate likes per user + title + artist (`201 Created`) |
| `DELETE` | `/api/users/me/liked/{id}` | Bearer JWT | Remove an owned liked song (`204 No Content`) |
| `GET` | `/api/users/me/playlists` | Bearer JWT | List the authenticated user's playlists with song counts |
| `POST` | `/api/users/me/playlists` | Bearer JWT | Create a playlist (`201 Created`) |
| `GET` | `/api/users/me/playlists/{id}` | Bearer JWT | Get an owned playlist and its songs |
| `POST` | `/api/users/me/playlists/{id}/songs` | Bearer JWT | Add a song to an owned playlist (`201 Created`) |
| `DELETE` | `/api/users/me/playlists/{id}/songs/{songId}` | Bearer JWT | Remove a song from an owned playlist (`204 No Content`) |
| `DELETE` | `/api/users/me/playlists/{id}` | Bearer JWT | Delete an owned playlist and its songs (`204 No Content`) |
| `POST` | `/api/pops` | Bearer JWT | Record a POP (DB-backed rate limit, once per hour per user + song) and return total song `popCount` (`201 Created`) |
| `GET` | `/api/pops` | Bearer JWT | Paginated recent POPs (`id`, `username`, `songTitle`, `artist`, `createdAt`) |

## Required Environment Variables

See `.env.example` for the list of variables (never commit real secrets).

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection URI (`postgresql://...`, `postgres://...`, or `jdbc:postgresql://...`). |
| `JWT_SECRET` | Yes | High-entropy HS256 signing secret, at least 32 bytes (256 bits). Generate with `openssl rand -base64 48`. |
| `PORT` | No | HTTP port (defaults to `8080`; Render sets this automatically). |

### Supabase PostgreSQL Notes

- Use the **Session Pooler** connection string on port `5432` (not the Transaction Pooler on port `6543`) so Flyway schema migrations and advisory locks run reliably, and because Render services typically require IPv4.
- Standard Supabase `postgresql://user:password@host:5432/postgres` URIs are automatically converted to JDBC format at startup, and `sslmode=require` is added for non-local hosts unless already specified.
- If your database password contains special URI characters (such as `@`, `#`, `:`, `/`, `%`, `?`, or `&`), URL-encode them before placing them in `DATABASE_URL`.

## Render Deployment Settings

Deploy this directory as a **Web Service** on Render:

- **Root Directory:** `anibeats-backend`
- **Runtime:** Java (or Docker with JDK 17)
- **Build Command:** `./mvnw clean package -DskipTests`
- **Start Command:** `java -jar target/*.jar`
- **Health Check Path:** `/api/health`
- **Environment Variables:** `DATABASE_URL`, `JWT_SECRET`

CORS is restricted strictly to `https://anibeats.vercel.app`.

## Local Development

1. Ensure Java 17 is installed and active (`java -version`).
2. Copy `.env.example` to `.env` (gitignored) or export `DATABASE_URL` and `JWT_SECRET` in your shell:

   ```bash
   export DATABASE_URL="postgresql://postgres:your_password@localhost:5432/anibeats"
   export JWT_SECRET="$(openssl rand -base64 48)"
   ```

3. Run the application (Flyway automatically creates the `users` and `refresh_tokens` tables):

   ```bash
   ./mvnw spring-boot:run
   ```

4. Run the automated test suite (uses an embedded H2 database in PostgreSQL compatibility mode with Flyway enabled):

   ```bash
   ./mvnw clean test
   ```

5. Build the executable JAR:

   ```bash
   ./mvnw clean package -DskipTests
   ```
