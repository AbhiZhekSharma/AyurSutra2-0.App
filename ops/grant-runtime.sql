\set ON_ERROR_STOP on
GRANT USAGE ON SCHEMA public TO ayursutra_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  "User", "Session", "Appointment", "Availability", "AccountInvitation",
  "PatientProfile", "Clinic", "DoctorProfile", "ClinicRoom", "ClinicResource",
  "TherapyType", "TreatmentPlan", "TreatmentMilestone", "SymptomReport",
  "TherapySession", "ClinicalObservation", "Prescription", "Notification", "AccountLink"
  TO ayursutra_api;
GRANT SELECT, INSERT ON "AuditLog" TO ayursutra_api;
GRANT SELECT, INSERT ON "DailyActivity" TO ayursutra_api;
GRANT UPDATE ("completedAt") ON "DailyActivity" TO ayursutra_api;
GRANT UPDATE ("skippedAt") ON "DailyActivity" TO ayursutra_api;
GRANT SELECT, INSERT, UPDATE ON "CareReminder", "CarePreferences" TO ayursutra_api;
GRANT SELECT, INSERT ON "MoodCheckIn", "HydrationEntry" TO ayursutra_api;
GRANT UPDATE ("mood") ON "MoodCheckIn" TO ayursutra_api;
GRANT SELECT, INSERT, UPDATE ON "LearningArticle", "LearningState" TO ayursutra_api;
GRANT SELECT, INSERT, UPDATE ON "EmergencyContactList" TO ayursutra_api;
