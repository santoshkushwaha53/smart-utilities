--
-- PostgreSQL database dump
--

\restrict 4UkHTZxEb3wE3chrOOFC1xc6qtNPNPCE2op82r9ipabK43nHHNt0EItDkDJWJN8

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
-- Name: auth_provider; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.auth_provider AS ENUM (
    'password',
    'facebook',
    'google'
);


ALTER TYPE public.auth_provider OWNER TO postgres;

--
-- Name: login_status; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.login_status AS ENUM (
    'never',
    'ok',
    'locked',
    'logged_in'
);


ALTER TYPE public.login_status OWNER TO postgres;

--
-- PostgreSQL database dump complete
--

\unrestrict 4UkHTZxEb3wE3chrOOFC1xc6qtNPNPCE2op82r9ipabK43nHHNt0EItDkDJWJN8

