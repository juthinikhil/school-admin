-- Comms Center v2: message templates, guardian consent, event routing, and delivery metadata.

CREATE TABLE IF NOT EXISTS message_templates (
  id SERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01',
  event_key TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp', 'sms')),
  lang TEXT NOT NULL DEFAULT 'en',
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  subject TEXT DEFAULT '',
  wa_template_name TEXT DEFAULT '',
  dlt_template_id TEXT DEFAULT '',
  updated_by TEXT DEFAULT 'system',
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(tenant_id, event_key, channel, lang)
);
CREATE INDEX IF NOT EXISTS idx_templates_tenant_event ON message_templates(tenant_id, event_key);

CREATE TABLE IF NOT EXISTS comms_consent (
  id SERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01',
  student_id TEXT NOT NULL,
  guardian_phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp', 'sms')),
  opted_in BOOLEAN NOT NULL DEFAULT TRUE,
  lang TEXT NOT NULL DEFAULT 'en',
  updated_by TEXT DEFAULT 'system',
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(tenant_id, student_id, channel)
);
CREATE INDEX IF NOT EXISTS idx_consent_tenant_student ON comms_consent(tenant_id, student_id);

CREATE TABLE IF NOT EXISTS event_routing (
  tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01',
  event_key TEXT NOT NULL,
  channels JSONB NOT NULL DEFAULT '["in_app"]'::jsonb,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by TEXT DEFAULT 'system',
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY(tenant_id, event_key)
);

ALTER TABLE notification_deliveries ADD COLUMN IF NOT EXISTS event_key TEXT DEFAULT '';
ALTER TABLE notification_deliveries ADD COLUMN IF NOT EXISTS lang TEXT DEFAULT 'en';
CREATE INDEX IF NOT EXISTS idx_deliveries_event ON notification_deliveries(event_key);

INSERT INTO alert_automation_rules (rule_key, label, description, enabled, schedule_time, channels)
VALUES (
  'principal_morning_digest',
  'Principal Morning Digest',
  'Daily summary of attendance, pending fees, and active alerts for school leadership',
  TRUE,
  '08:00',
  '["in_app","email"]'::jsonb
)
ON CONFLICT (rule_key) DO NOTHING;

INSERT INTO event_routing (tenant_id, event_key, channels, enabled) VALUES
  ('TS-WARANGAL-01', 'attendance_absent', '["in_app","whatsapp","sms"]'::jsonb, TRUE),
  ('TS-WARANGAL-01', 'fee_due', '["in_app","email","whatsapp"]'::jsonb, TRUE),
  ('TS-WARANGAL-01', 'fee_receipt', '["in_app","email","whatsapp"]'::jsonb, TRUE),
  ('TS-WARANGAL-01', 'hall_ticket', '["in_app","email","whatsapp"]'::jsonb, TRUE),
  ('TS-WARANGAL-01', 'bus_delay', '["in_app","whatsapp","sms"]'::jsonb, TRUE),
  ('TS-WARANGAL-01', 'hostel_outpass', '["in_app","whatsapp","sms"]'::jsonb, TRUE),
  ('TS-WARANGAL-01', 'notice', '["in_app","email"]'::jsonb, TRUE),
  ('TS-WARANGAL-01', 'ptm', '["in_app","email","whatsapp"]'::jsonb, TRUE),
  ('TS-WARANGAL-01', 'principal_digest', '["in_app","email"]'::jsonb, TRUE)
ON CONFLICT (tenant_id, event_key) DO NOTHING;

INSERT INTO message_templates (tenant_id, event_key, channel, lang, name, subject, body, wa_template_name, dlt_template_id) VALUES
  ('TS-WARANGAL-01', 'attendance_absent', 'email', 'en', 'Attendance Absent (Email)', 'Absence Alert: {{studentName}} ({{date}})', 'Namaste Guardian,\n\n{{studentName}} of Class {{className}} was marked absent on {{date}} at {{schoolName}}.\n\nIf this was planned, please inform the class teacher through the parent portal.\n\nRegards,\n{{schoolName}}', '', ''),
  ('TS-WARANGAL-01', 'attendance_absent', 'whatsapp', 'en', 'Attendance Absent (WhatsApp)', '', '*Absence Alert — {{schoolName}}*\nNamaste Guardian, {{studentName}} (Class {{className}}) was marked absent on {{date}}. Please update the class teacher if leave was planned.', 'attendance_absent_en', ''),
  ('TS-WARANGAL-01', 'attendance_absent', 'sms', 'en', 'Attendance Absent (SMS)', '', '{{schoolName}}: {{studentName}} (Class {{className}}) was marked absent on {{date}}. Contact class teacher if planned.', '', ''),
  ('TS-WARANGAL-01', 'attendance_absent', 'email', 'te', 'Attendance Absent (Telugu Email)', 'హాజరు సమాచారం: {{studentName}} ({{date}})', 'నమస్కారం తల్లిదండ్రులు,\n\n{{schoolName}} లో {{className}} తరగతి విద్యార్థి {{studentName}} తేదీ {{date}} న హాజరు కాలేదు.\n\nముందస్తు సెలవు అయితే దయచేసి తరగతి ఉపాధ్యాయులకు తెలియజేయండి.\n\nఇట్లు,\n{{schoolName}}', '', ''),
  ('TS-WARANGAL-01', 'attendance_absent', 'whatsapp', 'te', 'Attendance Absent (Telugu WhatsApp)', '', '*హాజరు సమాచారం — {{schoolName}}*\nనమస్కారం, {{className}} తరగతి {{studentName}} తేదీ {{date}} న హాజరు కాలేదు. దయచేసి తరగతి ఉపాధ్యాయులకు తెలియజేయండి.', 'attendance_absent_te', ''),
  ('TS-WARANGAL-01', 'attendance_absent', 'sms', 'te', 'Attendance Absent (Telugu SMS)', '', '{{schoolName}}: {{studentName}} ({{className}}) {{date}} న హాజరు కాలేదు. దయచేసి ఉపాధ్యాయులను సంప్రదించండి.', '', ''),

  ('TS-WARANGAL-01', 'fee_due', 'email', 'en', 'Fee Due Reminder (Email)', 'Term Fee Reminder: {{studentName}} — Rs. {{amount}}', 'Namaste Guardian,\n\nA friendly reminder that term fee of Rs. {{amount}} is pending for {{studentName}} (Class {{className}}) at {{schoolName}} as of {{date}}.\n\nYou may pay directly via UPI: {{upiId}} or through the school accounts desk.\n\nThank you,\n{{schoolName}}', '', ''),
  ('TS-WARANGAL-01', 'fee_due', 'whatsapp', 'en', 'Fee Due Reminder (WhatsApp)', '', '*Fee Reminder — {{schoolName}}*\nRs. {{amount}} term fee is due for {{studentName}} (Class {{className}}) as of {{date}}.\nPay via UPI: {{upiId}}', 'fee_due_en', ''),
  ('TS-WARANGAL-01', 'fee_due', 'sms', 'en', 'Fee Due Reminder (SMS)', '', '{{schoolName}}: Fee of Rs.{{amount}} due for {{studentName}} ({{className}}) on {{date}}. Pay via UPI {{upiId}}.', '', ''),
  ('TS-WARANGAL-01', 'fee_due', 'email', 'te', 'Fee Due Reminder (Telugu Email)', 'ఫీజు రిమైండర్: {{studentName}} — రూ. {{amount}}', 'నమస్కారం తల్లిదండ్రులు,\n\n{{schoolName}} లో {{className}} తరగతి {{studentName}} కోసం రూ. {{amount}} ఫీజు పెండింగ్ లో ఉంది (తేదీ: {{date}}).\n\nUPI ద్వారా చెల్లించండి: {{upiId}}\n\nధన్యవాదాలు,\n{{schoolName}}', '', ''),
  ('TS-WARANGAL-01', 'fee_due', 'whatsapp', 'te', 'Fee Due Reminder (Telugu WhatsApp)', '', '*ఫీజు రిమైండర్ — {{schoolName}}*\n{{studentName}} ({{className}}) ఫీజు రూ. {{amount}} పెండింగ్ లో ఉంది. UPI: {{upiId}} ద్వారా చెల్లించవచ్చు.', 'fee_due_te', ''),
  ('TS-WARANGAL-01', 'fee_due', 'sms', 'te', 'Fee Due Reminder (Telugu SMS)', '', '{{schoolName}}: {{studentName}} ({{className}}) ఫీజు రూ.{{amount}} బాకీ ఉంది. UPI: {{upiId}}.', '', ''),

  ('TS-WARANGAL-01', 'fee_receipt', 'email', 'en', 'Fee Receipt (Email)', 'Fee Receipt {{receiptNo}}: {{studentName}} — Rs. {{amount}}', 'Namaste Guardian,\n\nWe have received Rs. {{amount}} towards fees for {{studentName}} (Class {{className}}) on {{date}}.\n\nReceipt No: {{receiptNo}}\nUPI Ref: {{upiId}}\n\nThank you for your prompt payment.\n{{schoolName}}', '', ''),
  ('TS-WARANGAL-01', 'fee_receipt', 'whatsapp', 'en', 'Fee Receipt (WhatsApp)', '', '*Fee Receipt — {{schoolName}}*\nReceived Rs. {{amount}} for {{studentName}} (Class {{className}}) on {{date}}. Receipt No: {{receiptNo}}.', 'fee_receipt_en', ''),
  ('TS-WARANGAL-01', 'fee_receipt', 'sms', 'en', 'Fee Receipt (SMS)', '', '{{schoolName}}: Received Rs.{{amount}} for {{studentName}} ({{className}}) on {{date}}. Receipt: {{receiptNo}}.', '', ''),

  ('TS-WARANGAL-01', 'hall_ticket', 'email', 'en', 'Hall Ticket Issued (Email)', 'Exam Hall Ticket Ready: {{studentName}} — {{examName}}', 'Namaste Guardian,\n\nThe hall ticket for {{examName}} is now ready for {{studentName}} (Class {{className}}). Examination begins on {{date}}.\n\nPlease download and verify student details from the portal before the exam day.\n\nRegards,\n{{schoolName}}', '', ''),
  ('TS-WARANGAL-01', 'hall_ticket', 'whatsapp', 'en', 'Hall Ticket Issued (WhatsApp)', '', '*Hall Ticket Ready — {{schoolName}}*\n{{studentName}} (Class {{className}}) hall ticket for {{examName}} starting {{date}} is available on the portal.', 'hall_ticket_en', ''),
  ('TS-WARANGAL-01', 'hall_ticket', 'sms', 'en', 'Hall Ticket Issued (SMS)', '', '{{schoolName}}: Hall ticket ready for {{studentName}} ({{className}}) - {{examName}} from {{date}}. Download on portal.', '', ''),

  ('TS-WARANGAL-01', 'bus_delay', 'email', 'en', 'School Bus Delay (Email)', 'Transport Update: Route {{route}} delayed', 'Namaste Guardian,\n\nSchool bus on Route {{route}} (Stop: {{stop}}) is running late by approximately {{delayMins}} minutes on {{date}} due to traffic conditions.\n\nThank you for your patience.\n{{schoolName}} Transport Desk', '', ''),
  ('TS-WARANGAL-01', 'bus_delay', 'whatsapp', 'en', 'School Bus Delay (WhatsApp)', '', '*Bus Alert — {{schoolName}}*\nRoute {{route}} (Stop: {{stop}}) is delayed by ~{{delayMins}} mins on {{date}}. Please wait safely at the stop.', 'bus_delay_en', ''),
  ('TS-WARANGAL-01', 'bus_delay', 'sms', 'en', 'School Bus Delay (SMS)', '', '{{schoolName}}: Bus Route {{route}} (stop {{stop}}) delayed by {{delayMins}} mins on {{date}}.', '', ''),

  ('TS-WARANGAL-01', 'hostel_outpass', 'email', 'en', 'Hostel Outpass (Email)', 'Hostel Outpass Update: {{studentName}} ({{date}})', 'Namaste Guardian,\n\nHostel outpass OTP for {{studentName}} (Class {{className}}) on {{date}} is {{otp}}.\n\nPlease share this OTP only with authorized school hostel staff.\n\nRegards,\n{{schoolName}} Hostel Warden', '', ''),
  ('TS-WARANGAL-01', 'hostel_outpass', 'whatsapp', 'en', 'Hostel Outpass (WhatsApp)', '', '*Hostel Outpass — {{schoolName}}*\nStudent: {{studentName}} (Class {{className}})\nDate: {{date}}\nApproval OTP: {{otp}}\nDo not share with unauthorized persons.', 'hostel_outpass_en', ''),
  ('TS-WARANGAL-01', 'hostel_outpass', 'sms', 'en', 'Hostel Outpass (SMS)', '', '{{schoolName}} Hostel: Outpass OTP for {{studentName}} ({{date}}) is {{otp}}. Share only with warden.', '', ''),

  ('TS-WARANGAL-01', 'notice', 'email', 'en', 'School Notice (Email)', '[{{schoolName}}] Notice: {{title}}', 'Namaste,\n\n{{message}}\n\nDate: {{date}}\n\nRegards,\n{{schoolName}}', '', ''),
  ('TS-WARANGAL-01', 'notice', 'whatsapp', 'en', 'School Notice (WhatsApp)', '', '*Notice — {{schoolName}}*\n*{{title}}*\n{{message}}', 'school_notice_en', ''),
  ('TS-WARANGAL-01', 'notice', 'sms', 'en', 'School Notice (SMS)', '', '{{schoolName}} Notice: {{title}} - {{message}}', '', ''),

  ('TS-WARANGAL-01', 'ptm', 'email', 'en', 'PTM Reminder (Email)', 'PTM Reminder: {{studentName}} — {{date}}', 'Namaste Guardian,\n\nThis is a reminder for the Parent-Teacher Meeting for {{studentName}} (Class {{className}}) scheduled on {{date}} at {{slotTime}} at {{schoolName}}.\n\nWe look forward to meeting you.\n\nRegards,\n{{schoolName}}', '', ''),
  ('TS-WARANGAL-01', 'ptm', 'whatsapp', 'en', 'PTM Reminder (WhatsApp)', '', '*PTM Reminder — {{schoolName}}*\nParent-Teacher Meeting for {{studentName}} (Class {{className}}) is on {{date}} at {{slotTime}}. Please carry the student diary.', 'ptm_reminder_en', ''),
  ('TS-WARANGAL-01', 'ptm', 'sms', 'en', 'PTM Reminder (SMS)', '', '{{schoolName}}: PTM for {{studentName}} ({{className}}) on {{date}} at {{slotTime}}. Kindly attend.', '', ''),

  ('TS-WARANGAL-01', 'principal_digest', 'email', 'en', 'Principal Morning Digest (Email)', 'Morning Digest — {{schoolName}} ({{date}})', 'Good morning Leadership,\n\nHere is the daily operational digest for {{schoolName}} on {{date}}:\n{{message}}\n\nPlease review the dashboard for attendance, pending fees, and active alerts.\n\nRegards,\n{{schoolName}}', '', ''),
  ('TS-WARANGAL-01', 'principal_digest', 'whatsapp', 'en', 'Principal Morning Digest (WhatsApp)', '', '*Morning Digest — {{schoolName}} ({{date}})*\n{{message}}', 'principal_digest_en', ''),
  ('TS-WARANGAL-01', 'principal_digest', 'sms', 'en', 'Principal Morning Digest (SMS)', '', '{{schoolName}} Digest ({{date}}): {{message}}', '', '')
ON CONFLICT (tenant_id, event_key, channel, lang) DO NOTHING;
