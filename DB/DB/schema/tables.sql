--
-- PostgreSQL database dump
--

\restrict Wy0oxyDfHCcn2xzSGYTNMjOjsPX5NgCvMzd160ghKApJy8xVUhAjKx0bZNmYYl0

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

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: app_settings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.app_settings (
    namespace text DEFAULT 'global'::text NOT NULL,
    key text NOT NULL,
    value text NOT NULL,
    value_json jsonb,
    type text DEFAULT 'string'::text NOT NULL,
    description text,
    updated_by text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.app_settings OWNER TO postgres;

--
-- Name: app_user; Type: TABLE; Schema: public; Owner: santoshkushwaha
--

CREATE TABLE public.app_user (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email public.citext NOT NULL,
    first_name text NOT NULL,
    last_name text,
    date_of_birth timestamp without time zone,
    gender text,
    relationship text,
    zodiac_sign text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    last_login_at timestamp with time zone,
    country text,
    birth_place text,
    CONSTRAINT app_user_gender_check CHECK (((gender = ANY (ARRAY['male'::text, 'female'::text, 'non-binary'::text, 'other'::text])) OR (gender IS NULL))),
    CONSTRAINT app_user_relationship_check CHECK (((relationship = ANY (ARRAY['single'::text, 'married'::text, 'engaged'::text, 'soulmate'::text, 'difficult'::text])) OR (relationship IS NULL)))
);


ALTER TABLE public.app_user OWNER TO santoshkushwaha;

--
-- Name: app_user_identity; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.app_user_identity (
    id bigint NOT NULL,
    user_id uuid NOT NULL,
    provider public.auth_provider NOT NULL,
    provider_id text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.app_user_identity OWNER TO postgres;

--
-- Name: app_userlogin; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.app_userlogin (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    email public.citext NOT NULL,
    password_hash text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    active boolean DEFAULT true NOT NULL,
    login_status public.login_status DEFAULT 'never'::public.login_status NOT NULL,
    last_login timestamp with time zone,
    failed_logins integer DEFAULT 0 NOT NULL,
    enable_bio_authentication boolean DEFAULT false NOT NULL,
    no_of_failed_login integer DEFAULT 0 NOT NULL,
    name text,
    picture text
);


ALTER TABLE public.app_userlogin OWNER TO postgres;

--
-- Name: astro_prediction; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.astro_prediction (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    raw_event_id uuid,
    period text,
    audience_scope text NOT NULL,
    lang text DEFAULT 'en'::text,
    tone text,
    model_provider text,
    model_name text,
    text text NOT NULL,
    prompt_tokens integer,
    completion_tokens integer,
    cost_usd numeric,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    topic text DEFAULT 'general'::text,
    period_start date,
    period_end date,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    horoscope_generic_id uuid,
    sign_id smallint,
    system text,
    raw_snapshot jsonb
);


ALTER TABLE public.astro_prediction OWNER TO postgres;

--
-- Name: astro_prediction_user; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.astro_prediction_user (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid,
    raw_event_id uuid,
    period text NOT NULL,
    period_start date,
    period_end date,
    topic text NOT NULL,
    audience_scope text DEFAULT 'personal'::text NOT NULL,
    system text NOT NULL,
    lang text DEFAULT 'en'::text NOT NULL,
    tone text,
    model_provider text,
    model_name text,
    text text NOT NULL,
    prompt_tokens integer,
    completion_tokens integer,
    cost_usd numeric(10,4),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT astro_prediction_user_system_check CHECK ((system = ANY (ARRAY['vedic'::text, 'western'::text])))
);


ALTER TABLE public.astro_prediction_user OWNER TO postgres;

--
-- Name: astro_raw_event; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.astro_raw_event (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sign_id smallint,
    profile_id uuid,
    system text NOT NULL,
    calc_type text NOT NULL,
    context_ts timestamp with time zone NOT NULL,
    endpoint text NOT NULL,
    request_params jsonb DEFAULT '{}'::jsonb NOT NULL,
    response_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    credits_used integer,
    lang text DEFAULT 'en'::text NOT NULL,
    request_hash text NOT NULL,
    provider text,
    status text,
    http_status integer,
    duration_ms integer,
    error_text text,
    source_plan text,
    cache_hit boolean,
    lat numeric,
    lon numeric,
    tz text,
    ayanamsa integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT astro_raw_event_system_check CHECK ((system = ANY (ARRAY['western'::text, 'vedic'::text])))
);


ALTER TABLE public.astro_raw_event OWNER TO postgres;

--
-- Name: astro_raw_event_backup; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.astro_raw_event_backup (
    id uuid,
    profile_id uuid,
    system text,
    calc_type text,
    context_ts timestamp with time zone,
    endpoint text,
    request_params jsonb,
    response_json jsonb,
    credits_used integer,
    lang text,
    request_hash text,
    created_at timestamp with time zone,
    sign_id smallint,
    provider text,
    status text,
    http_status integer,
    duration_ms integer,
    error_text text,
    source_plan text,
    cache_hit boolean,
    lat numeric(9,6),
    lon numeric(9,6),
    tz text,
    ayanamsa text,
    updated_at timestamp with time zone
);


ALTER TABLE public.astro_raw_event_backup OWNER TO postgres;

--
-- Name: horoscope_generic; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.horoscope_generic (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sign_id smallint NOT NULL,
    system text NOT NULL,
    period text NOT NULL,
    valid_from date NOT NULL,
    valid_to date,
    lang text DEFAULT 'en'::text,
    provider text,
    model_name text,
    text text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    topic text DEFAULT 'general'::text,
    period_start date,
    period_end date,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    is_ai_predicted character(1) DEFAULT 'N'::bpchar NOT NULL,
    CONSTRAINT horoscope_generic_system_check CHECK ((system = ANY (ARRAY['western'::text, 'vedic'::text])))
);


ALTER TABLE public.horoscope_generic OWNER TO postgres;

--
-- Name: llm_prompt_template; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.llm_prompt_template (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    purpose text NOT NULL,
    period text NOT NULL,
    lang text DEFAULT 'en'::text NOT NULL,
    tone text DEFAULT 'concise'::text NOT NULL,
    template text NOT NULL,
    is_system boolean DEFAULT false NOT NULL,
    version text DEFAULT 'v1'::text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.llm_prompt_template OWNER TO postgres;

--
-- Name: password_reset; Type: TABLE; Schema: public; Owner: santoshkushwaha
--

CREATE TABLE public.password_reset (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    token_hash text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone
);


ALTER TABLE public.password_reset OWNER TO santoshkushwaha;

--
-- Name: provider_routing_rules; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.provider_routing_rules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    feature text NOT NULL,
    system text,
    period text,
    topic text,
    provider_code text NOT NULL,
    priority integer DEFAULT 100 NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    valid_from date DEFAULT CURRENT_DATE NOT NULL,
    valid_to date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.provider_routing_rules OWNER TO postgres;

--
-- Name: providers; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.providers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    base_url text,
    auth_json jsonb,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.providers OWNER TO postgres;

--
-- Name: user_session; Type: TABLE; Schema: public; Owner: santoshkushwaha
--

CREATE TABLE public.user_session (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    token_hash text NOT NULL,
    user_agent text,
    ip inet,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL
);


ALTER TABLE public.user_session OWNER TO santoshkushwaha;

--
-- Name: zodiac_sign; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.zodiac_sign (
    id smallint NOT NULL,
    code text NOT NULL,
    name text NOT NULL
);


ALTER TABLE public.zodiac_sign OWNER TO postgres;

--
-- PostgreSQL database dump complete
--

\unrestrict Wy0oxyDfHCcn2xzSGYTNMjOjsPX5NgCvMzd160ghKApJy8xVUhAjKx0bZNmYYl0

