--
-- PostgreSQL database dump
--

\restrict Z7CaBG8Oq8PaKeo49T9hM0Xqj1I7dEqn8DhhJQGl1av48N6ppDwhmeaH3AkrWjx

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
-- Name: ai_audit_logs; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.ai_audit_logs (
    id integer NOT NULL,
    username text NOT NULL,
    role text NOT NULL,
    sanitized_prompt text NOT NULL,
    model text NOT NULL,
    reply text NOT NULL,
    risk_flag text DEFAULT 'None'::text,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.ai_audit_logs OWNER TO "user";

--
-- Name: ai_audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.ai_audit_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.ai_audit_logs_id_seq OWNER TO "user";

--
-- Name: ai_audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.ai_audit_logs_id_seq OWNED BY public.ai_audit_logs.id;


--
-- Name: ai_audit_logs id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.ai_audit_logs ALTER COLUMN id SET DEFAULT nextval('public.ai_audit_logs_id_seq'::regclass);


--
-- Name: ai_audit_logs ai_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.ai_audit_logs
    ADD CONSTRAINT ai_audit_logs_pkey PRIMARY KEY (id);


--
-- PostgreSQL database dump complete
--

\unrestrict Z7CaBG8Oq8PaKeo49T9hM0Xqj1I7dEqn8DhhJQGl1av48N6ppDwhmeaH3AkrWjx

