--
-- PostgreSQL database dump
--

\restrict I9jc6Mjz2BiOyacwKMebiWnGrxzN0FO59drAJxLmOfrXatE727dsFauiycLpImp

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
-- Name: horoscope_generic_sign_unique; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX horoscope_generic_sign_unique ON public.horoscope_generic USING btree (sign_id, system, period, topic, valid_from, lang);


--
-- Name: idx_app_settings_ns_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_app_settings_ns_key ON public.app_settings USING btree (namespace, key);


--
-- Name: idx_app_settings_updated_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_app_settings_updated_at ON public.app_settings USING btree (updated_at);


--
-- Name: idx_app_user_created_at; Type: INDEX; Schema: public; Owner: santoshkushwaha
--

CREATE INDEX idx_app_user_created_at ON public.app_user USING btree (created_at DESC);


--
-- Name: idx_password_reset_expires; Type: INDEX; Schema: public; Owner: santoshkushwaha
--

CREATE INDEX idx_password_reset_expires ON public.password_reset USING btree (expires_at);


--
-- Name: idx_password_reset_user; Type: INDEX; Schema: public; Owner: santoshkushwaha
--

CREATE INDEX idx_password_reset_user ON public.password_reset USING btree (user_id);


--
-- Name: idx_user_session_expires; Type: INDEX; Schema: public; Owner: santoshkushwaha
--

CREATE INDEX idx_user_session_expires ON public.user_session USING btree (expires_at);


--
-- Name: idx_user_session_user; Type: INDEX; Schema: public; Owner: santoshkushwaha
--

CREATE INDEX idx_user_session_user ON public.user_session USING btree (user_id);


--
-- Name: ix_app_user_identity_user; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_app_user_identity_user ON public.app_user_identity USING btree (user_id);


--
-- Name: ix_apu_profile_period; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_apu_profile_period ON public.astro_prediction_user USING btree (profile_id, period, topic, lang);


--
-- Name: ix_hg_sign_period; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_hg_sign_period ON public.horoscope_generic USING btree (sign_id, system, period, topic, lang, valid_from);


--
-- Name: ix_hg_sign_period_topic; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_hg_sign_period_topic ON public.horoscope_generic USING btree (sign_id, system, period, topic, valid_from);


--
-- Name: ix_raw_event_calc_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_raw_event_calc_type ON public.astro_raw_event USING btree (calc_type);


--
-- Name: ix_raw_event_sign_system_ts; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_raw_event_sign_system_ts ON public.astro_raw_event USING btree (sign_id, system, context_ts);


--
-- Name: ix_routing_feature; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_routing_feature ON public.provider_routing_rules USING btree (feature);


--
-- Name: ix_routing_specificity; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_routing_specificity ON public.provider_routing_rules USING btree (feature, system, period, topic, enabled, valid_from, valid_to, priority);


--
-- Name: ix_user_identity_user; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_user_identity_user ON public.app_user_identity USING btree (user_id);


--
-- Name: uq_app_userlogin_email; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_app_userlogin_email ON public.app_userlogin USING btree (email);


--
-- Name: ux_hg_uni; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ux_hg_uni ON public.horoscope_generic USING btree (sign_id, system, period, topic, valid_from, lang);


--
-- Name: ux_horoscope_generic_uni; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ux_horoscope_generic_uni ON public.horoscope_generic USING btree (sign_id, system, period, topic, valid_from, lang);


--
-- Name: ux_prompt_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ux_prompt_key ON public.llm_prompt_template USING btree (purpose, period, lang, tone, is_system) WHERE is_active;


--
-- PostgreSQL database dump complete
--

\unrestrict I9jc6Mjz2BiOyacwKMebiWnGrxzN0FO59drAJxLmOfrXatE727dsFauiycLpImp

