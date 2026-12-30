CREATE TABLE "EmergencyContactList" (
    "patientId" TEXT NOT NULL,
    "contacts" JSONB NOT NULL,
    CONSTRAINT "EmergencyContactList_pkey" PRIMARY KEY ("patientId"),
    CONSTRAINT "EmergencyContactList_patientId_fkey" FOREIGN KEY ("patientId")
        REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EmergencyContactList_contacts_check" CHECK (
        CASE WHEN jsonb_typeof("contacts") = 'array' THEN jsonb_array_length("contacts") <= 3 ELSE false END
    )
);
