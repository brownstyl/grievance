-- Still With Me — identity and writing, as a database would declare it.
--
-- The service as it runs today keeps accounts in data/accounts.json and each
-- person's writing in data/content/<account>.json, because it has to run on
-- one laptop with no dependencies. Photos and videos are files in data/media
-- and the record only carries their address. The rules below are the same
-- rules, written down in the language a real database understands, so the
-- move off a single file changes where the data lives and nothing else.
--
-- Every unique rule here is enforced today by server/auth.go: the lookup and
-- the insert happen under one lock, before anything is written. There is no
-- window in which two sign ups can both believe an address is free.

CREATE TABLE accounts (
  id              text PRIMARY KEY,

  -- One address, one account. Stored lowercased and trimmed, so Ada@Mail.com
  -- and ada@mail.com are the same key rather than two.
  email           text UNIQUE,

  -- One number, one account. Stored E.164 (+233551234567), because 0551234567
  -- and +233551234567 are the same phone and must not open two accounts.
  phone           text UNIQUE,

  -- One Google identity, one account. Also unique, so a second Google sign in
  -- links to the account it belongs to instead of making a twin.
  google_id       text UNIQUE,

  name            text NOT NULL,
  -- NULL for an account made through Google: there is no password to keep.
  password_hash   text,
  phone_verified  boolean NOT NULL DEFAULT false,
  email_verified  boolean NOT NULL DEFAULT false,
  avatar          text,
  hue             integer NOT NULL DEFAULT 0,
  -- pending = signed up, number not yet proved. active = in.
  status          text NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'active', 'suspended')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_seen_at    timestamptz NOT NULL DEFAULT now()
);

-- An account needs at least one way in. A row with neither an address nor a
-- number could never be signed into, so it should not exist.
ALTER TABLE accounts ADD CONSTRAINT accounts_have_a_door
  CHECK (email IS NOT NULL OR phone IS NOT NULL);

-- The indexes above are declared inline so they cannot be forgotten. Repeating
-- them here in the form a partial index takes, for the case where empty
-- strings arrive from an importer rather than the service.
CREATE UNIQUE INDEX accounts_email_once
  ON accounts (lower(email)) WHERE email IS NOT NULL AND email <> '';
CREATE UNIQUE INDEX accounts_phone_once
  ON accounts (phone) WHERE phone IS NOT NULL AND phone <> '';
CREATE UNIQUE INDEX accounts_google_once
  ON accounts (google_id) WHERE google_id IS NOT NULL AND google_id <> '';

-- A signed in device. The token itself is never stored: token_hash is
-- sha256(token), so a copy of this table cannot be replayed as anyone.
CREATE TABLE sessions (
  token_hash      text PRIMARY KEY,
  account_id      text NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  expires_at      timestamptz NOT NULL,
  seen_at         timestamptz NOT NULL DEFAULT now(),
  device          text
);

CREATE INDEX sessions_by_account ON sessions (account_id);
CREATE INDEX sessions_expiring ON sessions (expires_at);

-- One code in flight per person and purpose. Kept in memory by the service,
-- declared here because a restart should not be the reason a code is lost.
CREATE TABLE phone_codes (
  id              text PRIMARY KEY,
  account_id      text NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  purpose         text NOT NULL CHECK (purpose IN ('signup', 'login', 'reset')),
  phone           text NOT NULL,
  code_hash       text NOT NULL,
  expires_at      timestamptz NOT NULL,
  tried           integer NOT NULL DEFAULT 0,
  used            boolean NOT NULL DEFAULT false
);

-- Only one live code per person per reason: asking again replaces the last.
CREATE UNIQUE INDEX phone_codes_one_live
  ON phone_codes (account_id, purpose) WHERE used = false;

-- Sends are logged so one number cannot be used as a text cannon.
CREATE TABLE code_sends (
  id              bigserial PRIMARY KEY,
  phone           text NOT NULL,
  sent_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX code_sends_recent ON code_sends (phone, sent_at DESC);

-- ---------------------------------------------------------------- writing
--
-- Everything a person makes or marks belongs to their account. One document
-- per account is what the service writes today; the tables below are the same
-- information, one fact per row, if the shelf ever moves to a real database.

CREATE TABLE posts (
  id              text PRIMARY KEY,
  author_id       text NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  intent          text NOT NULL,
  body            text NOT NULL DEFAULT '',
  child_name      text,
  circle_id       text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  edited_at       timestamptz,
  hidden          boolean NOT NULL DEFAULT false
);

CREATE INDEX posts_by_author ON posts (author_id, created_at DESC);

-- A photo or a video on a post. The file itself is data/media/<file>; this row
-- is the address, the shape of the frame and the order it was placed in.
CREATE TABLE post_media (
  id              text PRIMARY KEY,
  post_id         text NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  kind            text NOT NULL CHECK (kind IN ('image', 'video')),
  url             text NOT NULL,
  width           integer,
  height          integer,
  position        integer NOT NULL DEFAULT 0,
  caption         text
);

CREATE INDEX post_media_by_post ON post_media (post_id, position);

-- The conversation. parent_id points at the comment this one answers, and a
-- reply to a reply is a row like any other: there is no depth column and no
-- ceiling. The app shows every answer under the comment that started the
-- thread, however many there are and however deep the answer was written.
CREATE TABLE comments (
  id              text PRIMARY KEY,
  post_id         text NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  parent_id       text REFERENCES comments (id) ON DELETE CASCADE,
  author_id       text NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  body            text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX comments_by_post ON comments (post_id, created_at);
CREATE INDEX comments_by_parent ON comments (parent_id, created_at);

-- One heart per person per comment, one candle per person per post, one save.
-- The same key twice is the same feeling, not a second one.
CREATE TABLE comment_hearts (
  account_id      text NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  comment_id      text NOT NULL REFERENCES comments (id) ON DELETE CASCADE,
  PRIMARY KEY (account_id, comment_id)
);

CREATE TABLE candles (
  account_id      text NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  post_id         text NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  PRIMARY KEY (account_id, post_id)
);

CREATE TABLE saves (
  account_id      text NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  post_id         text NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  PRIMARY KEY (account_id, post_id)
);

CREATE TABLE follows (
  follower_id     text NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  followee_id     text NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id <> followee_id)
);

CREATE TABLE circles (
  id              text PRIMARY KEY,
  name            text NOT NULL,
  blurb           text NOT NULL DEFAULT '',
  admin_id        text NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  visibility      text NOT NULL DEFAULT 'private'
                    CHECK (visibility IN ('public', 'private')),
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE circle_members (
  circle_id       text NOT NULL REFERENCES circles (id) ON DELETE CASCADE,
  account_id      text NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  joined_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (circle_id, account_id)
);

CREATE TABLE rituals (
  id              text PRIMARY KEY,
  account_id      text NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  title           text NOT NULL,
  kind            text NOT NULL,
  date            date NOT NULL,
  remind          boolean NOT NULL DEFAULT true,
  candles         integer NOT NULL DEFAULT 0
);

CREATE TABLE asks (
  id              text PRIMARY KEY,
  account_id      text NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  title           text NOT NULL,
  detail          text NOT NULL DEFAULT '',
  needed_by       date,
  fulfilled       boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- A file the service is holding. The name on disk is generated, never taken
-- from the upload, and the hash means the same photo sent twice is kept once.
CREATE TABLE media (
  id              text PRIMARY KEY,
  owner_id        text NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  sha256          text NOT NULL UNIQUE,
  mime            text NOT NULL,
  bytes           integer NOT NULL,
  path            text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX media_by_owner ON media (owner_id, created_at DESC);
