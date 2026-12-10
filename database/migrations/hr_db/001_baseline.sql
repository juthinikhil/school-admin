--
-- PostgreSQL database dump
--

\restrict ZlAm6VC21ArfdGceTdaiyg23dpwpZ1r9pQF3ZqDSLyp8NSlGhhvh5HJsScmo9Kv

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
-- Name: hr_audit_logs; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.hr_audit_logs (
    id integer NOT NULL,
    actor text NOT NULL,
    role text NOT NULL,
    action text NOT NULL,
    details text DEFAULT ''::text,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.hr_audit_logs OWNER TO "user";

--
-- Name: hr_audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.hr_audit_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.hr_audit_logs_id_seq OWNER TO "user";

--
-- Name: hr_audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.hr_audit_logs_id_seq OWNED BY public.hr_audit_logs.id;


--
-- Name: payroll_slips; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.payroll_slips (
    id text NOT NULL,
    staff_username text NOT NULL,
    staff_name text NOT NULL,
    staff_role text NOT NULL,
    month_label text NOT NULL,
    base_salary numeric(10,2) NOT NULL,
    allowances numeric(10,2) DEFAULT 0,
    deductions numeric(10,2) DEFAULT 0,
    net_pay numeric(10,2) NOT NULL,
    status text DEFAULT 'Pending'::text NOT NULL,
    payment_mode text DEFAULT ''::text,
    payment_ref text DEFAULT ''::text,
    paid_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT payroll_slips_status_check CHECK ((status = ANY (ARRAY['Pending'::text, 'Paid'::text])))
);


ALTER TABLE public.payroll_slips OWNER TO "user";

--
-- Name: salary_structures; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.salary_structures (
    id integer NOT NULL,
    role text NOT NULL,
    base_salary numeric(10,2) NOT NULL,
    hra numeric(10,2) DEFAULT 0,
    da numeric(10,2) DEFAULT 0,
    pf_deduction numeric(10,2) DEFAULT 0,
    net_salary numeric(10,2) NOT NULL
);


ALTER TABLE public.salary_structures OWNER TO "user";

--
-- Name: salary_structures_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.salary_structures_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.salary_structures_id_seq OWNER TO "user";

--
-- Name: salary_structures_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.salary_structures_id_seq OWNED BY public.salary_structures.id;


--
-- Name: school_expenses; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.school_expenses (
    id integer NOT NULL,
    category text NOT NULL,
    title text NOT NULL,
    vendor text DEFAULT ''::text,
    amount numeric(10,2) NOT NULL,
    expense_date text NOT NULL,
    status text DEFAULT 'Pending'::text NOT NULL,
    requested_by text DEFAULT ''::text,
    approved_by text DEFAULT ''::text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT school_expenses_status_check CHECK ((status = ANY (ARRAY['Pending'::text, 'Approved'::text, 'Paid'::text, 'Rejected'::text])))
);


ALTER TABLE public.school_expenses OWNER TO "user";

--
-- Name: school_expenses_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.school_expenses_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.school_expenses_id_seq OWNER TO "user";

--
-- Name: school_expenses_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.school_expenses_id_seq OWNED BY public.school_expenses.id;


--
-- Name: hr_audit_logs id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.hr_audit_logs ALTER COLUMN id SET DEFAULT nextval('public.hr_audit_logs_id_seq'::regclass);


--
-- Name: salary_structures id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.salary_structures ALTER COLUMN id SET DEFAULT nextval('public.salary_structures_id_seq'::regclass);


--
-- Name: school_expenses id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.school_expenses ALTER COLUMN id SET DEFAULT nextval('public.school_expenses_id_seq'::regclass);


--
-- Name: hr_audit_logs hr_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.hr_audit_logs
    ADD CONSTRAINT hr_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: payroll_slips payroll_slips_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.payroll_slips
    ADD CONSTRAINT payroll_slips_pkey PRIMARY KEY (id);


--
-- Name: salary_structures salary_structures_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.salary_structures
    ADD CONSTRAINT salary_structures_pkey PRIMARY KEY (id);


--
-- Name: salary_structures salary_structures_role_key; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.salary_structures
    ADD CONSTRAINT salary_structures_role_key UNIQUE (role);


--
-- Name: school_expenses school_expenses_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.school_expenses
    ADD CONSTRAINT school_expenses_pkey PRIMARY KEY (id);


--
-- Name: idx_payroll_month; Type: INDEX; Schema: public; Owner: user
--

CREATE INDEX idx_payroll_month ON public.payroll_slips USING btree (month_label);


--
-- Name: idx_payroll_user; Type: INDEX; Schema: public; Owner: user
--

CREATE INDEX idx_payroll_user ON public.payroll_slips USING btree (staff_username);


--
-- PostgreSQL database dump complete
--

\unrestrict ZlAm6VC21ArfdGceTdaiyg23dpwpZ1r9pQF3ZqDSLyp8NSlGhhvh5HJsScmo9Kv

