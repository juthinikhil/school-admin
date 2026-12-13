--
-- PostgreSQL database dump
--

\restrict mdJEHv6ZtnXneOah3deT2lh0C9sER3ckIk85Qwe8Lj9UNscGWDt9fOCnAuEn2Me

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
-- Name: admission_assessments; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.admission_assessments (
    id integer NOT NULL,
    enquiry_id integer NOT NULL,
    evaluator text NOT NULL,
    test_score numeric(5,2) NOT NULL,
    readiness_rating text DEFAULT 'Recommended'::text,
    remarks text DEFAULT ''::text,
    evaluated_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.admission_assessments OWNER TO "user";

--
-- Name: admission_assessments_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.admission_assessments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.admission_assessments_id_seq OWNER TO "user";

--
-- Name: admission_assessments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.admission_assessments_id_seq OWNED BY public.admission_assessments.id;


--
-- Name: admission_enquiries; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.admission_enquiries (
    id integer NOT NULL,
    application_no text NOT NULL,
    student_name text NOT NULL,
    target_grade text NOT NULL,
    guardian_name text NOT NULL,
    guardian_phone text NOT NULL,
    guardian_email text DEFAULT ''::text,
    previous_school text DEFAULT ''::text,
    stage text DEFAULT 'Enquiry'::text NOT NULL,
    concession_pct numeric(5,2) DEFAULT 0,
    assigned_student_id text DEFAULT ''::text,
    notes text DEFAULT ''::text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT admission_enquiries_stage_check CHECK ((stage = ANY (ARRAY['Enquiry'::text, 'Document Check'::text, 'Assessment'::text, 'Offered'::text, 'Enrolled'::text, 'Waitlisted'::text, 'Declined'::text])))
);


ALTER TABLE public.admission_enquiries OWNER TO "user";

--
-- Name: admission_enquiries_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.admission_enquiries_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.admission_enquiries_id_seq OWNER TO "user";

--
-- Name: admission_enquiries_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.admission_enquiries_id_seq OWNED BY public.admission_enquiries.id;


--
-- Name: admissions_audit_logs; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.admissions_audit_logs (
    id integer NOT NULL,
    actor text NOT NULL,
    action text NOT NULL,
    details text DEFAULT ''::text,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.admissions_audit_logs OWNER TO "user";

--
-- Name: admissions_audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.admissions_audit_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.admissions_audit_logs_id_seq OWNER TO "user";

--
-- Name: admissions_audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.admissions_audit_logs_id_seq OWNED BY public.admissions_audit_logs.id;


--
-- Name: admission_assessments id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.admission_assessments ALTER COLUMN id SET DEFAULT nextval('public.admission_assessments_id_seq'::regclass);


--
-- Name: admission_enquiries id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.admission_enquiries ALTER COLUMN id SET DEFAULT nextval('public.admission_enquiries_id_seq'::regclass);


--
-- Name: admissions_audit_logs id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.admissions_audit_logs ALTER COLUMN id SET DEFAULT nextval('public.admissions_audit_logs_id_seq'::regclass);


--
-- Name: admission_assessments admission_assessments_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.admission_assessments
    ADD CONSTRAINT admission_assessments_pkey PRIMARY KEY (id);


--
-- Name: admission_enquiries admission_enquiries_application_no_key; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.admission_enquiries
    ADD CONSTRAINT admission_enquiries_application_no_key UNIQUE (application_no);


--
-- Name: admission_enquiries admission_enquiries_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.admission_enquiries
    ADD CONSTRAINT admission_enquiries_pkey PRIMARY KEY (id);


--
-- Name: admissions_audit_logs admissions_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.admissions_audit_logs
    ADD CONSTRAINT admissions_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: idx_adm_stage; Type: INDEX; Schema: public; Owner: user
--

CREATE INDEX idx_adm_stage ON public.admission_enquiries USING btree (stage);


--
-- Name: admission_assessments admission_assessments_enquiry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.admission_assessments
    ADD CONSTRAINT admission_assessments_enquiry_id_fkey FOREIGN KEY (enquiry_id) REFERENCES public.admission_enquiries(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict mdJEHv6ZtnXneOah3deT2lh0C9sER3ckIk85Qwe8Lj9UNscGWDt9fOCnAuEn2Me

