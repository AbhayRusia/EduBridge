-- ============================================================================
-- EduBridge Official-Source Seed Dataset (SQLite & PostgreSQL Portable)
-- ============================================================================
-- Checked Date: 2026-12-08
-- Data Integrity Policy:
-- - Zero Buddy4Study or aggregator sources used.
-- - All records come from official government portals (scholarships.gov.in,
--   aicte-india.org, online-inspire.gov.in, ugc.gov.in, mahadbt.maharashtra.gov.in)
--   or official provider portals (scholarships.reliancefoundation.org, ffe.org).
-- - Where current-cycle open/deadline dates are published dynamically per
--   academic cycle and were not confirmed from a live open notice, status is
--   marked 'unverified' and dates remain NULL until verified against the portal.
-- ============================================================================

INSERT INTO scholarships (
  id, name, provider, provider_type, short_summary,
  award_amount_min_inr, award_amount_max_inr, award_frequency, award_details_note,
  application_start_date, application_deadline_date, application_url,
  geographic_scope, scope_region, exclusivity_group, status,
  verification_notes, last_updated_at, next_refresh_due_date
) VALUES
(
  'nsp-pm-usp-csscus',
  'PM-USP Central Sector Scheme of Scholarship for College and University Students',
  'Department of Higher Education, Ministry of Education, Govt. of India',
  'central_government',
  'Merit-cum-means scholarship (82,000 fresh awards annually) supporting higher-secondary toppers pursuing regular undergraduate or postgraduate degree courses.',
  12000.00, 20000.00, 'annual',
  'INR 12,000/year for first 3 years of graduation; INR 20,000/year at post-graduation level and 4th/5th year of professional/integrated courses via DBT.',
  NULL, NULL, 'https://scholarships.gov.in',
  'pan_india', 'India', 'central_govt', 'unverified',
  'Core scheme rules and INR amounts verified via NSP guidelines on 2026-12-08. Current cycle start/deadline dates require live NSP OTR portal verification before enabling recommendations.',
  '2026-12-08T00:00:00Z', '2026-12-20'
),
(
  'aicte-pragati-degree',
  'AICTE Pragati Scholarship Scheme for Girl Students (Technical Degree)',
  'All India Council for Technical Education (AICTE)',
  'statutory_body',
  'Empowerment scholarship supporting female students admitted to 1st year (or 2nd year lateral entry) of AICTE-approved technical degree programs.',
  50000.00, 50000.00, 'annual',
  'INR 50,000/year lump sum towards tuition and incidental educational expenses for up to 4 years (3 years for lateral entry).',
  NULL, NULL, 'https://scholarships.gov.in',
  'pan_india', 'India', 'central_govt', 'unverified',
  'Eligibility, income limit, and INR 50,000/year amount verified via AICTE/NSP guidelines on 2026-12-08. Active cycle dates pending direct AICTE/NSP calendar confirmation.',
  '2026-12-08T00:00:00Z', '2026-12-20'
),
(
  'aicte-saksham-degree',
  'AICTE Saksham Scholarship Scheme for Specially-Abled Students (Technical Degree)',
  'All India Council for Technical Education (AICTE)',
  'statutory_body',
  'Supports differently-abled students (>= 40% benchmark disability) admitted to 1st year (or 2nd year lateral entry) of AICTE-approved technical degree courses.',
  50000.00, 50000.00, 'annual',
  'INR 50,000/year towards tuition and study support for up to 4 years (3 years for lateral entry).',
  NULL, NULL, 'https://scholarships.gov.in',
  'pan_india', 'India', 'central_govt', 'unverified',
  'Eligibility and INR 50,000/year amount verified via AICTE guidelines on 2026-12-08. Current academic cycle window requires live NSP verification.',
  '2026-12-08T00:00:00Z', '2026-12-20'
),
(
  'dst-inspire-she',
  'INSPIRE Scholarship for Higher Education (SHE)',
  'Department of Science and Technology (DST), Govt. of India',
  'central_government',
  'Encourages meritorious students to pursue B.Sc., B.S., or Integrated M.Sc./M.S. degrees in Natural and Basic Sciences.',
  60000.00, 80000.00, 'annual',
  'INR 5,000/month cash stipend (INR 60,000/year) plus INR 20,000/year mentorship grant in eligible years, totaling up to INR 80,000/year.',
  NULL, NULL, 'https://www.online-inspire.gov.in',
  'pan_india', 'India', 'central_govt', 'unverified',
  'Eligibility and stipend structure verified on online-inspire.gov.in / dst.gov.in on 2026-12-08. Active call window dates require direct portal check.',
  '2026-12-08T00:00:00Z', '2026-12-20'
),
(
  'ugc-ishan-uday-ner',
  'Ishan Uday Special Scholarship Scheme for North Eastern Region',
  'University Grants Commission (UGC)',
  'statutory_body',
  'Promotes higher education among economically modest students domiciled in the 8 North Eastern states pursuing 1st-year regular UG courses.',
  80000.00, 80000.00, 'annual',
  'INR 8,000/month for 10 months per year (INR 80,000/year) disbursed via DBT.',
  NULL, NULL, 'https://scholarships.gov.in',
  'regional', 'North Eastern Region (AR, AS, MN, ML, MZ, NL, SK, TR)', 'central_govt', 'unverified',
  'NER domicile list, INR 4.5L income cap, and INR 80,000/year award verified via UGC/NSP guidelines on 2026-12-08. Current cycle dates unverified.',
  '2026-12-08T00:00:00Z', '2026-12-20'
),
(
  'nsp-top-class-sc',
  'Central Sector Scholarship of Top Class Education for SC Students',
  'Ministry of Social Justice and Empowerment, Govt. of India',
  'central_government',
  'Supports Scheduled Caste students admitted to full-time courses at notified premier institutions (IITs, NITs, IIMs, AIIMS, etc.).',
  NULL, NULL, 'annual',
  'Covers full tuition fee and non-refundable charges (subject to notified institutional ceilings), living expenses, books, and computer allowance; exact total varies by institution.',
  NULL, NULL, 'https://scholarships.gov.in',
  'pan_india', 'India', 'central_govt', 'unverified',
  'Income ceiling (INR 8 LPA) and SC category rule verified via scholarships.gov.in on 2026-12-08. Tuition ceiling varies by notified institute and cycle dates need verification.',
  '2026-12-08T00:00:00Z', '2026-12-20'
),
(
  'nsp-post-matric-obc-ebc-dnt',
  'PM-YASASVI Post-Matric Scholarship for OBC, EBC and DNT Students',
  'Ministry of Social Justice and Empowerment, Govt. of India',
  'central_government',
  'Post-matriculation tuition and maintenance assistance for OBC, EBC, and DNT students pursuing Class 11 through Ph.D. in recognized institutions.',
  NULL, NULL, 'annual',
  'Academic allowance and compulsory non-refundable fee reimbursement per scheme norms; varies by course group and hosteller/day-scholar status.',
  NULL, NULL, 'https://scholarships.gov.in',
  'pan_india', 'India', 'central_govt', 'unverified',
  'INR 2.50 LPA family income cap verified via scholarships.gov.in guidelines on 2026-12-08. Slab amounts and active state/central window dates require verification.',
  '2026-12-08T00:00:00Z', '2026-12-20'
),
(
  'reliance-foundation-ug',
  'Reliance Foundation Undergraduate Scholarships',
  'Reliance Foundation',
  'foundation_trust',
  'Merit-cum-means scholarship supporting first-year regular undergraduate students across any stream in India.',
  NULL, 200000.00, 'tuition_waiver',
  'Up to INR 2,00,000 total over the duration of the undergraduate degree programme.',
  NULL, NULL, 'https://scholarships.reliancefoundation.org/',
  'pan_india', 'India', 'independent', 'unverified',
  'Class 12 >= 60%, INR 15L household income cap, and up to INR 2L award verified on reliancefoundation.org on 2026-12-08. Exact current-year closing date requires portal check.',
  '2026-12-08T00:00:00Z', '2026-12-20'
),
(
  'reliance-foundation-pg',
  'Reliance Foundation Postgraduate Scholarships',
  'Reliance Foundation',
  'foundation_trust',
  'Supports first-year postgraduate students in select future-ready STEM, Energy, and Life Sciences fields.',
  NULL, 600000.00, 'tuition_waiver',
  'Up to INR 6,00,000 total over the duration of the postgraduate degree programme.',
  NULL, NULL, 'https://scholarships.reliancefoundation.org/',
  'pan_india', 'India', 'independent', 'unverified',
  'CGPA >= 7.5 or GATE 550-1000 and up to INR 6L award verified on reliancefoundation.org on 2026-12-08. Current-cycle dates require portal check.',
  '2026-12-08T00:00:00Z', '2026-12-20'
),
(
  'ffe-professional-ug',
  'Foundation for Excellence (FFE) Scholarship for Professional Degree Courses',
  'Foundation for Excellence (FFE)',
  'foundation_trust',
  'Need-based and merit scholarship for first-year B.E./B.Tech, Integrated M.Tech, MBBS, and 5-year Integrated LLB students.',
  50000.00, 50000.00, 'annual',
  'INR 50,000/year renewable across the course duration plus mandatory skilling and mentorship.',
  NULL, NULL, 'https://ffe.org/',
  'pan_india', 'India', 'independent', 'unverified',
  'Class 12 >= 70%, INR 3L income cap (higher for select partner tracks), and INR 50,000/year verified on ffe.org on 2026-12-08. Cycle deadline requires portal verification.',
  '2026-12-08T00:00:00Z', '2026-12-20'
),
(
  'mahadbt-rajarshi-shahu-ebc',
  'Rajarshi Chhatrapati Shahu Maharaj Shikshan Shulkh Shishyavrutti Scheme',
  'Directorate of Higher / Technical Education, Govt. of Maharashtra',
  'state_government',
  'Tuition and exam fee concession/reimbursement for Maharashtra-domiciled Open/General, EWS, and SEBC students admitted through CAP.',
  NULL, NULL, 'annual',
  '50% to 100% tuition and exam fee support depending on professional vs non-professional course, gender, and family income slab.',
  NULL, NULL, 'https://mahadbt.maharashtra.gov.in/',
  'state_specific', 'Maharashtra', 'state_govt', 'unverified',
  'Maharashtra domicile, INR 8L income cap, and CAP admission rule verified via maharashtra.gov.in / MahaDBT on 2026-12-08. Active cycle dates and exact fee caps require MahaDBT verification.',
  '2026-12-08T00:00:00Z', '2026-12-20'
);

-- ============================================================================
-- Eligibility Rules (Structured + Qualitative Human-Review Notes)
-- ============================================================================
INSERT INTO eligibility_rules (
  id, scholarship_id, rule_group, rule_type, operator,
  education_level, course_field, study_year,
  min_marks_percent, min_cgpa, max_family_income_inr,
  state_domicile, category, gender, other_condition_key,
  value_text, value_numeric, value_json,
  is_mandatory, requires_human_review, notes
) VALUES
-- 1. nsp-pm-usp-csscus
('r-csscus-edu', 'nsp-pm-usp-csscus', 'default', 'education_level', 'in', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Undergraduate, Postgraduate', NULL, '["Undergraduate","Postgraduate"]', 1, 0, 'Regular degree or professional course; diploma and distance courses are excluded.'),
('r-csscus-inc', 'nsp-pm-usp-csscus', 'default', 'max_family_income_inr', 'lte', NULL, NULL, NULL, NULL, NULL, 450000.00, NULL, NULL, NULL, NULL, '450000', 450000.00, NULL, 1, 0, 'Gross annual parental/family income must not exceed INR 4.50 Lakh.'),
('r-csscus-qual', 'nsp-pm-usp-csscus', 'default', 'qualitative_review', 'manual_review', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'board_80th_percentile_no_gap_year', 'Above 80th percentile in Class 12 board stream; no gap year after Class 12; not receiving another scholarship.', NULL, NULL, 1, 1, 'Percentile cutoff varies each year by State/Central board and stream (Science/Commerce/Humanities). Requires manual verification against board merit list.'),

-- 2. aicte-pragati-degree
('r-pragati-edu', 'aicte-pragati-degree', 'default', 'education_level', 'eq', 'Undergraduate', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Undergraduate', NULL, NULL, 1, 0, 'Technical degree program in an AICTE-approved institution.'),
('r-pragati-gen', 'aicte-pragati-degree', 'default', 'gender', 'eq', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Female', NULL, 'Female', NULL, NULL, 1, 0, 'Open only to girl students.'),
('r-pragati-yr', 'aicte-pragati-degree', 'default', 'study_year', 'in', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '1st Year, 2nd Year (Lateral Entry)', NULL, '["1st Year","2nd Year"]', 1, 0, 'Must be admitted in 1st year OR 2nd year via lateral entry.'),
('r-pragati-inc', 'aicte-pragati-degree', 'default', 'max_family_income_inr', 'lte', NULL, NULL, NULL, NULL, NULL, 800000.00, NULL, NULL, NULL, NULL, '800000', 800000.00, NULL, 1, 0, 'Annual family income <= INR 8.00 Lakh.'),
('r-pragati-qual', 'aicte-pragati-degree', 'default', 'qualitative_review', 'manual_review', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'max_two_girls_per_family_aicte_inst', 'Maximum two girl children per family; institution must be AICTE-approved.', NULL, NULL, 1, 1, 'Requires manual check of AICTE institution approval and two-girl-child family limit.'),

-- 3. aicte-saksham-degree
('r-saksham-edu', 'aicte-saksham-degree', 'default', 'education_level', 'eq', 'Undergraduate', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Undergraduate', NULL, NULL, 1, 0, 'Technical degree program in an AICTE-approved institution.'),
('r-saksham-yr', 'aicte-saksham-degree', 'default', 'study_year', 'in', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '1st Year, 2nd Year (Lateral Entry)', NULL, '["1st Year","2nd Year"]', 1, 0, 'Admitted in 1st year OR 2nd year via lateral entry.'),
('r-saksham-inc', 'aicte-saksham-degree', 'default', 'max_family_income_inr', 'lte', NULL, NULL, NULL, NULL, NULL, 800000.00, NULL, NULL, NULL, NULL, '800000', 800000.00, NULL, 1, 0, 'Annual family income <= INR 8.00 Lakh.'),
('r-saksham-pwd', 'aicte-saksham-degree', 'default', 'pwd_status', 'boolean_is', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'pwd_40_percent', 'true', 1, NULL, 1, 1, 'Requires benchmark disability of not less than 40% certified by a competent medical authority.'),

-- 4. dst-inspire-she
('r-inspire-edu', 'dst-inspire-she', 'default', 'education_level', 'in', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Undergraduate, Postgraduate', NULL, '["Undergraduate","Postgraduate"]', 1, 0, 'B.Sc., B.S., B.Sc. (Research), or Integrated M.Sc./M.S. in Natural and Basic Sciences.'),
('r-inspire-course', 'dst-inspire-she', 'default', 'course_field', 'contains_any', NULL, 'Natural and Basic Sciences', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Physics, Chemistry, Mathematics, Biology, Statistics, Geology, Natural Sciences, Basic Sciences', NULL, '["Physics","Chemistry","Mathematics","Biology","Statistics","Geology","Natural Sciences","Basic Sciences"]', 1, 1, 'Applied/professional courses like Engineering and Medicine are generally excluded.'),
('r-inspire-qual', 'dst-inspire-she', 'default', 'qualitative_review', 'manual_review', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'top_1_percent_board_or_top_10k_jee_neet', 'Top 1% in Class XII board OR Top 10,000 rank in JEE/NEET (pursuing basic sciences) OR KVPY/NTSE/JBNSTS/Olympiad.', NULL, NULL, 1, 1, 'Top 1% cutoff varies annually by board; verify against DST endorsement notice.'),

-- 5. ugc-ishan-uday-ner
('r-ishan-edu', 'ugc-ishan-uday-ner', 'default', 'education_level', 'eq', 'Undergraduate', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Undergraduate', NULL, NULL, 1, 0, 'Regular full-time 1st-year UG degree (including integrated/dual degree).'),
('r-ishan-yr', 'ugc-ishan-uday-ner', 'default', 'study_year', 'eq', NULL, NULL, '1st Year', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '1st Year', NULL, NULL, 1, 0, 'Fresh applicants must be in 1st year of UG degree.'),
('r-ishan-inc', 'ugc-ishan-uday-ner', 'default', 'max_family_income_inr', 'lte', NULL, NULL, NULL, NULL, NULL, 450000.00, NULL, NULL, NULL, NULL, '450000', 450000.00, NULL, 1, 0, 'Parental income from all sources <= INR 4.50 Lakh.'),
('r-ishan-dom', 'ugc-ishan-uday-ner', 'default', 'state_domicile', 'in', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Arunachal Pradesh, Assam, Manipur, Meghalaya, Mizoram, Nagaland, Sikkim, Tripura', NULL, '["Arunachal Pradesh","Assam","Manipur","Meghalaya","Mizoram","Nagaland","Sikkim","Tripura"]', 1, 0, 'Must hold domicile/PRC from one of the 8 North Eastern states and have passed Class 12 from NER.'),
('r-ishan-qual', 'ugc-ishan-uday-ner', 'default', 'qualitative_review', 'manual_review', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'ugc_2f_12b_institution_and_ner_class12', 'Must have passed Class 12 from NER and be enrolled in a UGC 2(f)/12(B) or Govt-funded institution.', NULL, NULL, 1, 1, 'Requires manual verification of Class 12 NER board location and college UGC recognition.'),

-- 6. nsp-top-class-sc
('r-tcsc-edu', 'nsp-top-class-sc', 'default', 'education_level', 'in', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Undergraduate, Postgraduate', NULL, '["Undergraduate","Postgraduate"]', 1, 0, 'Full-time courses in notified premier institutions.'),
('r-tcsc-cat', 'nsp-top-class-sc', 'default', 'category', 'eq', NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'SC', NULL, NULL, 'SC', NULL, NULL, 1, 0, 'Restricted to Scheduled Caste students.'),
('r-tcsc-inc', 'nsp-top-class-sc', 'default', 'max_family_income_inr', 'lte', NULL, NULL, NULL, NULL, NULL, 800000.00, NULL, NULL, NULL, NULL, '800000', 800000.00, NULL, 1, 0, 'Total family income <= INR 8.00 Lakh.'),
('r-tcsc-qual', 'nsp-top-class-sc', 'default', 'qualitative_review', 'manual_review', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'notified_premier_institution_slot', 'Must be admitted to a Ministry-notified Top Class institution within allocated institutional slots.', NULL, NULL, 1, 1, 'Institution must appear on the official Top Class SC notified list (IITs, NITs, IIMs, etc.).'),

-- 7. nsp-post-matric-obc-ebc-dnt
('r-pmobc-edu', 'nsp-post-matric-obc-ebc-dnt', 'default', 'education_level', 'in', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'High School, Diploma/ITI, Undergraduate, Postgraduate', NULL, '["High School","Diploma/ITI","Undergraduate","Postgraduate"]', 1, 0, 'Post-matriculation stage from Class 11 up to Ph.D.'),
('r-pmobc-cat', 'nsp-post-matric-obc-ebc-dnt', 'default', 'category', 'in', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'OBC, EWS', NULL, '["OBC","EWS"]', 1, 1, 'Covers OBC, EBC (Economically Backward Class), and DNT categories per Ministry guidelines.'),
('r-pmobc-inc', 'nsp-post-matric-obc-ebc-dnt', 'default', 'max_family_income_inr', 'lte', NULL, NULL, NULL, NULL, NULL, 250000.00, NULL, NULL, NULL, NULL, '250000', 250000.00, NULL, 1, 0, 'Family annual income from all sources <= INR 2.50 Lakh.'),

-- 8. reliance-foundation-ug
('r-rfug-edu', 'reliance-foundation-ug', 'default', 'education_level', 'eq', 'Undergraduate', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Undergraduate', NULL, NULL, 1, 0, 'Regular full-time undergraduate degree in any stream.'),
('r-rfug-yr', 'reliance-foundation-ug', 'default', 'study_year', 'eq', NULL, NULL, '1st Year', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '1st Year', NULL, NULL, 1, 0, 'Must be enrolled in the 1st year of the UG degree.'),
('r-rfug-marks', 'reliance-foundation-ug', 'default', 'min_marks_percent', 'gte', NULL, NULL, NULL, 60.00, NULL, NULL, NULL, NULL, NULL, NULL, '60', 60.00, NULL, 1, 0, 'Minimum 60% marks in Class 12.'),
('r-rfug-inc', 'reliance-foundation-ug', 'default', 'max_family_income_inr', 'lte', NULL, NULL, NULL, NULL, NULL, 1500000.00, NULL, NULL, NULL, NULL, '1500000', 1500000.00, NULL, 1, 0, 'Annual household income <= INR 15.00 Lakh (preference given to < INR 2.50 Lakh).'),
('r-rfug-qual', 'reliance-foundation-ug', 'default', 'qualitative_review', 'manual_review', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'resident_indian_and_aptitude_test', 'Resident Indian citizen; requires completing mandatory online Aptitude Test.', NULL, NULL, 1, 1, 'Final selection evaluates Aptitude Test score and family income profile.'),

-- 9. reliance-foundation-pg
('r-rfpg-edu', 'reliance-foundation-pg', 'default', 'education_level', 'eq', 'Postgraduate', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Postgraduate', NULL, NULL, 1, 0, 'Regular full-time 1st-year postgraduate degree in India.'),
('r-rfpg-yr', 'reliance-foundation-pg', 'default', 'study_year', 'eq', NULL, NULL, '1st Year', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '1st Year', NULL, NULL, 1, 0, '1st year of postgraduate programme.'),
('r-rfpg-course', 'reliance-foundation-pg', 'default', 'course_field', 'contains_any', NULL, 'Future-Ready STEM & Life Sciences', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Artificial Intelligence, Computer Science, Mathematics, Electrical, Electronics, Mechanical, Chemical, Energy, Materials, Life Sciences', NULL, '["Artificial Intelligence","Computer Science","Mathematics","Electrical","Electronics","Mechanical","Chemical","Energy","Materials","Life Sciences"]', 1, 1, 'Restricted to select future-ready Engineering, Technology, Energy, and Life Sciences fields.'),
('r-rfpg-cgpa', 'reliance-foundation-pg', 'default', 'min_cgpa', 'gte', NULL, NULL, NULL, NULL, 7.50, NULL, NULL, NULL, NULL, NULL, '7.5', 7.50, NULL, 1, 1, 'Requires UG CGPA >= 7.5 (or equivalent percentage) OR GATE score 550-1000.'),

-- 10. ffe-professional-ug
('r-ffe-edu', 'ffe-professional-ug', 'default', 'education_level', 'eq', 'Undergraduate', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Undergraduate', NULL, NULL, 1, 0, 'B.E./B.Tech, Integrated M.Tech, MBBS, or 5-Year Integrated LLB.'),
('r-ffe-yr', 'ffe-professional-ug', 'default', 'study_year', 'eq', NULL, NULL, '1st Year', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '1st Year', NULL, NULL, 1, 0, 'Only 1st-year students admitted via state/national counseling.'),
('r-ffe-marks', 'ffe-professional-ug', 'default', 'min_marks_percent', 'gte', NULL, NULL, NULL, 70.00, NULL, NULL, NULL, NULL, NULL, NULL, '70', 70.00, NULL, 1, 0, 'Minimum 70% in Class 12 or equivalent.'),
('r-ffe-inc', 'ffe-professional-ug', 'default', 'max_family_income_inr', 'lte', NULL, NULL, NULL, NULL, NULL, 300000.00, NULL, NULL, NULL, NULL, '300000', 300000.00, NULL, 1, 0, 'Standard FFE annual family income cap <= INR 3.00 Lakh (select partner programs may permit up to INR 4-5 Lakh).'),
('r-ffe-course', 'ffe-professional-ug', 'default', 'course_field', 'contains_any', NULL, 'Engineering, Medicine, Law', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Engineering, Technology, Computer Science, Electronics, Mechanical, Medicine, MBBS, Law, LLB', NULL, '["Engineering","Technology","Computer Science","Electronics","Mechanical","Medicine","MBBS","Law","LLB"]', 1, 0, 'Lateral entry diploma, B.Arch, and BDS are excluded.'),
('r-ffe-qual', 'ffe-professional-ug', 'default', 'qualitative_review', 'manual_review', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'open_merit_entrance_rank_cutoff', 'General/Open merit rank in JEE/NEET/CLAT/State CET must fall within FFE state/course cutoff.', NULL, NULL, 1, 1, 'Requires manual verification of open merit rank against FFE annual cutoff table.'),

-- 11. mahadbt-rajarshi-shahu-ebc
('r-maha-dom', 'mahadbt-rajarshi-shahu-ebc', 'default', 'state_domicile', 'eq', NULL, NULL, NULL, NULL, NULL, NULL, 'Maharashtra', NULL, NULL, NULL, 'Maharashtra', NULL, NULL, 1, 0, 'Maharashtra domicile (or eligible Maharashtra-Karnataka border area resident).'),
('r-maha-cat', 'mahadbt-rajarshi-shahu-ebc', 'default', 'category', 'in', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'General, EWS', NULL, '["General","EWS"]', 1, 1, 'Covers Open/General, EWS, and SEBC categories per Maharashtra Govt. GR.'),
('r-maha-edu', 'mahadbt-rajarshi-shahu-ebc', 'default', 'education_level', 'in', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Diploma/ITI, Undergraduate, Postgraduate', NULL, '["Diploma/ITI","Undergraduate","Postgraduate"]', 1, 0, 'Approved professional and non-professional courses; distance/part-time excluded.'),
('r-maha-inc', 'mahadbt-rajarshi-shahu-ebc', 'default', 'max_family_income_inr', 'lte', NULL, NULL, NULL, NULL, NULL, 800000.00, NULL, NULL, NULL, NULL, '800000', 800000.00, NULL, 1, 0, 'Annual family income <= INR 8.00 Lakh.'),
('r-maha-qual', 'mahadbt-rajarshi-shahu-ebc', 'default', 'qualitative_review', 'manual_review', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'cap_admission_required', 'Admission must be secured through Centralized Admission Process (CAP) for professional courses.', NULL, NULL, 1, 1, 'Requires manual CAP allotment letter verification and attendance/fee-slab checks.');

-- ============================================================================
-- Official Scholarship Sources (Provenance & Checked Dates)
-- ============================================================================
INSERT INTO scholarship_sources (
  id, scholarship_id, source_organization, source_url,
  source_type, is_official_source, checked_date,
  verification_status, verification_notes
) VALUES
('src-csscus-nsp', 'nsp-pm-usp-csscus', 'National Scholarship Portal (Ministry of Education)', 'https://scholarships.gov.in', 'national_portal', 1, '2026-12-08', 'partially_verified', 'Scheme structure, INR 12,000/20,000 amounts, INR 4.5L cap, and 80th-percentile rule verified; active cycle dates need live NSP verification.'),
('src-pragati-aicte', 'aicte-pragati-degree', 'AICTE & National Scholarship Portal', 'https://www.aicte-india.org', 'govt_department', 1, '2026-12-08', 'partially_verified', 'Eligibility, INR 50,000/year grant, and INR 8L income cap verified; current cycle opening/closing dates pending portal confirmation.'),
('src-pragati-nsp', 'aicte-pragati-degree', 'National Scholarship Portal', 'https://scholarships.gov.in', 'national_portal', 1, '2026-12-08', 'partially_verified', 'Official application submission portal for AICTE Pragati.'),
('src-saksham-aicte', 'aicte-saksham-degree', 'AICTE & National Scholarship Portal', 'https://www.aicte-india.org', 'govt_department', 1, '2026-12-08', 'partially_verified', '40% disability rule, INR 50,000/year, and INR 8L cap verified; active cycle dates pending portal confirmation.'),
('src-inspire-dst', 'dst-inspire-she', 'Department of Science and Technology (INSPIRE Portal)', 'https://www.online-inspire.gov.in', 'official_application_page', 1, '2026-12-08', 'partially_verified', 'INR 60,000 stipend + INR 20,000 mentorship grant and basic sciences eligibility verified; active call window unverified.'),
('src-ishan-ugc', 'ugc-ishan-uday-ner', 'University Grants Commission (UGC) / NSP', 'https://www.ugc.gov.in', 'govt_department', 1, '2026-12-08', 'partially_verified', 'NER domicile states, INR 80,000/year award, and INR 4.5L cap verified; cycle deadline pending live NSP check.'),
('src-tcsc-nsp', 'nsp-top-class-sc', 'Ministry of Social Justice & Empowerment / NSP', 'https://scholarships.gov.in', 'national_portal', 1, '2026-12-08', 'partially_verified', 'SC category and INR 8L cap verified; notified institute list and active cycle dates require live portal check.'),
('src-pmobc-nsp', 'nsp-post-matric-obc-ebc-dnt', 'Ministry of Social Justice & Empowerment / NSP', 'https://scholarships.gov.in', 'national_portal', 1, '2026-12-08', 'partially_verified', 'INR 2.50L cap verified; state/central slab rates and active window dates unverified.'),
('src-rfug-rf', 'reliance-foundation-ug', 'Reliance Foundation Scholarships Portal', 'https://scholarships.reliancefoundation.org/', 'provider_website', 1, '2026-12-08', 'partially_verified', '60% Class 12, INR 15L cap, and up to INR 2L award verified; active cycle dates unverified.'),
('src-rfpg-rf', 'reliance-foundation-pg', 'Reliance Foundation Scholarships Portal', 'https://scholarships.reliancefoundation.org/', 'provider_website', 1, '2026-12-08', 'partially_verified', '7.5 CGPA / GATE 550-1000 and up to INR 6L award verified; active cycle dates unverified.'),
('src-ffe-org', 'ffe-professional-ug', 'Foundation for Excellence', 'https://ffe.org/', 'provider_website', 1, '2026-12-08', 'partially_verified', '70% Class 12, INR 3L cap, and INR 50,000/year award verified; active cycle dates unverified.'),
('src-maha-dbt', 'mahadbt-rajarshi-shahu-ebc', 'Government of Maharashtra (MahaDBT)', 'https://mahadbt.maharashtra.gov.in/', 'state_portal', 1, '2026-12-08', 'partially_verified', 'Maharashtra domicile, INR 8L cap, and CAP admission requirement verified; cycle dates and fee slabs require live MahaDBT check.');

-- ============================================================================
-- Required Documents
-- ============================================================================
INSERT INTO required_documents (
  id, scholarship_id, document_name, document_category, is_mandatory, notes
) VALUES
('doc-csscus-1', 'nsp-pm-usp-csscus', 'NSP One Time Registration (OTR) & Aadhaar', 'identity', 1, '14-digit OTR generated on scholarships.gov.in.'),
('doc-csscus-2', 'nsp-pm-usp-csscus', 'Class 12 Board Marksheet', 'academic', 1, 'Used to verify 80th percentile cutoff.'),
('doc-csscus-3', 'nsp-pm-usp-csscus', 'Family Income Certificate', 'income', 1, 'Issued by competent State/UT revenue authority.'),
('doc-csscus-4', 'nsp-pm-usp-csscus', 'Aadhaar-Seeded Bank Passbook', 'banking', 1, 'Required for DBT transfer.'),

('doc-pragati-1', 'aicte-pragati-degree', 'Class 10 & Class 12 / Diploma Marksheets', 'academic', 1, 'Verify qualifying examination.'),
('doc-pragati-2', 'aicte-pragati-degree', 'Bonafide Admission Certificate & Fee Receipt', 'institution', 1, 'Issued by AICTE-approved institution.'),
('doc-pragati-3', 'aicte-pragati-degree', 'State/UT Family Income Certificate', 'income', 1, 'Must show income <= INR 8 Lakh.'),
('doc-pragati-4', 'aicte-pragati-degree', 'Aadhaar-Seeded Bank Account Details', 'banking', 1, 'For DBT disbursement.'),

('doc-saksham-1', 'aicte-saksham-degree', 'Disability Certificate (>= 40%)', 'disability', 1, 'Issued by competent Medical Board / Govt Hospital.'),
('doc-saksham-2', 'aicte-saksham-degree', 'Bonafide Admission Certificate & Fee Receipt', 'institution', 1, 'Issued by AICTE-approved institution.'),
('doc-saksham-3', 'aicte-saksham-degree', 'State/UT Family Income Certificate', 'income', 1, 'Must show income <= INR 8 Lakh.'),
('doc-saksham-4', 'aicte-saksham-degree', 'Aadhaar-Seeded Bank Account Details', 'banking', 1, 'For DBT disbursement.'),

('doc-inspire-1', 'dst-inspire-she', 'Class 12 Marksheet & Advisory Note / Eligibility Proof', 'academic', 1, 'Or JEE/NEET rank card / KVPY / NTSE / Olympiad certificate.'),
('doc-inspire-2', 'dst-inspire-she', 'Endorsement Form from Principal / Registrar', 'institution', 1, 'Confirming regular enrollment in eligible Basic Science course.'),

('doc-ishan-1', 'ugc-ishan-uday-ner', 'Domicile / Permanent Resident Certificate (NER)', 'domicile', 1, 'Issued by competent authority in one of the 8 NE states.'),
('doc-ishan-2', 'ugc-ishan-uday-ner', 'Class 12 Marksheet from NER Board/School', 'academic', 1, 'Must reflect passing Class 12 in NER.'),
('doc-ishan-3', 'ugc-ishan-uday-ner', 'Family Income Certificate', 'income', 1, 'Must show income <= INR 4.50 Lakh.'),
('doc-ishan-4', 'ugc-ishan-uday-ner', 'Institution Joining / Bonafide Report', 'institution', 1, 'Confirming 1st-year regular UG enrollment.'),

('doc-tcsc-1', 'nsp-top-class-sc', 'Scheduled Caste (SC) Certificate', 'category', 1, 'Issued by competent authority.'),
('doc-tcsc-2', 'nsp-top-class-sc', 'Family Income Certificate', 'income', 1, 'Must show income <= INR 8.00 Lakh.'),
('doc-tcsc-3', 'nsp-top-class-sc', 'Premier Institution Admission & Fee Receipt', 'institution', 1, 'From notified Top Class institution.'),

('doc-pmobc-1', 'nsp-post-matric-obc-ebc-dnt', 'OBC / EBC / DNT Certificate', 'category', 1, 'Issued by competent authority.'),
('doc-pmobc-2', 'nsp-post-matric-obc-ebc-dnt', 'Family Income Certificate', 'income', 1, 'Must show income <= INR 2.50 Lakh.'),
('doc-pmobc-3', 'nsp-post-matric-obc-ebc-dnt', 'Previous Year Marksheet & Institution Bonafide', 'academic', 1, 'Required for post-matric verification.'),

('doc-rfug-1', 'reliance-foundation-ug', 'Class 12 Marksheet', 'academic', 1, 'Minimum 60% marks required.'),
('doc-rfug-2', 'reliance-foundation-ug', 'Proof of 1st-Year UG Enrollment / Bonafide', 'institution', 1, 'Regular full-time UG program.'),
('doc-rfug-3', 'reliance-foundation-ug', 'Household Income Proof', 'income', 1, 'Income certificate or salary/ITR proof.'),

('doc-rfpg-1', 'reliance-foundation-pg', 'UG Marksheets / Transcript & GATE Scorecard (if applicable)', 'academic', 1, 'CGPA >= 7.5 or GATE 550-1000.'),
('doc-rfpg-2', 'reliance-foundation-pg', '1st-Year PG Admission Letter / Bonafide', 'institution', 1, 'Eligible STEM/Energy/Life Sciences course.'),

('doc-ffe-1', 'ffe-professional-ug', 'Class 12 Marksheet', 'academic', 1, 'Minimum 70% aggregate required.'),
('doc-ffe-2', 'ffe-professional-ug', 'Entrance Exam Rank Card & Counseling Seat Allotment Letter', 'entrance_admission', 1, 'JEE Main / NEET-UG / CLAT / State CET open merit rank.'),
('doc-ffe-3', 'ffe-professional-ug', 'Family Income Proof & Fee Receipts', 'income', 1, 'Income certificate, 3-month salary slips, or ITR.'),
('doc-ffe-4', 'ffe-professional-ug', 'Aadhaar Card & Bank Passbook', 'identity', 1, 'For identity and disbursement verification.'),

('doc-maha-1', 'mahadbt-rajarshi-shahu-ebc', 'Maharashtra Domicile Certificate', 'domicile', 1, 'Mandatory state domicile proof.'),
('doc-maha-2', 'mahadbt-rajarshi-shahu-ebc', 'Tahsildar Income Certificate', 'income', 1, 'Annual income <= INR 8.00 Lakh.'),
('doc-maha-3', 'mahadbt-rajarshi-shahu-ebc', 'CAP Allotment Letter & Fee Receipt', 'entrance_admission', 1, 'Required for professional courses.');
