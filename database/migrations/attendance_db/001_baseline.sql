--
-- PostgreSQL database dump
--

\restrict tw9pXfotOH9RxWzJ2dlffHK8BJV8Frx7DMBoGTLpfmN8Ut7RduE9uazW8MbDvha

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
-- Name: attendance_audit_logs; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.attendance_audit_logs (
    id integer NOT NULL,
    actor text NOT NULL,
    action text NOT NULL,
    details text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.attendance_audit_logs OWNER TO "user";

--
-- Name: attendance_audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.attendance_audit_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.attendance_audit_logs_id_seq OWNER TO "user";

--
-- Name: attendance_audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.attendance_audit_logs_id_seq OWNED BY public.attendance_audit_logs.id;


--
-- Name: attendance_logs; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.attendance_logs (
    id integer NOT NULL,
    class_id text NOT NULL,
    student_id text NOT NULL,
    student_name text DEFAULT ''::text,
    status text NOT NULL,
    date text NOT NULL,
    marked_by text DEFAULT 'system'::text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT attendance_logs_status_check CHECK ((status = ANY (ARRAY['present'::text, 'absent'::text, 'late'::text, 'excused'::text])))
);


ALTER TABLE public.attendance_logs OWNER TO "user";

--
-- Name: attendance_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.attendance_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.attendance_logs_id_seq OWNER TO "user";

--
-- Name: attendance_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.attendance_logs_id_seq OWNED BY public.attendance_logs.id;


--
-- Name: leave_requests; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.leave_requests (
    id integer NOT NULL,
    student_id text NOT NULL,
    student_name text NOT NULL,
    class_id text NOT NULL,
    reason text NOT NULL,
    leave_date text NOT NULL,
    status text DEFAULT 'Pending'::text NOT NULL,
    reviewed_by text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT leave_requests_status_check CHECK ((status = ANY (ARRAY['Pending'::text, 'Approved'::text, 'Rejected'::text])))
);


ALTER TABLE public.leave_requests OWNER TO "user";

--
-- Name: leave_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.leave_requests_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.leave_requests_id_seq OWNER TO "user";

--
-- Name: leave_requests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.leave_requests_id_seq OWNED BY public.leave_requests.id;


--
-- Name: ptm_slots; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.ptm_slots (
    id integer NOT NULL,
    teacher_username text NOT NULL,
    teacher_name text NOT NULL,
    slot_date text NOT NULL,
    slot_time text NOT NULL,
    student_id text,
    student_name text,
    parent_username text,
    status text DEFAULT 'Available'::text NOT NULL,
    notes text DEFAULT ''::text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT ptm_slots_status_check CHECK ((status = ANY (ARRAY['Available'::text, 'Booked'::text, 'Completed'::text])))
);


ALTER TABLE public.ptm_slots OWNER TO "user";

--
-- Name: ptm_slots_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.ptm_slots_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.ptm_slots_id_seq OWNER TO "user";

--
-- Name: ptm_slots_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.ptm_slots_id_seq OWNED BY public.ptm_slots.id;


--
-- Name: school_classes; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.school_classes (
    class_id text NOT NULL,
    title text NOT NULL,
    teacher text NOT NULL,
    period text NOT NULL
);


ALTER TABLE public.school_classes OWNER TO "user";

--
-- Name: school_holidays; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.school_holidays (
    id integer NOT NULL,
    holiday_date text NOT NULL,
    title text NOT NULL,
    category text DEFAULT 'Holiday'::text,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.school_holidays OWNER TO "user";

--
-- Name: school_holidays_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.school_holidays_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.school_holidays_id_seq OWNER TO "user";

--
-- Name: school_holidays_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.school_holidays_id_seq OWNED BY public.school_holidays.id;


--
-- Name: substitute_assignments; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.substitute_assignments (
    id integer NOT NULL,
    absent_teacher text NOT NULL,
    substitute_teacher text NOT NULL,
    class_id text NOT NULL,
    period_label text NOT NULL,
    sub_date text NOT NULL,
    reason text DEFAULT ''::text,
    assigned_by text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.substitute_assignments OWNER TO "user";

--
-- Name: substitute_assignments_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.substitute_assignments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.substitute_assignments_id_seq OWNER TO "user";

--
-- Name: substitute_assignments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.substitute_assignments_id_seq OWNED BY public.substitute_assignments.id;


--
-- Name: teacher_leaves; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.teacher_leaves (
    id integer NOT NULL,
    teacher_username text NOT NULL,
    teacher_name text NOT NULL,
    leave_date text NOT NULL,
    class_id text NOT NULL,
    reason text NOT NULL,
    substitute_teacher text DEFAULT ''::text,
    status text DEFAULT 'Pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT teacher_leaves_status_check CHECK ((status = ANY (ARRAY['Pending'::text, 'Approved'::text, 'Rejected'::text])))
);


ALTER TABLE public.teacher_leaves OWNER TO "user";

--
-- Name: teacher_leaves_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.teacher_leaves_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.teacher_leaves_id_seq OWNER TO "user";

--
-- Name: teacher_leaves_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.teacher_leaves_id_seq OWNED BY public.teacher_leaves.id;


--
-- Name: transport_routes; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.transport_routes (
    id integer NOT NULL,
    route_name text NOT NULL,
    vehicle_no text NOT NULL,
    driver_name text NOT NULL,
    driver_phone text NOT NULL,
    stops text NOT NULL,
    morning_status text DEFAULT 'On Time'::text,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.transport_routes OWNER TO "user";

--
-- Name: transport_routes_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.transport_routes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.transport_routes_id_seq OWNER TO "user";

--
-- Name: transport_routes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.transport_routes_id_seq OWNED BY public.transport_routes.id;


--
-- Name: attendance_audit_logs id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.attendance_audit_logs ALTER COLUMN id SET DEFAULT nextval('public.attendance_audit_logs_id_seq'::regclass);


--
-- Name: attendance_logs id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.attendance_logs ALTER COLUMN id SET DEFAULT nextval('public.attendance_logs_id_seq'::regclass);


--
-- Name: leave_requests id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.leave_requests ALTER COLUMN id SET DEFAULT nextval('public.leave_requests_id_seq'::regclass);


--
-- Name: ptm_slots id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.ptm_slots ALTER COLUMN id SET DEFAULT nextval('public.ptm_slots_id_seq'::regclass);


--
-- Name: school_holidays id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.school_holidays ALTER COLUMN id SET DEFAULT nextval('public.school_holidays_id_seq'::regclass);


--
-- Name: substitute_assignments id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.substitute_assignments ALTER COLUMN id SET DEFAULT nextval('public.substitute_assignments_id_seq'::regclass);


--
-- Name: teacher_leaves id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.teacher_leaves ALTER COLUMN id SET DEFAULT nextval('public.teacher_leaves_id_seq'::regclass);


--
-- Name: transport_routes id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.transport_routes ALTER COLUMN id SET DEFAULT nextval('public.transport_routes_id_seq'::regclass);


--
-- Name: attendance_audit_logs attendance_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.attendance_audit_logs
    ADD CONSTRAINT attendance_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: attendance_logs attendance_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.attendance_logs
    ADD CONSTRAINT attendance_logs_pkey PRIMARY KEY (id);


--
-- Name: leave_requests leave_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.leave_requests
    ADD CONSTRAINT leave_requests_pkey PRIMARY KEY (id);


--
-- Name: ptm_slots ptm_slots_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.ptm_slots
    ADD CONSTRAINT ptm_slots_pkey PRIMARY KEY (id);


--
-- Name: school_classes school_classes_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.school_classes
    ADD CONSTRAINT school_classes_pkey PRIMARY KEY (class_id);


--
-- Name: school_holidays school_holidays_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.school_holidays
    ADD CONSTRAINT school_holidays_pkey PRIMARY KEY (id);


--
-- Name: substitute_assignments substitute_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.substitute_assignments
    ADD CONSTRAINT substitute_assignments_pkey PRIMARY KEY (id);


--
-- Name: teacher_leaves teacher_leaves_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.teacher_leaves
    ADD CONSTRAINT teacher_leaves_pkey PRIMARY KEY (id);


--
-- Name: transport_routes transport_routes_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.transport_routes
    ADD CONSTRAINT transport_routes_pkey PRIMARY KEY (id);


--
-- Name: idx_att_class_date; Type: INDEX; Schema: public; Owner: user
--

CREATE INDEX idx_att_class_date ON public.attendance_logs USING btree (class_id, date);


--
-- Name: idx_att_student; Type: INDEX; Schema: public; Owner: user
--

CREATE INDEX idx_att_student ON public.attendance_logs USING btree (student_id);


--
-- PostgreSQL database dump complete
--

\unrestrict tw9pXfotOH9RxWzJ2dlffHK8BJV8Frx7DMBoGTLpfmN8Ut7RduE9uazW8MbDvha

