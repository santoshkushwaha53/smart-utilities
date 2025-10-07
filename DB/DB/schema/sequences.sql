--
-- PostgreSQL database dump
--

\restrict TlGOBMyEvVLFStWcPVjw3pOdq5GpAFgHdOeXCoHwuDvjt8NMBOPc7iU81YC2ynz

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
-- Name: app_user_identity_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.app_user_identity_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.app_user_identity_id_seq OWNER TO postgres;

--
-- Name: app_user_identity_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.app_user_identity_id_seq OWNED BY public.app_user_identity.id;


--
-- PostgreSQL database dump complete
--

\unrestrict TlGOBMyEvVLFStWcPVjw3pOdq5GpAFgHdOeXCoHwuDvjt8NMBOPc7iU81YC2ynz

