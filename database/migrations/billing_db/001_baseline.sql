--
-- PostgreSQL database dump
--

\restrict 7ECjJIFrWEwU4VBtUad7Qye1N18z4awLLUuHA0PrcNtSzyI1XdPXR6Fbe9Ep7To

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
-- Name: credit_notes; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.credit_notes (
    id text NOT NULL,
    invoice_id text NOT NULL,
    student_id text NOT NULL,
    student_name text NOT NULL,
    amount numeric(10,2) NOT NULL,
    reason text NOT NULL,
    issued_by text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.credit_notes OWNER TO "user";

--
-- Name: fee_structures; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.fee_structures (
    id integer NOT NULL,
    class_grade text NOT NULL,
    tuition_fee numeric(10,2) NOT NULL,
    transport_fee numeric(10,2) DEFAULT 0,
    exam_fee numeric(10,2) DEFAULT 0,
    lab_fee numeric(10,2) DEFAULT 0,
    total_fee numeric(10,2) NOT NULL
);


ALTER TABLE public.fee_structures OWNER TO "user";

--
-- Name: fee_structures_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.fee_structures_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.fee_structures_id_seq OWNER TO "user";

--
-- Name: fee_structures_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.fee_structures_id_seq OWNED BY public.fee_structures.id;


--
-- Name: invoices; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.invoices (
    id text NOT NULL,
    student_id text NOT NULL,
    student_name text NOT NULL,
    term text NOT NULL,
    amount numeric(10,2) NOT NULL,
    status text NOT NULL,
    paid_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    payment_mode text DEFAULT ''::text,
    payment_ref text DEFAULT ''::text,
    discount_amount numeric(10,2) DEFAULT 0,
    late_fee numeric(10,2) DEFAULT 0,
    concession_note text DEFAULT ''::text,
    CONSTRAINT invoices_status_check CHECK ((status = ANY (ARRAY['Paid'::text, 'Pending'::text, 'Overdue'::text, 'Cancelled'::text])))
);


ALTER TABLE public.invoices OWNER TO "user";

--
-- Name: fee_structures id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.fee_structures ALTER COLUMN id SET DEFAULT nextval('public.fee_structures_id_seq'::regclass);


--
-- Name: credit_notes credit_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.credit_notes
    ADD CONSTRAINT credit_notes_pkey PRIMARY KEY (id);


--
-- Name: fee_structures fee_structures_class_grade_key; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.fee_structures
    ADD CONSTRAINT fee_structures_class_grade_key UNIQUE (class_grade);


--
-- Name: fee_structures fee_structures_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.fee_structures
    ADD CONSTRAINT fee_structures_pkey PRIMARY KEY (id);


--
-- Name: invoices invoices_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_pkey PRIMARY KEY (id);


--
-- Name: idx_invoices_student; Type: INDEX; Schema: public; Owner: user
--

CREATE INDEX idx_invoices_student ON public.invoices USING btree (student_id);


--
-- PostgreSQL database dump complete
--

\unrestrict 7ECjJIFrWEwU4VBtUad7Qye1N18z4awLLUuHA0PrcNtSzyI1XdPXR6Fbe9Ep7To

