-- Kjør dette i Supabase SQL Editor

-- Brukertabell
CREATE TABLE IF NOT EXISTS users (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  active BOOLEAN DEFAULT true,
  modules TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- NextCom-kunder (delt duplikatliste)
CREATE TABLE IF NOT EXISTS nextcom_kunder (
  org_nr TEXT PRIMARY KEY,
  firmanavn TEXT,
  liste_id INTEGER,
  sist_synkronisert TIMESTAMPTZ DEFAULT NOW()
);

-- Indeks for rask oppslag
CREATE INDEX IF NOT EXISTS idx_nextcom_org_nr ON nextcom_kunder(org_nr);

-- Row Level Security
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE nextcom_kunder ENABLE ROW LEVEL SECURITY;

-- Kun server (service_role) kan lese/skrive
CREATE POLICY "service_role_only_users" ON users
  USING (auth.role() = 'service_role');

CREATE POLICY "service_role_only_nextcom" ON nextcom_kunder
  USING (auth.role() = 'service_role');

-- Opprett første admin-bruker (endre passord!)
-- Passord er: Admin1234! (endre dette med quikken!)
INSERT INTO users (username, password_hash, role, modules, active)
VALUES (
  'tobias',
  '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
  'admin',
  ARRAY['brreg', 'google_places', 'nextcom_export', 'csv_export', 'meta_ads'],
  true
)
ON CONFLICT (username) DO NOTHING;
