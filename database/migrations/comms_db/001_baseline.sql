--
-- PostgreSQL database dump
--

\restrict bEUATbtfqZzHOeIpT6SYmNCZaUs7ISbvquDVSVT5fK6bgd3eMjrs511tNUtAPdl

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
-- Name: campus_documents; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.campus_documents (
    id integer NOT NULL,
    title text NOT NULL,
    category text DEFAULT 'Admission Doc'::text NOT NULL,
    student_id text DEFAULT ''::text,
    file_name text NOT NULL,
    mime_type text DEFAULT 'application/octet-stream'::text NOT NULL,
    size_bytes integer DEFAULT 0 NOT NULL,
    content_base64 text NOT NULL,
    uploaded_by text DEFAULT 'system'::text,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.campus_documents OWNER TO "user";

--
-- Name: campus_documents_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.campus_documents_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.campus_documents_id_seq OWNER TO "user";

--
-- Name: campus_documents_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.campus_documents_id_seq OWNED BY public.campus_documents.id;


--
-- Name: escalations; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.escalations (
    id integer NOT NULL,
    parent_username text NOT NULL,
    parent_name text NOT NULL,
    student_id text NOT NULL,
    category text NOT NULL,
    subject text NOT NULL,
    description text NOT NULL,
    status text DEFAULT 'Open'::text NOT NULL,
    principal_reply text DEFAULT ''::text,
    resolved_by text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT escalations_category_check CHECK ((category = ANY (ARRAY['Academics'::text, 'Conduct'::text, 'Fees'::text, 'Transport'::text, 'Safety'::text]))),
    CONSTRAINT escalations_status_check CHECK ((status = ANY (ARRAY['Open'::text, 'Under Review'::text, 'Resolved'::text])))
);


ALTER TABLE public.escalations OWNER TO "user";

--
-- Name: escalations_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.escalations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.escalations_id_seq OWNER TO "user";

--
-- Name: escalations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.escalations_id_seq OWNED BY public.escalations.id;


--
-- Name: library_books; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.library_books (
    id integer NOT NULL,
    book_code text NOT NULL,
    title text NOT NULL,
    author text NOT NULL,
    status text DEFAULT 'Available'::text NOT NULL,
    issued_to_student_id text,
    issued_to_name text,
    due_date text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT library_books_status_check CHECK ((status = ANY (ARRAY['Available'::text, 'Issued'::text])))
);


ALTER TABLE public.library_books OWNER TO "user";

--
-- Name: library_books_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.library_books_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.library_books_id_seq OWNER TO "user";

--
-- Name: library_books_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.library_books_id_seq OWNED BY public.library_books.id;


--
-- Name: messages; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.messages (
    id integer NOT NULL,
    sender_username text NOT NULL,
    sender_name text NOT NULL,
    sender_role text NOT NULL,
    recipient_role text NOT NULL,
    recipient_username text DEFAULT 'all'::text,
    subject text NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.messages OWNER TO "user";

--
-- Name: messages_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.messages_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.messages_id_seq OWNER TO "user";

--
-- Name: messages_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.messages_id_seq OWNED BY public.messages.id;


--
-- Name: notices; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.notices (
    id integer NOT NULL,
    title text NOT NULL,
    target text NOT NULL,
    message text NOT NULL,
    author text DEFAULT 'Administration'::text,
    date text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT notices_target_check CHECK ((target = ANY (ARRAY['All'::text, 'Parents'::text, 'Teachers'::text, 'Students'::text])))
);


ALTER TABLE public.notices OWNER TO "user";

--
-- Name: notices_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.notices_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notices_id_seq OWNER TO "user";

--
-- Name: notices_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.notices_id_seq OWNED BY public.notices.id;


--
-- Name: office_certificates; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.office_certificates (
    id integer NOT NULL,
    cert_type text NOT NULL,
    student_id text NOT NULL,
    student_name text NOT NULL,
    class_grade text NOT NULL,
    details text DEFAULT ''::text,
    status text DEFAULT 'Issued'::text,
    issued_by text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT office_certificates_cert_type_check CHECK ((cert_type = ANY (ARRAY['Admission'::text, 'Bonafide'::text, 'TC'::text])))
);


ALTER TABLE public.office_certificates OWNER TO "user";

--
-- Name: office_certificates_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.office_certificates_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.office_certificates_id_seq OWNER TO "user";

--
-- Name: office_certificates_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.office_certificates_id_seq OWNED BY public.office_certificates.id;


--
-- Name: campus_documents id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.campus_documents ALTER COLUMN id SET DEFAULT nextval('public.campus_documents_id_seq'::regclass);


--
-- Name: escalations id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.escalations ALTER COLUMN id SET DEFAULT nextval('public.escalations_id_seq'::regclass);


--
-- Name: library_books id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.library_books ALTER COLUMN id SET DEFAULT nextval('public.library_books_id_seq'::regclass);


--
-- Name: messages id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.messages ALTER COLUMN id SET DEFAULT nextval('public.messages_id_seq'::regclass);


--
-- Name: notices id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.notices ALTER COLUMN id SET DEFAULT nextval('public.notices_id_seq'::regclass);


--
-- Name: office_certificates id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.office_certificates ALTER COLUMN id SET DEFAULT nextval('public.office_certificates_id_seq'::regclass);


--
-- Name: campus_documents campus_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.campus_documents
    ADD CONSTRAINT campus_documents_pkey PRIMARY KEY (id);


--
-- Name: escalations escalations_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.escalations
    ADD CONSTRAINT escalations_pkey PRIMARY KEY (id);


--
-- Name: library_books library_books_book_code_key; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.library_books
    ADD CONSTRAINT library_books_book_code_key UNIQUE (book_code);


--
-- Name: library_books library_books_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.library_books
    ADD CONSTRAINT library_books_pkey PRIMARY KEY (id);


--
-- Name: messages messages_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_pkey PRIMARY KEY (id);


--
-- Name: notices notices_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.notices
    ADD CONSTRAINT notices_pkey PRIMARY KEY (id);


--
-- Name: office_certificates office_certificates_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.office_certificates
    ADD CONSTRAINT office_certificates_pkey PRIMARY KEY (id);


--
-- PostgreSQL database dump complete
--

\unrestrict bEUATbtfqZzHOeIpT6SYmNCZaUs7ISbvquDVSVT5fK6bgd3eMjrs511tNUtAPdl

