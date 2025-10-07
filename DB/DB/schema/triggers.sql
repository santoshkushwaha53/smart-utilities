--
-- PostgreSQL database dump
--

\restrict lYs19KeVidZ3WXWsJykUTvgb7jPhuF884rcP06Mu8AIeDvVSWGsPZN3acTqUyDL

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
-- Name: app_user app_user_set_updated_at; Type: TRIGGER; Schema: public; Owner: santoshkushwaha
--

CREATE TRIGGER app_user_set_updated_at BEFORE UPDATE ON public.app_user FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: astro_prediction_user trg_astro_prediction_user_touch_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_astro_prediction_user_touch_updated_at BEFORE UPDATE ON public.astro_prediction_user FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();


--
-- Name: astro_raw_event trg_enforce_raw_event_mode; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_enforce_raw_event_mode BEFORE INSERT ON public.astro_raw_event FOR EACH ROW EXECUTE FUNCTION public.enforce_raw_event_mode();

ALTER TABLE public.astro_raw_event DISABLE TRIGGER trg_enforce_raw_event_mode;


--
-- Name: horoscope_generic trg_horoscope_generic_touch_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_horoscope_generic_touch_updated_at BEFORE UPDATE ON public.horoscope_generic FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();


--
-- Name: astro_raw_event trg_raw_event_touch_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_raw_event_touch_updated_at BEFORE UPDATE ON public.astro_raw_event FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();


--
-- PostgreSQL database dump complete
--

\unrestrict lYs19KeVidZ3WXWsJykUTvgb7jPhuF884rcP06Mu8AIeDvVSWGsPZN3acTqUyDL

