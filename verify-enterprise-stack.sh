#!/usr/bin/env bash
set -u

PASS=0
FAIL=0

echo "=========================================================="
echo " Running Automated Verification for School OS Enterprise"
echo "=========================================================="

assert_http() {
  local name="$1"
  local url="$2"
  local expected="$3"
  local method="${4:-GET}"
  local data="${5:-}"
  local auth="${6:-}"
  local extra_hdr="${7:-}"

  local args=(-s -o /tmp/school_os_enterprise_test_body -w "%{http_code}" -X "$method")
  [ -n "$auth" ] && args+=(-H "Authorization: Bearer $auth")
  [ -n "$extra_hdr" ] && args+=(-H "$extra_hdr")
  [ -n "$data" ] && args+=(-H "Content-Type: application/json" -d "$data")

  local status
  status=$(curl "${args[@]}" "$url" || echo "FAIL")

  if [ "$status" = "$expected" ]; then
    printf "  ✔ [%-32s] HTTP %s\n" "$name" "$status"
    PASS=$((PASS + 1))
  else
    printf "  ✖ [%-32s] HTTP %s (Expected %s) -> %s\n" "$name" "$status" "$expected" "$(cat /tmp/school_os_enterprise_test_body 2>/dev/null)"
    FAIL=$((FAIL + 1))
  fi
}

echo "1. Core Microservice Health:"
assert_http "Identity & Access Service"     "http://localhost:4100/health" "200"
assert_http "Academics & Curriculum Svc"    "http://localhost:4101/health" "200"
assert_http "Attendance & Campus Service"   "http://localhost:4102/health" "200"
assert_http "Finance & Billing Service"     "http://localhost:4103/health" "200"
assert_http "Communications Portal Service" "http://localhost:4104/health" "200"
assert_http "HR & Payroll Service"          "http://localhost:4105/health" "200"
assert_http "Admissions CRM Service"        "http://localhost:4106/health" "200"
assert_http "Alerts & Notification Service" "http://localhost:4107/health" "200"
assert_http "Hostel & Mess Service"         "http://localhost:4108/health" "200"
assert_http "AI Copilot Gateway (Ollama)"   "http://localhost:5102/health" "200"

echo ""
echo "2. Authentication, Search & Audit (School OS Enterprise DB):"
PRINCIPAL_TOKEN=$(curl -s -X POST http://localhost:4100/login -H "Content-Type: application/json" -d '{"username":"enterprise.principal","password":"password123"}' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.token||'')")
TEACHER_TOKEN=$(curl -s -X POST http://localhost:4100/login -H "Content-Type: application/json" -d '{"username":"ramesh.sharma","password":"password123"}' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.token||'')")
STUDENT_TOKEN=$(curl -s -X POST http://localhost:4100/login -H "Content-Type: application/json" -d '{"username":"aarav.kumar","password":"password123"}' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.token||'')")
ACCOUNTANT_TOKEN=$(curl -s -X POST http://localhost:4100/login -H "Content-Type: application/json" -d '{"username":"meena.accounts","password":"password123"}' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.token||'')")
STAFF_TOKEN=$(curl -s -X POST http://localhost:4100/login -H "Content-Type: application/json" -d '{"username":"suresh.clerk","password":"password123"}' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.token||'')")
PARENT_TOKEN=$(curl -s -X POST http://localhost:4100/login -H "Content-Type: application/json" -d '{"username":"rajesh.kumar","password":"password123"}' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.token||'')")
AARAV_ID=$(curl -s "http://localhost:4100/users?role=Student&q=aarav" -H "Authorization: Bearer $PRINCIPAL_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.users?.[0]?.id||10)")

assert_http "Auth /me (Bearer JWT)"   "http://localhost:4100/me" "200" "GET" "" "$TEACHER_TOKEN"
assert_http "Auth /me (Parent Kids)"  "http://localhost:4100/me" "200" "GET" "" "$PARENT_TOKEN"
assert_http "Auth /me (Accountant)"   "http://localhost:4100/me" "200" "GET" "" "$ACCOUNTANT_TOKEN"
assert_http "Auth /me (School Staff)" "http://localhost:4100/me" "200" "GET" "" "$STAFF_TOKEN"
OLD_STUDENT_TOKEN="$STUDENT_TOKEN"
assert_http "Auth /change-password"   "http://localhost:4100/change-password" "200" "POST" '{"currentPassword":"password123","newPassword":"password123"}' "$OLD_STUDENT_TOKEN"
STUDENT_TOKEN=$(node -e "const d=JSON.parse(require('fs').readFileSync('/tmp/school_os_enterprise_test_body','utf8'));console.log(d.token||'')" 2>/dev/null || echo "$OLD_STUDENT_TOKEN")
assert_http "Revoked Old Token (/me)" "http://localhost:4100/me" "401" "GET" "" "$OLD_STUDENT_TOKEN"
assert_http "Revoked Old Token (/acad)" "http://localhost:4101/courses" "401" "GET" "" "$OLD_STUDENT_TOKEN"
DISPOSABLE_TOKEN=$(curl -s -X POST http://localhost:4100/login -H "Content-Type: application/json" -d '{"username":"aarav.kumar","password":"password123"}' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.token||'')")
assert_http "Auth /logout"            "http://localhost:4100/logout" "200" "POST" '{}' "$DISPOSABLE_TOKEN"
assert_http "Logged-out Token (/me)"  "http://localhost:4100/me" "401" "GET" "" "$DISPOSABLE_TOKEN"
assert_http "Logged-out Token (/acad)" "http://localhost:4101/courses" "401" "GET" "" "$DISPOSABLE_TOKEN"
assert_http "Auth /login bad pass"    "http://localhost:4100/login" "401" "POST" '{"username":"enterprise.principal","password":"wrong"}'
assert_http "Auth /login bad chars 400" "http://localhost:4100/login" "400" "POST" '{"username":"bad user!@#","password":"password123"}'
assert_http "Auth /reg unauth Admin 401" "http://localhost:4100/register" "401" "POST" '{"username":"rogue.admin","password":"password123","role":"Principal","fullName":"Rogue Admin"}'
assert_http "Auth /reg Student->Admin 403" "http://localhost:4100/register" "403" "POST" '{"username":"rogue.admin","password":"password123","role":"Principal","fullName":"Rogue Admin"}' "$STUDENT_TOKEN"
assert_http "Auth /reg bad user 400"  "http://localhost:4100/register" "400" "POST" '{"username":"invalid!@#","password":"password123","role":"Student","fullName":"Test User"}'
assert_http "Auth /reg bad name 400"  "http://localhost:4100/register" "400" "POST" '{"username":"valid.user99","password":"password123","role":"Student","fullName":"Bad123@Name"}'
assert_http "Auth PUT bad name 400"   "http://localhost:4100/users/$AARAV_ID" "400" "PUT" '{"fullName":"Bad123@Edit"}' "$PRINCIPAL_TOKEN"
assert_http "Auth /users unauth 401"  "http://localhost:4100/users?role=Student&q=aarav" "401"
assert_http "Auth /users search"      "http://localhost:4100/users?role=Student&q=aarav" "200" "GET" "" "$PRINCIPAL_TOKEN"
assert_http "Auth /demo-accounts"     "http://localhost:4100/demo-accounts" "200"
assert_http "Cross-Tenant Spoof 403"  "http://localhost:4101/courses" "403" "GET" "" "$STUDENT_TOKEN" "X-Tenant-Id: TS-HYD-02"
assert_http "Auth /impersonate"       "http://localhost:4100/impersonate" "200" "POST" '{"username":"rajesh.kumar"}' "$PRINCIPAL_TOKEN"
assert_http "Auth /audit (Principal)" "http://localhost:4100/audit" "200" "GET" "" "$PRINCIPAL_TOKEN"
assert_http "Bulk Promote Students"   "http://localhost:4100/users/promote" "200" "POST" "{\"userIds\":[$AARAV_ID],\"grade\":\"Class 9\",\"section\":\"Section A\"}" "$PRINCIPAL_TOKEN"
assert_http "Batch Promote by Grade"  "http://localhost:4100/users/promote" "200" "POST" '{"fromGrade":"Class 99","toGrade":"Class 100"}' "$PRINCIPAL_TOKEN"
PARENT_MULTI=$(curl -s "http://localhost:4100/users?role=Parent" -H "Authorization: Bearer $PRINCIPAL_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));const p=(d.users||[]).find(u=>u.username==='rajesh.kumar');console.log(Array.isArray(p?.linkedStudentIds)&&p.linkedStudentIds.length>=2?'ok':'fail')" 2>/dev/null || echo "fail")
if [ "$PARENT_MULTI" = "ok" ]; then
  printf "  ✔ [%-32s] linkedStudentIds hydrated\n" "Parent Multi-Child List"
  PASS=$((PASS + 1))
else
  printf "  ✖ [%-32s] %s\n" "Parent Multi-Child List" "$PARENT_MULTI"
  FAIL=$((FAIL + 1))
fi

echo ""
echo "3. Academic CRUD, Recaps, Timetables & RBAC:"
assert_http "Student POST /courses"   "http://localhost:4101/courses" "403" "POST" '{"title":"Forbidden"}' "$STUDENT_TOKEN"
assert_http "Teacher POST /courses"   "http://localhost:4101/courses" "201" "POST" '{"id":"cls6-test","title":"Class 6 Test Subject"}' "$TEACHER_TOKEN"
assert_http "Teacher PUT /courses"    "http://localhost:4101/courses/cls6-test" "200" "PUT" '{"title":"Class 6 Updated Subject"}' "$TEACHER_TOKEN"
assert_http "Teacher DELETE /courses" "http://localhost:4101/courses/cls6-test" "200" "DELETE" "" "$TEACHER_TOKEN"
assert_http "Student POST /submit"    "http://localhost:4101/submissions" "201" "POST" '{"assignmentId":"hw-1","studentId":"STU-901","studentName":"Aarav Kumar","content":"Homework check"}' "$STUDENT_TOKEN"
assert_http "Teacher POST /recaps"    "http://localhost:4101/recaps" "201" "POST" '{"courseId":"cls9-math","topic":"Linear Equations","homework":"Ex 3.1"}' "$TEACHER_TOKEN"
assert_http "Teacher POST /conduct"   "http://localhost:4101/conduct" "201" "POST" '{"studentId":"STU-901","studentName":"Aarav Kumar","category":"Merit","title":"Quiz Winner","notes":"1st place"}' "$TEACHER_TOKEN"
assert_http "Homework SLA Compliance" "http://localhost:4101/compliance/homework-sla" "200"
assert_http "GET /timetables"         "http://localhost:4101/timetables" "200"
assert_http "GET /exams"              "http://localhost:4101/exams" "200"
assert_http "Bulk Marks Entry"        "http://localhost:4101/grades/bulk" "201" "POST" '{"courseId":"cls9-math","examTerm":"FA-1","entries":[{"studentId":"STU-901","studentName":"Aarav Kumar","score":94}]}' "$TEACHER_TOKEN"
assert_http "Approve Report Cards"    "http://localhost:4101/grades/approve" "200" "POST" '{"studentId":"STU-901","lock":true}' "$PRINCIPAL_TOKEN"
assert_http "GET /syllabus"           "http://localhost:4101/syllabus" "200"
assert_http "POST /co-scholastic"     "http://localhost:4101/co-scholastic" "201" "POST" '{"studentId":"STU-901","studentName":"Aarav Kumar","artGrade":"A+","sportsGrade":"A+","disciplineGrade":"A+"}' "$TEACHER_TOKEN"
assert_http "Row Scope: Own Grades"   "http://localhost:4101/grades?studentId=STU-901" "200" "GET" "" "$STUDENT_TOKEN"
assert_http "Row Scope: Other Grades" "http://localhost:4101/grades?studentId=STU-802" "403" "GET" "" "$STUDENT_TOKEN"
assert_http "Multi-Child Parent 2nd"  "http://localhost:4101/grades?studentId=STU-404" "200" "GET" "" "$PARENT_TOKEN"
assert_http "Multi-Child Deny Other"  "http://localhost:4101/grades?studentId=STU-802" "403" "GET" "" "$PARENT_TOKEN"

echo ""
echo "4. Attendance, Fees (INR) & Comms:"
assert_http "GET /classes (from DB)"  "http://localhost:4102/classes" "200"
assert_http "Mark Attendance"         "http://localhost:4102/attendance/mark" "201" "POST" '{"classId":"cls9-math","studentId":"STU-901","studentName":"Aarav Kumar","status":"present"}' "$TEACHER_TOKEN"
assert_http "QR Gate Check-In"        "http://localhost:4102/attendance/qr-checkin" "201" "POST" '{"studentId":"STU-901","studentName":"Aarav Kumar","classId":"cls9-math"}' "$STAFF_TOKEN"
assert_http "POST /teacher-leaves"    "http://localhost:4102/teacher-leaves" "201" "POST" '{"classId":"cls9-math","reason":"Curriculum review"}' "$TEACHER_TOKEN"
assert_http "GET /teacher-leaves"     "http://localhost:4102/teacher-leaves" "200"
assert_http "Row Scope: Other Att"    "http://localhost:4102/attendance?studentId=STU-802" "403" "GET" "" "$STUDENT_TOKEN"
assert_http "Bulk Roll-Call"          "http://localhost:4102/attendance/bulk" "201" "POST" '{"classId":"cls9-math","entries":[{"studentId":"STU-901","studentName":"Aarav Kumar","status":"present"}]}' "$TEACHER_TOKEN"
assert_http "Attendance Redis Hit"    "http://localhost:4102/attendance/cls9-math" "200"
assert_http "Registry Compliance"     "http://localhost:4102/compliance/registry" "200"
assert_http "Uninformed Absences"     "http://localhost:4102/compliance/uninformed-absences" "200"
assert_http "GET /ptm-slots"          "http://localhost:4102/ptm-slots" "200"
assert_http "GET /holidays"           "http://localhost:4102/holidays" "200"
assert_http "GET /transport"          "http://localhost:4102/transport" "200"
assert_http "Submit Leave Request"    "http://localhost:4102/leaves" "201" "POST" '{"studentId":"STU-901","studentName":"Aarav Kumar","classId":"cls9-math","reason":"Family function"}' "$STUDENT_TOKEN"

INV_RESP=$(curl -s -X POST http://localhost:4103/invoices -H "Authorization: Bearer $ACCOUNTANT_TOKEN" -H "Content-Type: application/json" -d '{"studentId":"STU-802","studentName":"Diya Reddy","term":"Term 3 Tuition","amount":12500}')
INV_ID=$(echo "$INV_RESP" | node -e "try{const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.id||'')}catch{}" 2>/dev/null || true)
assert_http "Staff POST /invoices 403" "http://localhost:4103/invoices" "403" "POST" '{"studentName":"Test","amount":100}' "$STAFF_TOKEN"
assert_http "PUT /invoices/:id (Acct)" "http://localhost:4103/invoices/${INV_ID}" "200" "PUT" '{"amount":13000,"status":"Pending"}' "$ACCOUNTANT_TOKEN"
assert_http "PATCH /invoices (UPI)"   "http://localhost:4103/invoices/${INV_ID}" "200" "PATCH" '{"status":"Paid","paymentMode":"UPI","paymentRef":"UTR-TEST01"}' "$ACCOUNTANT_TOKEN"
assert_http "Immutable Paid Inv 409"  "http://localhost:4103/invoices/${INV_ID}" "409" "DELETE" "" "$PRINCIPAL_TOKEN"
assert_http "POST /invoices/credit-n" "http://localhost:4103/invoices/${INV_ID}/credit-note" "201" "POST" '{"reason":"Verification reversal"}' "$ACCOUNTANT_TOKEN"
assert_http "GET /exports/tally.csv"  "http://localhost:4103/exports/tally.csv" "200" "GET" "" "$ACCOUNTANT_TOKEN"
PEND_INV_ID=$(curl -s -X POST http://localhost:4103/invoices -H "Authorization: Bearer $ACCOUNTANT_TOKEN" -H "Content-Type: application/json" -d '{"studentId":"STU-802","studentName":"Diya Reddy","term":"Temp Draft","amount":500}' | node -e "try{const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.id||'')}catch{}" 2>/dev/null || true)
assert_http "DELETE Pending Inv 200"  "http://localhost:4103/invoices/${PEND_INV_ID}" "200" "DELETE" "" "$PRINCIPAL_TOKEN"
assert_http "GET /fee-structures"     "http://localhost:4103/fee-structures" "200"
assert_http "Row Scope: Other Inv"    "http://localhost:4103/invoices?studentId=STU-802" "403" "GET" "" "$STUDENT_TOKEN"

assert_http "Comms Notices"           "http://localhost:4104/notices?target=Parents" "200"
assert_http "GET /library (Books)"    "http://localhost:4104/library" "200"
assert_http "POST /certificates (Stf)" "http://localhost:4104/certificates" "201" "POST" '{"certType":"Bonafide","studentId":"STU-901","studentName":"Aarav Kumar","classGrade":"Class 9","details":"Sports event verification"}' "$STAFF_TOKEN"
assert_http "Post Direct Message"     "http://localhost:4104/messages" "201" "POST" '{"recipientRole":"Teacher","recipientUsername":"ramesh.sharma","subject":"Homework Doubt","body":"Namaste Sir"}' "$STUDENT_TOKEN"
assert_http "Post Escalation Ticket"  "http://localhost:4104/escalations" "201" "POST" '{"studentId":"STU-901","category":"Academics","subject":"Schedule check","description":"Verifying exam timing"}' "$STUDENT_TOKEN"

echo ""
echo "4b. HR Payroll, Admissions CRM, Notifications & Enhanced Academic/Billing:"
assert_http "GET /salary-structures 401" "http://localhost:4105/salary-structures" "401"
assert_http "GET /salary-structures"    "http://localhost:4105/salary-structures" "200" "GET" "" "$ACCOUNTANT_TOKEN"
assert_http "HR Self-Scope Deny (Tch)"  "http://localhost:4105/payroll?staffUsername=enterprise.principal" "403" "GET" "" "$TEACHER_TOKEN"
assert_http "HR Principal Payroll List" "http://localhost:4105/payroll" "200" "GET" "" "$PRINCIPAL_TOKEN"
assert_http "POST /payroll/generate"    "http://localhost:4105/payroll/generate" "201" "POST" '{"monthLabel":"2027-01 (Jan)","staffMembers":[{"username":"ramesh.sharma","fullName":"Sri Ramesh Sharma","role":"Teacher"}]}' "$ACCOUNTANT_TOKEN"
assert_http "POST /hr/expenses"         "http://localhost:4105/expenses" "201" "POST" '{"category":"Science Lab","title":"Voltmeter Kit","amount":3200}' "$STAFF_TOKEN"
ENQ_RESP=$(curl -s -X POST http://localhost:4106/enquiries -H "Content-Type: application/json" -d '{"studentName":"Diya Automated","targetGrade":"Class 5","guardianName":"Sri Hari","guardianPhone":"+91-98800-11223"}')
ENQ_ID=$(echo "$ENQ_RESP" | node -e "try{const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.id||'')}catch{}" 2>/dev/null || true)
assert_http "GET /enquiries unauth 401" "http://localhost:4106/enquiries" "401"
assert_http "GET /admissions/enquiries" "http://localhost:4106/enquiries" "200" "GET" "" "$STAFF_TOKEN"
assert_http "POST /assessments"         "http://localhost:4106/assessments" "201" "POST" "{\"enquiryId\":${ENQ_ID:-1},\"testScore\":91,\"readinessRating\":\"Highly Recommended\"}" "$TEACHER_TOKEN"
assert_http "Enroll -> Auth+Bill+Notify" "http://localhost:4106/enquiries/${ENQ_ID:-1}/enroll" "201" "POST" '{}' "$PRINCIPAL_TOKEN"
assert_http "GET /notifications"        "http://localhost:4107/notifications" "200" "GET" "" "$PRINCIPAL_TOKEN"
assert_http "POST /notify/publish"      "http://localhost:4107/notifications/publish" "201" "POST" '{"title":"Automated Alert","message":"Health verification event","severity":"good","targetRole":"All"}' "$PRINCIPAL_TOKEN"
assert_http "GET /auth/contacts unauth" "http://localhost:4100/contacts?studentId=STU-901" "401"
assert_http "GET /auth/contacts"        "http://localhost:4100/contacts?studentId=STU-901" "200" "GET" "" "$PRINCIPAL_TOKEN"
assert_http "GET /notify/channels/cfg"  "http://localhost:4107/channels/config" "200" "GET" "" "$PRINCIPAL_TOKEN"
assert_http "POST /notify/test (WA)"    "http://localhost:4107/channels/test" "201" "POST" '{"channel":"whatsapp","recipient":"+919849020001","title":"Test WA","message":"Test WhatsApp"}' "$PRINCIPAL_TOKEN"
assert_http "POST /notify/test (SMS)"   "http://localhost:4107/channels/test" "201" "POST" '{"channel":"sms","recipient":"+919849020001","title":"Test SMS","message":"Test SMS"}' "$PRINCIPAL_TOKEN"
assert_http "POST /notify/test (Email)" "http://localhost:4107/channels/test" "201" "POST" '{"channel":"email","recipient":"rajesh.kumar@gmail.com","title":"Test Email","message":"Test Email"}' "$PRINCIPAL_TOKEN"
assert_http "POST /notify/multichannel" "http://localhost:4107/notifications/publish" "201" "POST" '{"title":"Fee Reminder","message":"Term 3 reminder","targetRole":"Parent","studentId":"STU-901","channels":["in_app","email","whatsapp","sms"]}' "$PRINCIPAL_TOKEN"
assert_http "GET /notify/deliveries"    "http://localhost:4107/deliveries" "200" "GET" "" "$PRINCIPAL_TOKEN"
assert_http "CBSE Weighted Transcript"  "http://localhost:4101/transcript?studentId=STU-901" "200" "GET" "" "$STUDENT_TOKEN"
assert_http "GET /quizzes unauth 401"   "http://localhost:4101/quizzes" "401"
assert_http "GET /academic/quizzes"     "http://localhost:4101/quizzes" "200" "GET" "" "$STUDENT_TOKEN"
QUIZ_MASK=$(curl -s "http://localhost:4101/quizzes" -H "Authorization: Bearer $STUDENT_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log((d.quizzes||[]).every(q=>q.correctIndex===null)?'ok':'leaked')" 2>/dev/null || echo "fail")
if [ "$QUIZ_MASK" = "ok" ]; then
  printf "  ✔ [%-32s] correctIndex masked for Student\n" "Quiz Answer Protection"
  PASS=$((PASS + 1))
else
  printf "  ✖ [%-32s] %s\n" "Quiz Answer Protection" "$QUIZ_MASK"
  FAIL=$((FAIL + 1))
fi
LOCKED_GID=$(curl -s "http://localhost:4101/grades?studentId=STU-901" -H "Authorization: Bearer $PRINCIPAL_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));const g=(d.grades||[]).find(x=>x.reportLocked);console.log(g?.id||'')" 2>/dev/null || true)
if [ -n "$LOCKED_GID" ]; then
  assert_http "Locked Grade Edit Deny"   "http://localhost:4101/grades/${LOCKED_GID}" "403" "PUT" '{"score":50}' "$TEACHER_TOKEN"
fi
assert_http "HR Unauth Payroll Deny"    "http://localhost:4105/payroll" "401"
assert_http "HR Bad Salary Structure"   "http://localhost:4105/salary-structures" "400" "POST" '{"role":"TestBad","baseSalary":-100}' "$PRINCIPAL_TOKEN"
assert_http "Comms Unauth Msg Deny"     "http://localhost:4104/messages" "401"
assert_http "Comms Scoped Msg Read"     "http://localhost:4104/messages" "200" "GET" "" "$STUDENT_TOKEN"
assert_http "Leave Other Student Deny"  "http://localhost:4102/leaves" "403" "POST" '{"studentId":"STU-OTHER-999","classId":"cls9-math","reason":"Test"}' "$STUDENT_TOKEN"
assert_http "Parent Pay Unowned Deny"   "http://localhost:4103/invoices/NONEXISTENT" "403" "PATCH" '{"status":"Pending"}' "$PARENT_TOKEN"
assert_http "POST /billing/bulk-gen"    "http://localhost:4103/invoices/bulk-generate" "201" "POST" '{"term":"Lab Test Term","students":[{"studentId":"STU-901","studentName":"Aarav Kumar","grade":"Class 9"}],"discountPct":10}' "$ACCOUNTANT_TOKEN"
assert_http "GET /notify/auto-rules"    "http://localhost:4107/automation/rules" "200" "GET" "" "$PRINCIPAL_TOKEN"
assert_http "POST /notify/auto-run"     "http://localhost:4107/automation/rules/daily_absence_digest/run" "201" "POST" '{}' "$PRINCIPAL_TOKEN"
WEBHOOK_INV_ID=$(curl -s "http://localhost:4103/invoices" -H "Authorization: Bearer $ACCOUNTANT_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log((d.invoices||[])[0]?.id||'')" 2>/dev/null || true)
if [ -n "$WEBHOOK_INV_ID" ]; then
  assert_http "POST /webhooks unauth 401" "http://localhost:4103/webhooks/payment" "401" "POST" "{\"invoiceId\":\"${WEBHOOK_INV_ID}\",\"transactionRef\":\"UTR-VERIFY-01\",\"paymentMode\":\"UPI Gateway\",\"status\":\"Paid\"}"
  assert_http "POST /webhooks/payment"  "http://localhost:4103/webhooks/payment" "200" "POST" "{\"invoiceId\":\"${WEBHOOK_INV_ID}\",\"transactionRef\":\"UTR-VERIFY-01\",\"paymentMode\":\"UPI Gateway\",\"status\":\"Paid\"}" "$ACCOUNTANT_TOKEN"
fi
RL_HEADER=$(curl -sI "http://localhost:4100/users?role=Student" -H "Authorization: Bearer $PRINCIPAL_TOKEN" | tr -d '\r' | awk -F': ' 'tolower($1)=="x-ratelimit-limit"{print $2}' | head -n 1)
if [ -n "$RL_HEADER" ]; then
  printf "  ✔ [%-32s] X-RateLimit-Limit: %s\n" "Shared Rate-Limit Header" "$RL_HEADER"
  PASS=$((PASS + 1))
else
  printf "  ✖ [%-32s] Missing X-RateLimit-Limit header\n" "Shared Rate-Limit Header"
  FAIL=$((FAIL + 1))
fi

echo ""
echo "5. All 23 SvelteKit Frontend Pages, Proxy & Swagger:"
assert_http "Page / (Root)" "http://localhost:3300/" "200"
for p in overview login logins principal-ops parent-portal timetable schoolinfo hostel academics attendance attendance-class students student-profile teachers parents finance payroll admissions communication reports ai settings; do
  assert_http "Route /${p}" "http://localhost:3300/${p}" "200"
done
assert_http "Legacy Redirect .html" "http://localhost:3300/overview.html" "307"
assert_http "PWA Manifest"            "http://localhost:3300/manifest.json" "200"
assert_http "PWA Service Worker"      "http://localhost:3300/sw.js" "200"
assert_http "SvelteKit /api/academic" "http://localhost:3300/api/academic/courses" "200"
assert_http "SvelteKit /api/hr"       "http://localhost:3300/api/hr/health" "200"
assert_http "SvelteKit /api/admit"    "http://localhost:3300/api/admissions/health" "200"
assert_http "SvelteKit /api/notify"   "http://localhost:3300/api/notify/health" "200"
assert_http "SvelteKit /api/hostel"   "http://localhost:3300/api/hostel/health" "200"
assert_http "Hostel /rooms unauth 401" "http://localhost:4108/rooms" "401"
assert_http "Hostel /rooms (Staff)"   "http://localhost:4108/rooms" "200" "GET" "" "$STAFF_TOKEN"
assert_http "Hostel /mess/menu"       "http://localhost:4108/mess/menu" "200" "GET" "" "$STUDENT_TOKEN"
assert_http "Hostel Row-Scope 403"    "http://localhost:4108/outpasses?studentId=STU-802" "403" "GET" "" "$STUDENT_TOKEN"
assert_http "Hostel Night Roll-Call"  "http://localhost:4108/rollcalls/bulk" "201" "POST" '{"blockName":"Kakatiya Boys Block","session":"Night","entries":[{"studentId":"STU-901","studentName":"Aarav Kumar","status":"present"}]}' "$STAFF_TOKEN"
assert_http "Hostel Canteen Top-Up"   "http://localhost:4108/canteen/wallets/topup" "201" "POST" '{"studentId":"STU-901","studentName":"Aarav Kumar","amount":50,"note":"Verify Top-Up"}' "$PARENT_TOKEN"
assert_http "Hostel Canteen Charge"   "http://localhost:4108/canteen/wallets/charge" "201" "POST" '{"studentId":"STU-901","amount":25,"itemNote":"Verify Snack"}' "$STAFF_TOKEN"
assert_http "Swagger UI"              "http://localhost:8181" "200"
assert_http "Edge Gateway (:8088)"    "http://localhost:8088/" "200"
assert_http "Block Internal via Portal" "http://localhost:3300/api/auth/internal/token-check" "403"
assert_http "Block Internal via Edge"   "http://localhost:8088/api/auth/internal/token-check" "403"
assert_http "GET /tenants/current"    "http://localhost:4100/tenants/current" "200"
assert_http "GET /tenants (Principal)" "http://localhost:4100/tenants" "200" "GET" "" "$PRINCIPAL_TOKEN"
OTP_REQ=$(curl -s -X POST http://localhost:4100/otp/request -H "Content-Type: application/json" -d '{"phone":"+91-98490-20001"}')
OTP_CODE=$(echo "$OTP_REQ" | node -e "try{const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.demoOtp||'')}catch{}" 2>/dev/null || true)
if [ -n "$OTP_CODE" ]; then
  assert_http "POST /otp/verify (Parent)" "http://localhost:4100/otp/verify" "200" "POST" "{\"phone\":\"+91-98490-20001\",\"code\":\"${OTP_CODE}\"}"
fi
DOC_RESP=$(curl -s -X POST http://localhost:4104/documents -H "Authorization: Bearer $STAFF_TOKEN" -H "Content-Type: application/json" -d '{"title":"Verify Test Circular","category":"Circular / Notice","studentId":"","fileName":"test.txt","mimeType":"text/plain","contentBase64":"U2Nob29sIE9TIFRlc3Q="}')
DOC_ID=$(echo "$DOC_RESP" | node -e "try{const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.id||'')}catch{}" 2>/dev/null || true)
if [ -n "$DOC_ID" ]; then
  assert_http "GET /comms/docs unauth 401" "http://localhost:4104/documents" "401"
  assert_http "GET /comms/documents"     "http://localhost:4104/documents" "200" "GET" "" "$STAFF_TOKEN"
  assert_http "GET /comms/docs/:id/dl"   "http://localhost:4104/documents/${DOC_ID}/download" "200" "GET" "" "$STAFF_TOKEN"
  assert_http "DELETE /comms/docs/:id"   "http://localhost:4104/documents/${DOC_ID}" "200" "DELETE" "" "$STAFF_TOKEN"
fi
assert_http "Cert Row-Scope: Other 403" "http://localhost:4104/certificates?studentId=STU-802" "403" "GET" "" "$STUDENT_TOKEN"
assert_http "HR Audit (Accountant)"     "http://localhost:4105/audit" "200" "GET" "" "$ACCOUNTANT_TOKEN"
assert_http "Workflow Studio UI"      "http://localhost:8282" "200"
assert_http "Workflow Studio /api"    "http://localhost:8282/api/auth/health" "200"
assert_http "Workflow Studio /api/hr" "http://localhost:8282/api/hr/health" "200"

echo ""
echo "6. AI Inference + Zero-PII + Audit Ledger:"
AI_TEST=$(curl -s -X POST http://localhost:5102/generate \
  -H "Authorization: Bearer $STUDENT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"role":"Student","prompt":"Explain Newton second law for Aarav (aarav@schoolos-enterprise.edu) in one sentence"}' || echo '{"reply":"FAILED"}')
PII_FLAG=$(echo "$AI_TEST" | node -e "try{const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.piiSanitized?'true':'false')}catch{console.log('false')}" 2>/dev/null || echo "false")
if [ "$PII_FLAG" = "true" ]; then
  printf "  ✔ [%-32s] PII sanitized & reply generated\n" "AI /generate + PII Guardrail"
  PASS=$((PASS + 1))
else
  printf "  ✖ [%-32s] %s\n" "AI /generate + PII Guardrail" "$AI_TEST"
  FAIL=$((FAIL + 1))
fi
assert_http "AI Audit unauth 401"     "http://localhost:5102/audit" "401"
assert_http "AI Audit Ledger"         "http://localhost:5102/audit" "200" "GET" "" "$PRINCIPAL_TOKEN"

echo ""
echo "7. Admin Super-Role, Branch Management & Comms Center:"
ADMIN_TOKEN=$(curl -s -X POST http://localhost:4100/login -H "Content-Type: application/json" -d '{"username":"enterprise.admin","password":"password123"}' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.token||'')")
assert_http "Admin login /me"            "http://localhost:4100/me" "200" "GET" "" "$ADMIN_TOKEN"
assert_http "Admin lists branches"       "http://localhost:4100/tenants" "200" "GET" "" "$ADMIN_TOKEN"
assert_http "Admin branch setup progress" "http://localhost:4100/tenants/TS-WARANGAL-01/setup" "200" "GET" "" "$ADMIN_TOKEN"
assert_http "Admin CSV import (dry-run)" "http://localhost:4100/users/import" "200" "POST" '{"csv":"username,fullName,role,grade\nverify.tmp,Verify Temp,Student,Class 8","dryRun":true}' "$ADMIN_TOKEN"
assert_http "Admin auth audit"           "http://localhost:4100/audit" "200" "GET" "" "$ADMIN_TOKEN"
assert_http "Principal cannot make Admin" "http://localhost:4100/register" "403" "POST" '{"username":"verify.blocked","password":"password123","fullName":"Verify Blocked","role":"Admin"}' "$PRINCIPAL_TOKEN"
assert_http "Admin sees Principal route" "http://localhost:4101/courses" "200" "GET" "" "$ADMIN_TOKEN"
# Branch lifecycle (idempotent: hard-remove any prior verify branch first)
curl -s -o /dev/null -X DELETE "http://localhost:4100/tenants/TS-VERIFY-01?hard=true" -H "Authorization: Bearer $ADMIN_TOKEN"
assert_http "Admin creates branch"       "http://localhost:4100/tenants" "201" "POST" '{"id":"TS-VERIFY-01","schoolName":"Verify Branch","city":"Warangal"}' "$ADMIN_TOKEN"
assert_http "Admin assigns principal"    "http://localhost:4100/tenants/TS-VERIFY-01/assign-principal" "200" "POST" '{"username":"verify.principal","fullName":"Verify Principal"}' "$ADMIN_TOKEN"
assert_http "Admin deactivates branch"   "http://localhost:4100/tenants/TS-VERIFY-01" "200" "DELETE" "" "$ADMIN_TOKEN"
# Comms Center
assert_http "Comms templates list"       "http://localhost:4107/templates" "200" "GET" "" "$ADMIN_TOKEN"
assert_http "Comms routing list"         "http://localhost:4107/routing" "200" "GET" "" "$ADMIN_TOKEN"
assert_http "Comms consent list"         "http://localhost:4107/consent" "200" "GET" "" "$ADMIN_TOKEN"
assert_http "Comms delivery analytics"   "http://localhost:4107/deliveries/analytics" "200" "GET" "" "$ADMIN_TOKEN"
assert_http "Comms channel config"       "http://localhost:4107/channels/config" "200" "GET" "" "$ADMIN_TOKEN"
assert_http "Teacher cannot edit routing" "http://localhost:4107/routing/fee_due" "403" "PUT" '{"channels":["in_app"],"enabled":true}' "$TEACHER_TOKEN"
assert_http "Admin upserts template"     "http://localhost:4107/templates" "201" "POST" '{"eventKey":"verify_evt","channel":"sms","lang":"en","name":"Verify","body":"Hi {{studentName}}"}' "$ADMIN_TOKEN"

rm -f /tmp/school_os_enterprise_test_body
echo "=========================================================="
echo " Summary: $PASS passed, $FAIL failed"
echo "=========================================================="
[ "$FAIL" -eq 0 ]
