--
-- PostgreSQL database dump
--

\restrict Qjmpxrt6Qsp7eDOOGtqUhyrwhzaatP7XlsBhdkR2cVOU0h35rzWRDjKprFIWfAB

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

--
-- Name: app_settings app_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.app_settings
    ADD CONSTRAINT app_settings_pkey PRIMARY KEY (namespace, key);


--
-- Name: app_user app_user_email_key; Type: CONSTRAINT; Schema: public; Owner: santoshkushwaha
--

ALTER TABLE ONLY public.app_user
    ADD CONSTRAINT app_user_email_key UNIQUE (email);


--
-- Name: app_user_identity app_user_identity_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.app_user_identity
    ADD CONSTRAINT app_user_identity_pkey PRIMARY KEY (id);


--
-- Name: app_user_identity app_user_identity_provider_provider_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.app_user_identity
    ADD CONSTRAINT app_user_identity_provider_provider_id_key UNIQUE (provider, provider_id);


--
-- Name: app_user app_user_pkey; Type: CONSTRAINT; Schema: public; Owner: santoshkushwaha
--

ALTER TABLE ONLY public.app_user
    ADD CONSTRAINT app_user_pkey PRIMARY KEY (id);


--
-- Name: app_userlogin app_userlogin_email_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.app_userlogin
    ADD CONSTRAINT app_userlogin_email_key UNIQUE (email);


--
-- Name: app_userlogin app_userlogin_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.app_userlogin
    ADD CONSTRAINT app_userlogin_pkey PRIMARY KEY (id);


--
-- Name: astro_prediction astro_prediction_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.astro_prediction
    ADD CONSTRAINT astro_prediction_pkey PRIMARY KEY (id);


--
-- Name: astro_prediction_user astro_prediction_user_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.astro_prediction_user
    ADD CONSTRAINT astro_prediction_user_pkey PRIMARY KEY (id);


--
-- Name: astro_raw_event astro_raw_event_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.astro_raw_event
    ADD CONSTRAINT astro_raw_event_pkey PRIMARY KEY (id);


--
-- Name: astro_raw_event astro_raw_event_request_hash_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.astro_raw_event
    ADD CONSTRAINT astro_raw_event_request_hash_key UNIQUE (request_hash);


--
-- Name: horoscope_generic horoscope_generic_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.horoscope_generic
    ADD CONSTRAINT horoscope_generic_pkey PRIMARY KEY (id);


--
-- Name: llm_prompt_template llm_prompt_template_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.llm_prompt_template
    ADD CONSTRAINT llm_prompt_template_pkey PRIMARY KEY (id);


--
-- Name: password_reset password_reset_pkey; Type: CONSTRAINT; Schema: public; Owner: santoshkushwaha
--

ALTER TABLE ONLY public.password_reset
    ADD CONSTRAINT password_reset_pkey PRIMARY KEY (id);


--
-- Name: password_reset password_reset_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: santoshkushwaha
--

ALTER TABLE ONLY public.password_reset
    ADD CONSTRAINT password_reset_token_hash_key UNIQUE (token_hash);


--
-- Name: provider_routing_rules provider_routing_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.provider_routing_rules
    ADD CONSTRAINT provider_routing_rules_pkey PRIMARY KEY (id);


--
-- Name: providers providers_code_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.providers
    ADD CONSTRAINT providers_code_key UNIQUE (code);


--
-- Name: providers providers_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.providers
    ADD CONSTRAINT providers_pkey PRIMARY KEY (id);


--
-- Name: user_session user_session_pkey; Type: CONSTRAINT; Schema: public; Owner: santoshkushwaha
--

ALTER TABLE ONLY public.user_session
    ADD CONSTRAINT user_session_pkey PRIMARY KEY (id);


--
-- Name: user_session user_session_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: santoshkushwaha
--

ALTER TABLE ONLY public.user_session
    ADD CONSTRAINT user_session_token_hash_key UNIQUE (token_hash);


--
-- Name: zodiac_sign zodiac_sign_code_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.zodiac_sign
    ADD CONSTRAINT zodiac_sign_code_key UNIQUE (code);


--
-- Name: zodiac_sign zodiac_sign_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.zodiac_sign
    ADD CONSTRAINT zodiac_sign_pkey PRIMARY KEY (id);


--
-- Name: app_user_identity app_user_identity_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.app_user_identity
    ADD CONSTRAINT app_user_identity_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_userlogin(id) ON DELETE CASCADE;


--
-- Name: astro_prediction_user astro_prediction_user_raw_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.astro_prediction_user
    ADD CONSTRAINT astro_prediction_user_raw_event_id_fkey FOREIGN KEY (raw_event_id) REFERENCES public.astro_raw_event(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: astro_raw_event astro_raw_event_sign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.astro_raw_event
    ADD CONSTRAINT astro_raw_event_sign_id_fkey FOREIGN KEY (sign_id) REFERENCES public.zodiac_sign(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: provider_routing_rules fk_routing_provider; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.provider_routing_rules
    ADD CONSTRAINT fk_routing_provider FOREIGN KEY (provider_code) REFERENCES public.providers(code) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: horoscope_generic horoscope_generic_sign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.horoscope_generic
    ADD CONSTRAINT horoscope_generic_sign_id_fkey FOREIGN KEY (sign_id) REFERENCES public.zodiac_sign(id);


--
-- Name: password_reset password_reset_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: santoshkushwaha
--

ALTER TABLE ONLY public.password_reset
    ADD CONSTRAINT password_reset_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_user(id) ON DELETE CASCADE;


--
-- Name: user_session user_session_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: santoshkushwaha
--

ALTER TABLE ONLY public.user_session
    ADD CONSTRAINT user_session_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_user(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict Qjmpxrt6Qsp7eDOOGtqUhyrwhzaatP7XlsBhdkR2cVOU0h35rzWRDjKprFIWfAB

