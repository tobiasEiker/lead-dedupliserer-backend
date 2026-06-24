const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json());

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY
);

const JWT_SECRET = process.env.JWT_SECRET || 'lead-dedupliserer-secret';

// ─── MIDDLEWARE ────────────────────────────────────────────────
function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Ikke innlogget' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Ugyldig token' });
  }
}

function adminMiddleware(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Krever admin-tilgang' });
  next();
}

// ─── AUTH ──────────────────────────────────────────────────────

// Logg inn
app.post('/auth/login', async (req, res) => {
  const { username, password } = req.body;
  const { data: user, error } = await supabase
    .from('users')
    .select('*')
    .eq('username', username)
    .single();

  if (error || !user) return res.status(401).json({ error: 'Feil brukernavn eller passord' });
  if (!user.active) return res.status(403).json({ error: 'Brukeren er deaktivert' });

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return res.status(401).json({ error: 'Feil brukernavn eller passord' });

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role, modules: user.modules },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  res.json({ token, user: { id: user.id, username: user.username, role: user.role, modules: user.modules } });
});

// Verifiser token
app.get('/auth/verify', authMiddleware, (req, res) => {
  res.json({ user: req.user });
});

// ─── ADMIN: BRUKERE ────────────────────────────────────────────

// Hent alle brukere
app.get('/admin/users', authMiddleware, adminMiddleware, async (req, res) => {
  const { data, error } = await supabase
    .from('users')
    .select('id, username, role, active, modules, created_at')
    .order('created_at');
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Opprett bruker
app.post('/admin/users', authMiddleware, adminMiddleware, async (req, res) => {
  const { username, password, role, modules } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Brukernavn og passord er påkrevd' });

  const hash = await bcrypt.hash(password, 10);
  const { data, error } = await supabase
    .from('users')
    .insert({ username, password_hash: hash, role: role || 'user', modules: modules || [], active: true })
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.json({ id: data.id, username: data.username, role: data.role, modules: data.modules });
});

// Oppdater bruker
app.put('/admin/users/:id', authMiddleware, adminMiddleware, async (req, res) => {
  const { role, active, modules, password } = req.body;
  const updates = {};
  if (role !== undefined) updates.role = role;
  if (active !== undefined) updates.active = active;
  if (modules !== undefined) updates.modules = modules;
  if (password) updates.password_hash = await bcrypt.hash(password, 10);

  const { error } = await supabase.from('users').update(updates).eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// Slett bruker
app.delete('/admin/users/:id', authMiddleware, adminMiddleware, async (req, res) => {
  const { error } = await supabase.from('users').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// ─── NEXTCOM-KUNDER (delt duplikatliste) ───────────────────────

// Hent alle org.nr for duplikatsjekk
app.get('/nextcom/orgnr', authMiddleware, async (req, res) => {
  const { data, error } = await supabase
    .from('nextcom_kunder')
    .select('org_nr, firmanavn, sist_synkronisert')
    .order('sist_synkronisert', { ascending: false })
    .limit(1, { foreignTable: '' });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Synkroniser NextCom-kunder (kun admin)
app.post('/nextcom/sync', authMiddleware, adminMiddleware, async (req, res) => {
  const { customers } = req.body;
  if (!Array.isArray(customers)) return res.status(400).json({ error: 'customers må være en liste' });

  const upserts = customers.map(c => ({
    org_nr: c.org_nr,
    firmanavn: c.firmanavn || '',
    liste_id: c.liste_id || null,
    sist_synkronisert: new Date().toISOString()
  }));

  const { error } = await supabase
    .from('nextcom_kunder')
    .upsert(upserts, { onConflict: 'org_nr' });

  if (error) return res.status(500).json({ error: error.message });
  res.json({ synkronisert: customers.length });
});

// Sjekk duplikat
app.get('/nextcom/check/:orgnr', authMiddleware, async (req, res) => {
  const { data, error } = await supabase
    .from('nextcom_kunder')
    .select('org_nr')
    .eq('org_nr', req.params.orgnr)
    .single();

  if (error && error.code !== 'PGRST116') return res.status(500).json({ error: error.message });
  res.json({ duplikat: !!data });
});

// ─── TILGJENGELIGE MODULER ─────────────────────────────────────
const MODULER = [
  { id: 'brreg', navn: 'Brreg-berikelse', beskrivelse: 'Henter org.nr, adresse og daglig leder' },
  { id: 'google_places', navn: 'Google Places', beskrivelse: 'Henter telefonnummer og nettside' },
  { id: 'meta_ads', navn: 'Meta Ad Library', beskrivelse: 'Sjekker om bedriften kjører Meta-annonser' },
  { id: 'nextcom_export', navn: 'NextCom eksport', beskrivelse: 'Eksporterer leads til NextCom' },
  { id: 'csv_export', navn: 'CSV eksport', beskrivelse: 'Eksporterer leads som CSV/XLS' },
];

app.get('/moduler', authMiddleware, (req, res) => {
  res.json(MODULER);
});

// ─── HELSE ─────────────────────────────────────────────────────
app.get('/', (req, res) => res.json({ status: 'ok', version: '1.0.0' }));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Server kjører på port ${PORT}`));
