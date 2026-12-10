--
-- PostgreSQL database dump
--

\restrict qkMtcjABqMbkMSjq3jhPrLw4uEWIrl7GAtiukB7rlUgg3JI9Hg4MmYw9fHOJI7t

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
-- Name: auth_audit_logs; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.auth_audit_logs (
    id integer NOT NULL,
    username text NOT NULL,
    role text NOT NULL,
    action text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.auth_audit_logs OWNER TO "user";

--
-- Name: auth_audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.auth_audit_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.auth_audit_logs_id_seq OWNER TO "user";

--
-- Name: auth_audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.auth_audit_logs_id_seq OWNED BY public.auth_audit_logs.id;


--
-- Name: otp_challenges; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.otp_challenges (
    id integer NOT NULL,
    username text NOT NULL,
    phone text NOT NULL,
    code text NOT NULL,
    verified boolean DEFAULT false,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.otp_challenges OWNER TO "user";

--
-- Name: otp_challenges_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.otp_challenges_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.otp_challenges_id_seq OWNER TO "user";

--
-- Name: otp_challenges_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.otp_challenges_id_seq OWNED BY public.otp_challenges.id;


--
-- Name: parent_student_links; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.parent_student_links (
    id integer NOT NULL,
    parent_username text NOT NULL,
    student_id text NOT NULL,
    relation text DEFAULT 'Parent'::text
);


ALTER TABLE public.parent_student_links OWNER TO "user";

--
-- Name: parent_student_links_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.parent_student_links_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.parent_student_links_id_seq OWNER TO "user";

--
-- Name: parent_student_links_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.parent_student_links_id_seq OWNED BY public.parent_student_links.id;


--
-- Name: tenants; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.tenants (
    id text NOT NULL,
    school_name text NOT NULL,
    board text DEFAULT 'Telangana SSC / CBSE'::text,
    udise_code text DEFAULT '36090100101'::text,
    city text DEFAULT 'Hanamkonda'::text,
    state text DEFAULT 'Telangana'::text,
    phone text DEFAULT '+91-870-2450100'::text,
    fee_prefix text DEFAULT 'RCPT'::text,
    academic_year text DEFAULT '2026-27'::text,
    accent_color text DEFAULT '#1e3a8a'::text,
    setup_completed boolean DEFAULT false,
    active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.tenants OWNER TO "user";

--
-- Name: users; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.users (
    id integer NOT NULL,
    username text NOT NULL,
    password_hash text NOT NULL,
    full_name text NOT NULL,
    role text NOT NULL,
    email text,
    grade text,
    linked_student_id text,
    created_at timestamp with time zone DEFAULT now(),
    admission_no text,
    section text,
    blood_group text,
    guardian_phone text,
    medical_notes text,
    qualification text,
    homeroom_class text,
    weekly_hours integer DEFAULT 18,
    office_hours text,
    campus_id text DEFAULT 'main-campus'::text,
    tenant_id text DEFAULT 'TS-WARANGAL-01'::text,
    CONSTRAINT users_role_check CHECK ((role = ANY (ARRAY['Principal'::text, 'Teacher'::text, 'Parent'::text, 'Student'::text, 'Accountant'::text, 'Staff'::text])))
);


ALTER TABLE public.users OWNER TO "user";

--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.users_id_seq OWNER TO "user";

--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: auth_audit_logs id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.auth_audit_logs ALTER COLUMN id SET DEFAULT nextval('public.auth_audit_logs_id_seq'::regclass);


--
-- Name: otp_challenges id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.otp_challenges ALTER COLUMN id SET DEFAULT nextval('public.otp_challenges_id_seq'::regclass);


--
-- Name: parent_student_links id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.parent_student_links ALTER COLUMN id SET DEFAULT nextval('public.parent_student_links_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: auth_audit_logs auth_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.auth_audit_logs
    ADD CONSTRAINT auth_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: otp_challenges otp_challenges_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.otp_challenges
    ADD CONSTRAINT otp_challenges_pkey PRIMARY KEY (id);


--
-- Name: parent_student_links parent_student_links_parent_username_student_id_key; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.parent_student_links
    ADD CONSTRAINT parent_student_links_parent_username_student_id_key UNIQUE (parent_username, student_id);


--
-- Name: parent_student_links parent_student_links_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.parent_student_links
    ADD CONSTRAINT parent_student_links_pkey PRIMARY KEY (id);


--
-- Name: tenants tenants_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_pkey PRIMARY KEY (id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: users users_username_key; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_username_key UNIQUE (username);


--
-- Name: idx_parent_links; Type: INDEX; Schema: public; Owner: user
--

CREATE INDEX idx_parent_links ON public.parent_student_links USING btree (parent_username);


--
-- Name: idx_users_linked_student; Type: INDEX; Schema: public; Owner: user
--

CREATE INDEX idx_users_linked_student ON public.users USING btree (linked_student_id);


--
-- Name: idx_users_role; Type: INDEX; Schema: public; Owner: user
--

CREATE INDEX idx_users_role ON public.users USING btree (role);


--
-- PostgreSQL database dump complete
--

\unrestrict qkMtcjABqMbkMSjq3jhPrLw4uEWIrl7GAtiukB7rlUgg3JI9Hg4MmYw9fHOJI7t

