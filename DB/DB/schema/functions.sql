--
-- PostgreSQL database dump
--

\restrict oknzAB8a20g1XJf14KHjrk66aOgwQS6VMVK8oAu6Lv6LnPrkNKSHr3QIYtSUyKE

-- Dumped from database version 17.6 (Postgres.app)
-- Dumped by pg_dump version 18.0

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: enforce_raw_event_mode(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.enforce_raw_event_mode() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  -- PERSONAL: require profile_id
  IF NEW.profile_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  -- GENERIC STUB: profile_id must be NULL, calc_type='generic_stub', sign_id present
  IF NEW.profile_id IS NULL
     AND NEW.calc_type = 'generic_stub'
     AND NEW.sign_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION
    'astro_raw_event requires either (profile_id for personal) OR (generic_stub with sign_id). Got profile_id=%, calc_type=%, sign_id=%',
    NEW.profile_id, NEW.calc_type, NEW.sign_id;
END;
$$;


ALTER FUNCTION public.enforce_raw_event_mode() OWNER TO postgres;

--
-- Name: fn_insert_app_user(public.citext, text, text, text, date, text, text, text); Type: FUNCTION; Schema: public; Owner: santoshkushwaha
--

CREATE FUNCTION public.fn_insert_app_user(p_email public.citext, p_password_hash text, p_first_name text, p_last_name text, p_date_of_birth date, p_gender text, p_relationship text, p_zodiac_sign text) RETURNS uuid
    LANGUAGE plpgsql
    AS $$
DECLARE
    new_id UUID;
BEGIN
    INSERT INTO app_user (
        email, password_hash, first_name, last_name,
        date_of_birth, gender, relationship, zodiac_sign,
        created_at, updated_at
    )
    VALUES (
        p_email, p_password_hash, p_first_name, p_last_name,
        p_date_of_birth, p_gender, p_relationship, p_zodiac_sign,
        NOW(), NOW()
    )
    RETURNING id INTO new_id;

    RETURN new_id;
END;
$$;


ALTER FUNCTION public.fn_insert_app_user(p_email public.citext, p_password_hash text, p_first_name text, p_last_name text, p_date_of_birth date, p_gender text, p_relationship text, p_zodiac_sign text) OWNER TO santoshkushwaha;

--
-- Name: fn_insert_app_userlogin(text, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_insert_app_userlogin(p_email text, p_password_hash text) RETURNS uuid
    LANGUAGE plpgsql
    AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO app_userlogin (email, password_hash)  -- others use defaults
  VALUES (LOWER(p_email), p_password_hash)
  RETURNING id INTO v_id;

  RETURN v_id;

EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Email already exists' USING ERRCODE = '23505';
END;
$$;


ALTER FUNCTION public.fn_insert_app_userlogin(p_email text, p_password_hash text) OWNER TO postgres;

--
-- Name: fn_insert_app_userlogin(public.citext, text, uuid); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_insert_app_userlogin(p_email public.citext, p_password_hash text, p_user_id uuid DEFAULT NULL::uuid) RETURNS uuid
    LANGUAGE plpgsql
    AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO app_userlogin (user_id, email, password_hash)
  VALUES (p_user_id, p_email, p_password_hash)
  RETURNING id INTO v_id;

  RETURN v_id;

EXCEPTION
  WHEN unique_violation THEN
    -- bubble up with the same code so API can map to 409
    RAISE EXCEPTION 'Email already exists' USING ERRCODE = '23505';
END;
$$;


ALTER FUNCTION public.fn_insert_app_userlogin(p_email public.citext, p_password_hash text, p_user_id uuid) OWNER TO postgres;

--
-- Name: fn_insert_app_userlogin_plain(public.citext, text, uuid); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_insert_app_userlogin_plain(p_email public.citext, p_password text, p_user_id uuid DEFAULT NULL::uuid) RETURNS uuid
    LANGUAGE plpgsql
    AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO app_userlogin (user_id, email, password_hash)
  VALUES (p_user_id, p_email, crypt(p_password, gen_salt('bf', 10)))
  RETURNING id INTO v_id;

  RETURN v_id;

EXCEPTION
  WHEN unique_violation THEN
    -- propagate as 23505 so API returns 409
    RAISE EXCEPTION 'Email already exists' USING ERRCODE = '23505';
END;
$$;


ALTER FUNCTION public.fn_insert_app_userlogin_plain(p_email public.citext, p_password text, p_user_id uuid) OWNER TO postgres;

--
-- Name: fn_pick_provider(text, text, text, text, date); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_pick_provider(p_feature text, p_system text, p_period text, p_topic text, p_on_date date DEFAULT CURRENT_DATE) RETURNS text
    LANGUAGE sql
    AS $$
  -- We prefer the most specific rule, then highest priority, then newest.
  WITH candidates AS (
    SELECT
      provider_code,
      -- specificity score: match(1) vs null(0)
      (CASE WHEN system = p_system  THEN 1 ELSE 0 END +
       CASE WHEN period = p_period THEN 1 ELSE 0 END +
       CASE WHEN topic  = p_topic  THEN 1 ELSE 0 END) AS spec,
      priority,
      updated_at
    FROM public.provider_routing_rules
    WHERE feature = p_feature
      AND enabled = true
      AND (system IS NULL OR system = p_system)
      AND (period IS NULL OR period = p_period)
      AND (topic  IS NULL OR topic  = p_topic)
      AND (valid_from <= p_on_date)
      AND (valid_to   IS NULL OR valid_to >= p_on_date)
  )
  SELECT provider_code
  FROM candidates
  ORDER BY spec DESC, priority DESC, updated_at DESC
  LIMIT 1
$$;


ALTER FUNCTION public.fn_pick_provider(p_feature text, p_system text, p_period text, p_topic text, p_on_date date) OWNER TO postgres;

--
-- Name: fn_upsert_app_user(public.citext, text, text, text, date, text, text, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_upsert_app_user(p_email public.citext, p_password_hash text, p_first_name text, p_last_name text DEFAULT NULL::text, p_date_of_birth date DEFAULT NULL::date, p_gender text DEFAULT NULL::text, p_relationship text DEFAULT NULL::text, p_zodiac_sign text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql
    AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO app_user (
    email, password_hash, first_name, last_name,
    date_of_birth, gender, relationship, zodiac_sign
  )
  VALUES (
    p_email, p_password_hash, p_first_name, p_last_name,
    p_date_of_birth, p_gender, p_relationship, p_zodiac_sign
  )
  ON CONFLICT (email) DO UPDATE
    SET password_hash = EXCLUDED.password_hash,
        first_name    = EXCLUDED.first_name,
        last_name     = EXCLUDED.last_name,
        date_of_birth = EXCLUDED.date_of_birth,
        gender        = EXCLUDED.gender,
        relationship  = EXCLUDED.relationship,
        zodiac_sign   = EXCLUDED.zodiac_sign,
        updated_at    = NOW()
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;


ALTER FUNCTION public.fn_upsert_app_user(p_email public.citext, p_password_hash text, p_first_name text, p_last_name text, p_date_of_birth date, p_gender text, p_relationship text, p_zodiac_sign text) OWNER TO postgres;

--
-- Name: fn_upsert_app_user_info(public.citext, text, text, date, text, text, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_upsert_app_user_info(p_email public.citext, p_first_name text, p_last_name text, p_date_of_birth date, p_gender text, p_relationship text, p_zodiac_sign text) RETURNS uuid
    LANGUAGE plpgsql
    AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO app_user (
    email, first_name, last_name, date_of_birth, gender, relationship, zodiac_sign
  )
  VALUES (
    p_email, p_first_name, p_last_name, p_date_of_birth, p_gender, p_relationship, p_zodiac_sign
  )
  ON CONFLICT (email)
  DO UPDATE SET
    first_name    = EXCLUDED.first_name,
    last_name     = EXCLUDED.last_name,
    date_of_birth = EXCLUDED.date_of_birth,
    gender        = EXCLUDED.gender,
    relationship  = EXCLUDED.relationship,
    zodiac_sign   = EXCLUDED.zodiac_sign,
    updated_at    = NOW()
  RETURNING id INTO v_id;

  RETURN v_id;
END $$;


ALTER FUNCTION public.fn_upsert_app_user_info(p_email public.citext, p_first_name text, p_last_name text, p_date_of_birth date, p_gender text, p_relationship text, p_zodiac_sign text) OWNER TO postgres;

--
-- Name: fn_upsert_app_user_info(public.citext, text, text, timestamp without time zone, text, text, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_upsert_app_user_info(p_email public.citext, p_first_name text, p_last_name text, p_date_of_birth timestamp without time zone, p_gender text, p_relationship text, p_zodiac_sign text) RETURNS uuid
    LANGUAGE plpgsql
    AS $$
DECLARE
  v_id UUID;
BEGIN
  -- Try update first (by email)
  UPDATE app_user SET
      first_name   = COALESCE(p_first_name, first_name),
      last_name    = p_last_name,
      date_of_birth= p_date_of_birth,   -- <<<<<< keep TIMESTAMP, no ::date
      gender       = p_gender,
      relationship = p_relationship,
      zodiac_sign  = p_zodiac_sign,
      updated_at   = now()
  WHERE email = p_email
  RETURNING id INTO v_id;

  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;

  -- Insert if not exists
  INSERT INTO app_user(
    email, first_name, last_name, date_of_birth,
    gender, relationship, zodiac_sign
  ) VALUES (
    p_email, p_first_name, p_last_name, p_date_of_birth,
    p_gender, p_relationship, p_zodiac_sign
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;


ALTER FUNCTION public.fn_upsert_app_user_info(p_email public.citext, p_first_name text, p_last_name text, p_date_of_birth timestamp without time zone, p_gender text, p_relationship text, p_zodiac_sign text) OWNER TO postgres;

--
-- Name: fn_upsert_app_user_info(public.citext, text, text, timestamp without time zone, text, text, text, text, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_upsert_app_user_info(p_email public.citext, p_first_name text, p_last_name text, p_date_of_birth timestamp without time zone, p_gender text, p_relationship text, p_zodiac_sign text, p_country text, p_birth_place text) RETURNS uuid
    LANGUAGE plpgsql
    AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO app_user (
    email, first_name, last_name, date_of_birth, gender, relationship, zodiac_sign, country, birth_place
  )
  VALUES (
    p_email, p_first_name, p_last_name, p_date_of_birth, p_gender, p_relationship, p_zodiac_sign, p_country, p_birth_place
  )
  ON CONFLICT (email) DO UPDATE SET
    first_name   = EXCLUDED.first_name,
    last_name    = EXCLUDED.last_name,
    date_of_birth= EXCLUDED.date_of_birth,
    gender       = EXCLUDED.gender,
    relationship = EXCLUDED.relationship,
    zodiac_sign  = EXCLUDED.zodiac_sign,
    country      = EXCLUDED.country,
    birth_place  = EXCLUDED.birth_place,
    updated_at   = now()
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;


ALTER FUNCTION public.fn_upsert_app_user_info(p_email public.citext, p_first_name text, p_last_name text, p_date_of_birth timestamp without time zone, p_gender text, p_relationship text, p_zodiac_sign text, p_country text, p_birth_place text) OWNER TO postgres;

--
-- Name: fn_verify_login(public.citext, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.fn_verify_login(p_email public.citext, p_password text) RETURNS TABLE(id uuid, email public.citext, ok boolean)
    LANGUAGE plpgsql
    AS $$
DECLARE
  v_row app_userlogin%ROWTYPE;
BEGIN
  SELECT * INTO v_row
  FROM app_userlogin
  WHERE email = p_email;

  IF NOT FOUND THEN
    -- email not found
    RETURN QUERY SELECT NULL::uuid, p_email, FALSE;
    RETURN;
  END IF;

  -- Compare plaintext with stored bcrypt hash using pgcrypto's crypt()
  IF crypt(p_password, v_row.password_hash) = v_row.password_hash THEN
    -- success: update last_login, reset fail counter (do NOT lock)
    UPDATE app_userlogin
       SET last_login = now(),
           login_status = 'success',
           no_of_failed_login = 0,
           active = COALESCE(active, FALSE)  -- keep whatever your business rule says; not forcing lock
     WHERE id = v_row.id;

    RETURN QUERY SELECT v_row.id, v_row.email, TRUE;
  ELSE
    -- failed: bump fail counter but do NOT lock
    UPDATE app_userlogin
       SET no_of_failed_login = COALESCE(no_of_failed_login, 0) + 1,
           login_status = 'failed'
     WHERE id = v_row.id;

    RETURN QUERY SELECT NULL::uuid, v_row.email, FALSE;
  END IF;
END;
$$;


ALTER FUNCTION public.fn_verify_login(p_email public.citext, p_password text) OWNER TO postgres;

--
-- Name: forbid_generic_raw(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.forbid_generic_raw() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.profile_id IS NULL THEN
    RAISE EXCEPTION 'astro_raw_event is personal-only: profile_id must be provided';
  END IF;
  RETURN NEW;
END$$;


ALTER FUNCTION public.forbid_generic_raw() OWNER TO postgres;

--
-- Name: set_updated_at(); Type: FUNCTION; Schema: public; Owner: santoshkushwaha
--

CREATE FUNCTION public.set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END$$;


ALTER FUNCTION public.set_updated_at() OWNER TO santoshkushwaha;

--
-- Name: touch_updated_at(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.touch_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION public.touch_updated_at() OWNER TO postgres;

--
-- Name: zodiac_from_dob(date); Type: FUNCTION; Schema: public; Owner: santoshkushwaha
--

CREATE FUNCTION public.zodiac_from_dob(dob date) RETURNS text
    LANGUAGE plpgsql IMMUTABLE
    AS $$
DECLARE
  m INT := EXTRACT(MONTH FROM dob);
  d INT := EXTRACT(DAY   FROM dob);
  cutoffs INT[] := ARRAY[20,19,21,20,21,21,23,23,23,23,22,22];  -- month cutovers
  names   TEXT[] := ARRAY['Capricorn','Aquarius','Pisces','Aries','Taurus','Gemini',
                          'Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius'];
BEGIN
  IF dob IS NULL THEN
    RETURN NULL;
  END IF;
  IF d < cutoffs[m] THEN
    RETURN names[(m + 10) % 12 + 1];
  ELSE
    RETURN names[m % 12 + 1];
  END IF;
END$$;


ALTER FUNCTION public.zodiac_from_dob(dob date) OWNER TO santoshkushwaha;

--
-- PostgreSQL database dump complete
--

\unrestrict oknzAB8a20g1XJf14KHjrk66aOgwQS6VMVK8oAu6Lv6LnPrkNKSHr3QIYtSUyKE

