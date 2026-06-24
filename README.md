# Lead Dedupliserer Pro — Backend

## Oppsett

### 1. Supabase
Kjør `supabase_schema.sql` i Supabase SQL Editor.

### 2. Railway
- Koble dette GitHub-repoet til Railway
- Legg til miljøvariabler i Railway:
  - `SUPABASE_URL`
  - `SUPABASE_PUBLISHABLE_KEY`
  - `SUPABASE_SECRET_KEY`
  - `JWT_SECRET` (velg en lang tilfeldig streng)

### 3. Standard admin-bruker
- Brukernavn: `tobias`
- Passord: `Admin1234!`
- **Endre passordet umiddelbart etter første innlogging**

## API-endepunkter

### Auth
- `POST /auth/login` — logg inn
- `GET /auth/verify` — verifiser token

### Admin (krever admin-rolle)
- `GET /admin/users` — hent alle brukere
- `POST /admin/users` — opprett bruker
- `PUT /admin/users/:id` — oppdater bruker
- `DELETE /admin/users/:id` — slett bruker

### NextCom
- `GET /nextcom/orgnr` — hent duplikatliste
- `POST /nextcom/sync` — synkroniser kunder (kun admin)
- `GET /nextcom/check/:orgnr` — sjekk duplikat

### Moduler
- `GET /moduler` — hent tilgjengelige moduler
