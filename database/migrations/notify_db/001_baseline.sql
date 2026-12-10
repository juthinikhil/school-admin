--
-- PostgreSQL database dump
--

\restrict VQxARSAcm1SgqAMcnUjUF9GEiq1LrFLybrvRYneRX6bi1sXOKjShLeGloaPFzS8

-- Dumped from database version 16.15
-- Dumped by pg_dump version 16.15

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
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
-- Name: alert_automation_rules; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.alert_automation_rules (
    rule_key text NOT NULL,
    label text NOT NULL,
    description text DEFAULT ''::text,
    enabled boolean DEFAULT true,
    schedule_time text DEFAULT '09:45'::text,
    channels jsonb DEFAULT '["in_app", "whatsapp", "sms"]'::jsonb NOT NULL,
    last_run_at timestamp with time zone,
    updated_by text DEFAULT 'system'::text,
    updated_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.alert_automation_rules OWNER TO "user";

--
-- Name: channel_settings; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.channel_settings (
    channel text NOT NULL,
    enabled boolean DEFAULT true,
    provider text NOT NULL,
    config_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_by text DEFAULT 'system'::text,
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT channel_settings_channel_check CHECK ((channel = ANY (ARRAY['email'::text, 'whatsapp'::text, 'sms'::text])))
);


ALTER TABLE public.channel_settings OWNER TO "user";

--
-- Name: notification_deliveries; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.notification_deliveries (
    id integer NOT NULL,
    notification_id integer,
    channel text NOT NULL,
    recipient text NOT NULL,
    recipient_name text DEFAULT ''::text,
    status text NOT NULL,
    provider text DEFAULT ''::text,
    provider_ref text DEFAULT ''::text,
    error_message text DEFAULT ''::text,
    payload_preview text DEFAULT ''::text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT notification_deliveries_channel_check CHECK ((channel = ANY (ARRAY['email'::text, 'whatsapp'::text, 'sms'::text]))),
    CONSTRAINT notification_deliveries_status_check CHECK ((status = ANY (ARRAY['sent'::text, 'sandbox'::text, 'failed'::text, 'skipped'::text])))
);


ALTER TABLE public.notification_deliveries OWNER TO "user";

--
-- Name: notification_deliveries_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.notification_deliveries_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notification_deliveries_id_seq OWNER TO "user";

--
-- Name: notification_deliveries_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.notification_deliveries_id_seq OWNED BY public.notification_deliveries.id;


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.notifications (
    id integer NOT NULL,
    title text NOT NULL,
    message text NOT NULL,
    category text DEFAULT 'General'::text,
    severity text DEFAULT 'info'::text NOT NULL,
    target_role text DEFAULT 'All'::text,
    target_username text DEFAULT ''::text,
    link_href text DEFAULT '/overview'::text,
    is_read boolean DEFAULT false,
    created_by text DEFAULT 'system'::text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT notifications_severity_check CHECK ((severity = ANY (ARRAY['info'::text, 'good'::text, 'warn'::text, 'bad'::text])))
);


ALTER TABLE public.notifications OWNER TO "user";

--
-- Name: notifications_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.notifications_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notifications_id_seq OWNER TO "user";

--
-- Name: notifications_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.notifications_id_seq OWNED BY public.notifications.id;


--
-- Name: notification_deliveries id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.notification_deliveries ALTER COLUMN id SET DEFAULT nextval('public.notification_deliveries_id_seq'::regclass);


--
-- Name: notifications id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.notifications ALTER COLUMN id SET DEFAULT nextval('public.notifications_id_seq'::regclass);


--
-- Name: alert_automation_rules alert_automation_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.alert_automation_rules
    ADD CONSTRAINT alert_automation_rules_pkey PRIMARY KEY (rule_key);


--
-- Name: channel_settings channel_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.channel_settings
    ADD CONSTRAINT channel_settings_pkey PRIMARY KEY (channel);


--
-- Name: notification_deliveries notification_deliveries_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.notification_deliveries
    ADD CONSTRAINT notification_deliveries_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: idx_deliveries_created; Type: INDEX; Schema: public; Owner: user
--

CREATE INDEX idx_deliveries_created ON public.notification_deliveries USING btree (created_at DESC);


--
-- Name: idx_notify_target; Type: INDEX; Schema: public; Owner: user
--

CREATE INDEX idx_notify_target ON public.notifications USING btree (target_role, is_read);


--
-- Name: notification_deliveries notification_deliveries_notification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.notification_deliveries
    ADD CONSTRAINT notification_deliveries_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES public.notifications(id) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--

\unrestrict VQxARSAcm1SgqAMcnUjUF9GEiq1LrFLybrvRYneRX6bi1sXOKjShLeGloaPFzS8

