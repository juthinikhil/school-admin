--
-- PostgreSQL database dump
--

\restrict PCGIZJ0K1SjbTIJhtbngc4lWPDBbBfarDtTrdm18unOkHMjNK8Cs0BZddFoTqzT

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
-- Name: academic_audit_logs; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.academic_audit_logs (
    id integer NOT NULL,
    actor text NOT NULL,
    actor_role text NOT NULL,
    entity text NOT NULL,
    action text NOT NULL,
    details text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.academic_audit_logs OWNER TO "user";

--
-- Name: academic_audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.academic_audit_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.academic_audit_logs_id_seq OWNER TO "user";

--
-- Name: academic_audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.academic_audit_logs_id_seq OWNED BY public.academic_audit_logs.id;


--
-- Name: assignments; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.assignments (
    id text NOT NULL,
    course_id text NOT NULL,
    title text NOT NULL,
    due_date text NOT NULL,
    max_points integer DEFAULT 100,
    description text DEFAULT ''::text,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.assignments OWNER TO "user";

--
-- Name: co_scholastic; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.co_scholastic (
    id integer NOT NULL,
    student_id text NOT NULL,
    student_name text NOT NULL,
    exam_term text DEFAULT 'SA-1'::text,
    art_grade text DEFAULT 'A'::text,
    sports_grade text DEFAULT 'A'::text,
    discipline_grade text DEFAULT 'A+'::text,
    work_education text DEFAULT 'A'::text,
    remarks text DEFAULT ''::text,
    updated_by text,
    updated_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.co_scholastic OWNER TO "user";

--
-- Name: co_scholastic_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.co_scholastic_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.co_scholastic_id_seq OWNER TO "user";

--
-- Name: co_scholastic_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.co_scholastic_id_seq OWNED BY public.co_scholastic.id;


--
-- Name: courses; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.courses (
    id text NOT NULL,
    title text NOT NULL,
    teacher text NOT NULL,
    department text DEFAULT 'General'::text,
    schedule text DEFAULT 'Mon / Wed 10:00'::text,
    students_count integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.courses OWNER TO "user";

--
-- Name: daily_recaps; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.daily_recaps (
    id integer NOT NULL,
    course_id text NOT NULL,
    teacher_username text NOT NULL,
    teacher_name text NOT NULL,
    topic text NOT NULL,
    homework text DEFAULT ''::text,
    recap_date text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.daily_recaps OWNER TO "user";

--
-- Name: daily_recaps_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.daily_recaps_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.daily_recaps_id_seq OWNER TO "user";

--
-- Name: daily_recaps_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.daily_recaps_id_seq OWNED BY public.daily_recaps.id;


--
-- Name: exams; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.exams (
    id integer NOT NULL,
    course_id text NOT NULL,
    exam_title text NOT NULL,
    exam_date text NOT NULL,
    room text NOT NULL,
    duration text DEFAULT '2 Hours'::text,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.exams OWNER TO "user";

--
-- Name: exams_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.exams_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.exams_id_seq OWNER TO "user";

--
-- Name: exams_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.exams_id_seq OWNED BY public.exams.id;


--
-- Name: grades; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.grades (
    id integer NOT NULL,
    student_id text NOT NULL,
    student_name text NOT NULL,
    course_id text NOT NULL,
    assignment_id text,
    score numeric(5,2) NOT NULL,
    grade_letter text NOT NULL,
    remarks text DEFAULT ''::text,
    updated_at timestamp with time zone DEFAULT now(),
    exam_term text DEFAULT 'SA-1'::text,
    report_locked boolean DEFAULT false,
    approved_by text
);


ALTER TABLE public.grades OWNER TO "user";

--
-- Name: grades_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.grades_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.grades_id_seq OWNER TO "user";

--
-- Name: grades_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.grades_id_seq OWNED BY public.grades.id;


--
-- Name: quiz_attempts; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.quiz_attempts (
    id integer NOT NULL,
    quiz_id integer NOT NULL,
    student_id text NOT NULL,
    student_name text NOT NULL,
    selected_index integer NOT NULL,
    is_correct boolean NOT NULL,
    score integer NOT NULL,
    attempted_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.quiz_attempts OWNER TO "user";

--
-- Name: quiz_attempts_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.quiz_attempts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.quiz_attempts_id_seq OWNER TO "user";

--
-- Name: quiz_attempts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.quiz_attempts_id_seq OWNED BY public.quiz_attempts.id;


--
-- Name: quizzes; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.quizzes (
    id integer NOT NULL,
    course_id text NOT NULL,
    title text NOT NULL,
    question_text text NOT NULL,
    options_json jsonb NOT NULL,
    correct_index integer NOT NULL,
    max_points integer DEFAULT 10,
    created_by text,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.quizzes OWNER TO "user";

--
-- Name: quizzes_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.quizzes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.quizzes_id_seq OWNER TO "user";

--
-- Name: quizzes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.quizzes_id_seq OWNED BY public.quizzes.id;


--
-- Name: student_conduct; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.student_conduct (
    id integer NOT NULL,
    student_id text NOT NULL,
    student_name text NOT NULL,
    category text NOT NULL,
    title text NOT NULL,
    notes text NOT NULL,
    shared_with_parent boolean DEFAULT true,
    author text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT student_conduct_category_check CHECK ((category = ANY (ARRAY['Merit'::text, 'Conduct'::text, 'Counselor'::text])))
);


ALTER TABLE public.student_conduct OWNER TO "user";

--
-- Name: student_conduct_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.student_conduct_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.student_conduct_id_seq OWNER TO "user";

--
-- Name: student_conduct_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.student_conduct_id_seq OWNED BY public.student_conduct.id;


--
-- Name: submissions; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.submissions (
    id integer NOT NULL,
    assignment_id text NOT NULL,
    student_id text NOT NULL,
    student_name text NOT NULL,
    content text NOT NULL,
    score numeric(5,2),
    feedback text DEFAULT ''::text,
    status text DEFAULT 'Submitted'::text,
    submitted_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.submissions OWNER TO "user";

--
-- Name: submissions_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.submissions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.submissions_id_seq OWNER TO "user";

--
-- Name: submissions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.submissions_id_seq OWNED BY public.submissions.id;


--
-- Name: syllabus_topics; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.syllabus_topics (
    id integer NOT NULL,
    course_id text NOT NULL,
    exam_term text DEFAULT 'SA-1'::text,
    chapter_title text NOT NULL,
    status text DEFAULT 'Planned'::text,
    completion_pct integer DEFAULT 0,
    updated_by text,
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT syllabus_topics_status_check CHECK ((status = ANY (ARRAY['Planned'::text, 'In Progress'::text, 'Completed'::text])))
);


ALTER TABLE public.syllabus_topics OWNER TO "user";

--
-- Name: syllabus_topics_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.syllabus_topics_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.syllabus_topics_id_seq OWNER TO "user";

--
-- Name: syllabus_topics_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.syllabus_topics_id_seq OWNED BY public.syllabus_topics.id;


--
-- Name: teacher_observations; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.teacher_observations (
    id integer NOT NULL,
    teacher_username text NOT NULL,
    observer text NOT NULL,
    lesson_plan_status text DEFAULT 'Approved'::text,
    rating numeric(3,1) DEFAULT 4.8,
    notes text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


ALTER TABLE public.teacher_observations OWNER TO "user";

--
-- Name: teacher_observations_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.teacher_observations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.teacher_observations_id_seq OWNER TO "user";

--
-- Name: teacher_observations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.teacher_observations_id_seq OWNED BY public.teacher_observations.id;


--
-- Name: timetables; Type: TABLE; Schema: public; Owner: user
--

CREATE TABLE public.timetables (
    id integer NOT NULL,
    day_of_week text NOT NULL,
    period_time text NOT NULL,
    course_id text NOT NULL,
    course_title text NOT NULL,
    teacher text NOT NULL,
    room text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT timetables_day_of_week_check CHECK ((day_of_week = ANY (ARRAY['Monday'::text, 'Tuesday'::text, 'Wednesday'::text, 'Thursday'::text, 'Friday'::text])))
);


ALTER TABLE public.timetables OWNER TO "user";

--
-- Name: timetables_id_seq; Type: SEQUENCE; Schema: public; Owner: user
--

CREATE SEQUENCE public.timetables_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.timetables_id_seq OWNER TO "user";

--
-- Name: timetables_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: user
--

ALTER SEQUENCE public.timetables_id_seq OWNED BY public.timetables.id;


--
-- Name: academic_audit_logs id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.academic_audit_logs ALTER COLUMN id SET DEFAULT nextval('public.academic_audit_logs_id_seq'::regclass);


--
-- Name: co_scholastic id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.co_scholastic ALTER COLUMN id SET DEFAULT nextval('public.co_scholastic_id_seq'::regclass);


--
-- Name: daily_recaps id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.daily_recaps ALTER COLUMN id SET DEFAULT nextval('public.daily_recaps_id_seq'::regclass);


--
-- Name: exams id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.exams ALTER COLUMN id SET DEFAULT nextval('public.exams_id_seq'::regclass);


--
-- Name: grades id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.grades ALTER COLUMN id SET DEFAULT nextval('public.grades_id_seq'::regclass);


--
-- Name: quiz_attempts id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.quiz_attempts ALTER COLUMN id SET DEFAULT nextval('public.quiz_attempts_id_seq'::regclass);


--
-- Name: quizzes id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.quizzes ALTER COLUMN id SET DEFAULT nextval('public.quizzes_id_seq'::regclass);


--
-- Name: student_conduct id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.student_conduct ALTER COLUMN id SET DEFAULT nextval('public.student_conduct_id_seq'::regclass);


--
-- Name: submissions id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.submissions ALTER COLUMN id SET DEFAULT nextval('public.submissions_id_seq'::regclass);


--
-- Name: syllabus_topics id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.syllabus_topics ALTER COLUMN id SET DEFAULT nextval('public.syllabus_topics_id_seq'::regclass);


--
-- Name: teacher_observations id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.teacher_observations ALTER COLUMN id SET DEFAULT nextval('public.teacher_observations_id_seq'::regclass);


--
-- Name: timetables id; Type: DEFAULT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.timetables ALTER COLUMN id SET DEFAULT nextval('public.timetables_id_seq'::regclass);


--
-- Name: academic_audit_logs academic_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.academic_audit_logs
    ADD CONSTRAINT academic_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: assignments assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.assignments
    ADD CONSTRAINT assignments_pkey PRIMARY KEY (id);


--
-- Name: co_scholastic co_scholastic_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.co_scholastic
    ADD CONSTRAINT co_scholastic_pkey PRIMARY KEY (id);


--
-- Name: courses courses_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.courses
    ADD CONSTRAINT courses_pkey PRIMARY KEY (id);


--
-- Name: daily_recaps daily_recaps_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.daily_recaps
    ADD CONSTRAINT daily_recaps_pkey PRIMARY KEY (id);


--
-- Name: exams exams_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.exams
    ADD CONSTRAINT exams_pkey PRIMARY KEY (id);


--
-- Name: grades grades_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.grades
    ADD CONSTRAINT grades_pkey PRIMARY KEY (id);


--
-- Name: quiz_attempts quiz_attempts_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.quiz_attempts
    ADD CONSTRAINT quiz_attempts_pkey PRIMARY KEY (id);


--
-- Name: quizzes quizzes_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.quizzes
    ADD CONSTRAINT quizzes_pkey PRIMARY KEY (id);


--
-- Name: student_conduct student_conduct_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.student_conduct
    ADD CONSTRAINT student_conduct_pkey PRIMARY KEY (id);


--
-- Name: submissions submissions_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.submissions
    ADD CONSTRAINT submissions_pkey PRIMARY KEY (id);


--
-- Name: syllabus_topics syllabus_topics_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.syllabus_topics
    ADD CONSTRAINT syllabus_topics_pkey PRIMARY KEY (id);


--
-- Name: teacher_observations teacher_observations_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.teacher_observations
    ADD CONSTRAINT teacher_observations_pkey PRIMARY KEY (id);


--
-- Name: timetables timetables_pkey; Type: CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.timetables
    ADD CONSTRAINT timetables_pkey PRIMARY KEY (id);


--
-- Name: idx_grades_student; Type: INDEX; Schema: public; Owner: user
--

CREATE INDEX idx_grades_student ON public.grades USING btree (student_id);


--
-- Name: idx_recaps_date; Type: INDEX; Schema: public; Owner: user
--

CREATE INDEX idx_recaps_date ON public.daily_recaps USING btree (recap_date);


--
-- Name: idx_submissions_student; Type: INDEX; Schema: public; Owner: user
--

CREATE INDEX idx_submissions_student ON public.submissions USING btree (student_id);


--
-- Name: quiz_attempts quiz_attempts_quiz_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: user
--

ALTER TABLE ONLY public.quiz_attempts
    ADD CONSTRAINT quiz_attempts_quiz_id_fkey FOREIGN KEY (quiz_id) REFERENCES public.quizzes(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict PCGIZJ0K1SjbTIJhtbngc4lWPDBbBfarDtTrdm18unOkHMjNK8Cs0BZddFoTqzT

