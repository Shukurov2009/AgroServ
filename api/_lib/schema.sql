-- AgroServ real backend schema (PostgreSQL / Neon)
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  phone text,
  region text,
  role text NOT NULL DEFAULT 'buyer' CHECK (role IN ('buyer','farmer','vegetable_seller','fruit_seller','product_seller','equipment_seller','equipment_renter','agronomist','delivery','user','seller','worker','admin')),
  password_hash text,
  google_id text UNIQUE,
  avatar_url text,
  avatar text NOT NULL DEFAULT '🌱',
  bio text NOT NULL DEFAULT '',
  plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free','plus','pro')),
  plan_billing text,
  plan_expires_at timestamptz,
  wallet bigint NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  user_agent text,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  category text NOT NULL,
  price bigint NOT NULL CHECK (price >= 0),
  unit text NOT NULL DEFAULT 'dona',
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  description text NOT NULL DEFAULT '',
  region text,
  phone text,
  telegram text,
  emoji text NOT NULL DEFAULT '🌱',
  gradient text,
  image_url text,
  year integer,
  condition text,
  rating numeric(2,1) NOT NULL DEFAULT 0,
  reviews_count integer NOT NULL DEFAULT 0,
  sales integer NOT NULL DEFAULT 0,
  featured boolean NOT NULL DEFAULT false,
  featured_until timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','hidden','sold','blocked')),
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('worker','agronomist')),
  name text NOT NULL,
  age integer,
  experience integer NOT NULL DEFAULT 0,
  service_type text,
  equipment text,
  specialization text,
  education text,
  price bigint NOT NULL CHECK (price >= 0),
  unit text NOT NULL,
  region text,
  phone text,
  telegram text,
  rating numeric(2,1) NOT NULL DEFAULT 0,
  reviews_count integer NOT NULL DEFAULT 0,
  completed_orders integer NOT NULL DEFAULT 0,
  verified boolean NOT NULL DEFAULT false,
  description text NOT NULL DEFAULT '',
  gradient text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','hidden','blocked')),
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  company text NOT NULL,
  type text NOT NULL,
  location text,
  salary text,
  description text NOT NULL,
  requirements jsonb NOT NULL DEFAULT '[]'::jsonb,
  contact text,
  applicants integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text,
  message text,
  status text NOT NULL DEFAULT 'sent',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_id, user_id)
);

CREATE TABLE IF NOT EXISTS videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  title text NOT NULL,
  channel text,
  category text,
  views text NOT NULL DEFAULT '0',
  duration text NOT NULL DEFAULT '-',
  emoji text,
  gradient text,
  youtube_id text,
  url text,
  description text,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number text NOT NULL UNIQUE,
  buyer_id uuid NOT NULL REFERENCES users(id),
  seller_id uuid REFERENCES users(id),
  seller_ids uuid[] NOT NULL DEFAULT '{}',
  courier_id uuid REFERENCES users(id) ON DELETE SET NULL,
  type text NOT NULL CHECK (type IN ('product','service')),
  status text NOT NULL DEFAULT 'pending',
  payment_method text NOT NULL DEFAULT 'manual',
  payment_status text NOT NULL DEFAULT 'pending',
  subtotal bigint NOT NULL,
  delivery_fee bigint NOT NULL DEFAULT 0,
  discount bigint NOT NULL DEFAULT 0,
  total bigint NOT NULL,
  commission_rate numeric(5,2) NOT NULL DEFAULT 0,
  commission_amount bigint NOT NULL DEFAULT 0,
  address text,
  phone text,
  note text,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  promo_code text,
  credited boolean NOT NULL DEFAULT false,
  refunded boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  type text NOT NULL,
  amount bigint NOT NULL,
  balance_after bigint,
  description text,
  reference text,
  provider text,
  provider_tx_id text,
  status text NOT NULL DEFAULT 'completed',
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount bigint NOT NULL CHECK (amount > 0),
  card_number text NOT NULL,
  card_holder text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  admin_note text,
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS withdrawals_user_idx ON withdrawals(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS withdrawals_status_idx ON withdrawals(status, created_at DESC);

-- To'lov kartasi bir marta ulanadi va pul shu kartaga tushadi.
ALTER TABLE users ADD COLUMN IF NOT EXISTS card_number text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS card_holder text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS card_phone text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS card_linked_at timestamptz;
-- Karta qaysi provayder orqali tekshirilgani (paylov yoki generic).
ALTER TABLE users ADD COLUMN IF NOT EXISTS card_provider text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS card_provider_id text;

-- Paylov orqali karta ulash sessiyasi. SMS kodni Uzcard/Humo protsessing
-- markazi yuboradi, shuning uchun kodni biz saqlamaymiz — faqat provider cid.
CREATE TABLE IF NOT EXISTS card_link_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'paylov',
  provider_card_id text NOT NULL,
  card_number text NOT NULL,
  card_holder text NOT NULL,
  phone text NOT NULL,
  otp_phone_masked text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','failed','expired')),
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS card_link_sessions_user_idx ON card_link_sessions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS card_link_sessions_status_idx ON card_link_sessions(status, expires_at) WHERE status = 'pending';

-- Eski (provaydersiz) sessionlar 10 daqiqadan keyin avtomatik yaroqsiz.
CREATE INDEX IF NOT EXISTS card_link_sessions_expiry_idx ON card_link_sessions(expires_at) WHERE status = 'pending';

-- Yetkazib beruvchilar navbati.
ALTER TABLE users ADD COLUMN IF NOT EXISTS delivery_status text NOT NULL DEFAULT 'idle';
ALTER TABLE users ADD COLUMN IF NOT EXISTS delivery_queue_at timestamptz NOT NULL DEFAULT now();

-- Buyurtma marshruti va kuryer hisob-kitobi.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS pickup_region text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_region text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS distance_km numeric(10,2);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_batch_id uuid;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_payout bigint NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_at timestamptz;

-- Har bir yuklash sikli (mashina to'ldi -> topshirildi) alohida partiya.
CREATE TABLE IF NOT EXISTS courier_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  courier_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'loading' CHECK (status IN ('loading','delivering','delivered','cancelled')),
  order_count integer NOT NULL DEFAULT 0,
  total_amount bigint NOT NULL DEFAULT 0,
  total_distance numeric(10,2) NOT NULL DEFAULT 0,
  payout bigint NOT NULL DEFAULT 0,
  paid boolean NOT NULL DEFAULT false,
  started_at timestamptz NOT NULL DEFAULT now(),
  full_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS courier_batches_courier_idx ON courier_batches(courier_id, created_at DESC);
CREATE INDEX IF NOT EXISTS courier_batches_status_idx ON courier_batches(status, created_at DESC);

-- SMS orqali tasdiqlash kodlari.
CREATE TABLE IF NOT EXISTS otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL,
  phone text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  consumed_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS otp_codes_user_idx ON otp_codes(user_id, purpose, created_at DESC);

-- Takroriy AI savollari uchun javob keshi (provayder limitini tejaydi).
CREATE TABLE IF NOT EXISTS ai_cache (
  cache_key text PRIMARY KEY,
  question text NOT NULL,
  reply text NOT NULL,
  provider text,
  model text,
  hits integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_cache_last_used_idx ON ai_cache(last_used_at DESC);

ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS commission bigint NOT NULL DEFAULT 0;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS net_amount bigint;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS auto_approved boolean NOT NULL DEFAULT false;

-- Admin bank o'tkazmasidan keyin to'langanligini qayd etish.
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS payout_ref text;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS paid_at timestamptz;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS paid_by uuid REFERENCES users(id) ON DELETE SET NULL;

-- Hamyon ichidagi foydalanuvchilararo o'tkazmalar (komissiyasiz).
CREATE TABLE IF NOT EXISTS wallet_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount bigint NOT NULL CHECK (amount > 0),
  note text,
  request_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sender_id, request_id)
);

CREATE INDEX IF NOT EXISTS wallet_transfers_sender_idx ON wallet_transfers(sender_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wallet_transfers_recipient_idx ON wallet_transfers(recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wallet_transfers_created_idx ON wallet_transfers(created_at DESC);

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('plan','feature','wallet_topup','order')),
  reference text,
  amount bigint NOT NULL CHECK (amount >= 0),
  provider text NOT NULL DEFAULT 'manual',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','cancelled','failed')),
  provider_tx_id text,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS cart_items (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  qty integer NOT NULL CHECK (qty > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('product','service')),
  target_id uuid NOT NULL,
  stars integer NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, target_type, target_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  name text NOT NULL,
  email text NOT NULL,
  subject text,
  message text NOT NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscribers (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_type text NOT NULL,
  number text NOT NULL,
  holder text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS promo_codes (
  code text PRIMARY KEY,
  type text NOT NULL CHECK (type IN ('percent','fixed')),
  value bigint NOT NULL,
  max_discount bigint,
  min_total bigint NOT NULL DEFAULT 0,
  scope text NOT NULL CHECK (scope IN ('order','plan','feature')),
  description text,
  max_uses integer,
  uses integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_usage (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day date NOT NULL,
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

CREATE TABLE IF NOT EXISTS password_resets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','resolved','rejected')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

ALTER TABLE password_resets ADD COLUMN IF NOT EXISTS token_hash text;
ALTER TABLE password_resets ADD COLUMN IF NOT EXISTS expires_at timestamptz;
ALTER TABLE password_resets ADD COLUMN IF NOT EXISTS used_at timestamptz;
CREATE INDEX IF NOT EXISTS password_resets_token_idx
  ON password_resets (token_hash) WHERE token_hash IS NOT NULL;

CREATE SEQUENCE IF NOT EXISTS order_number_seq START WITH 1001;

ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar text NOT NULL DEFAULT '🌱';
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS seller_ids uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_id uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_status_check;
ALTER TABLE products ADD CONSTRAINT products_status_check
  CHECK (status IN ('active','paused','hidden','sold','blocked'));
ALTER TABLE services DROP CONSTRAINT IF EXISTS services_status_check;
ALTER TABLE services ADD CONSTRAINT services_status_check
  CHECK (status IN ('active','paused','hidden','blocked'));

CREATE INDEX IF NOT EXISTS products_seller_idx ON products(seller_id);
CREATE INDEX IF NOT EXISTS products_status_idx ON products(status);
CREATE INDEX IF NOT EXISTS services_user_idx ON services(user_id);
CREATE INDEX IF NOT EXISTS orders_buyer_idx ON orders(buyer_id);
CREATE INDEX IF NOT EXISTS orders_seller_idx ON orders(seller_id);
CREATE INDEX IF NOT EXISTS orders_courier_idx ON orders(courier_id);
CREATE INDEX IF NOT EXISTS transactions_user_idx ON transactions(user_id);
CREATE INDEX IF NOT EXISTS payments_user_idx ON payments(user_id);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS reviews_target_idx ON reviews(target_type, target_id);

-- SIAT STAT (siat.stat.uz/data/1327) oylik bozor narxlari bazasi.
CREATE TABLE IF NOT EXISTS market_products (
  code text PRIMARY KEY,
  name text NOT NULL,
  name_ru text NOT NULL DEFAULT '',
  name_en text NOT NULL DEFAULT '',
  group_name text NOT NULL DEFAULT '',
  unit text NOT NULL DEFAULT '1 kg',
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS market_prices (
  product_code text NOT NULL REFERENCES market_products(code) ON DELETE CASCADE,
  year integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  month integer NOT NULL CHECK (month BETWEEN 1 AND 12),
  price numeric(14,2) NOT NULL CHECK (price > 0),
  PRIMARY KEY (product_code, year, month)
);

CREATE INDEX IF NOT EXISTS market_prices_period_idx ON market_prices(year, month);

CREATE TABLE IF NOT EXISTS market_sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_url text NOT NULL,
  dataset_updated_at timestamptz,
  status text NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'failed')),
  product_count integer NOT NULL DEFAULT 0,
  price_count integer NOT NULL DEFAULT 0,
  latest_period text,
  error text,
  trigger_source text NOT NULL DEFAULT 'manual',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS market_sync_runs_created_idx ON market_sync_runs(created_at DESC);
